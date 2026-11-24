// Document versions, review decisions and conflict-safe record updates. All storage goes through `io`:
//   io.read(path) -> {document, revision} | null     io.write(path, document, revision)
//   io.readBuffer(path) -> Buffer | null              io.writeBuffer(path, buffer, contentType)
//   io.render(owner, documentId, versionId, buffer) -> render path (optional)
import { randomUUID, createHash } from 'node:crypto';
import { parseWordDocument, documentId } from './document-review.js';
import { patchParagraphs } from './docx-package.js';
import { validateReply, reanchor, buildEdits, cleanEditText, EDIT_KINDS } from './document-core.js';
import { compareParagraphs } from './text-diff.js';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const paths = {
  record: (owner, id) => `owners/${owner}/documents/${id}/record.json`,
  index: owner => `owners/${owner}/documents/index.json`,
  version: (owner, id, versionId) => `owners/${owner}/documents/${id}/versions/${versionId}.docx`,
  render: (owner, id, versionId) => `owners/${owner}/documents/${id}/versions/${versionId}.render.json`
};
const isConflict = error => error?.status === 409 || /precondition|etag|conflict|already exists/i.test(`${error?.name} ${error?.message}`);

// Read, change and write a record, retrying when another request wrote first. The mutator receives a private
// copy and may be async. Errors thrown by the mutator are not retried.
export async function updateRecord(io, path, mutator, { retries = 6 } = {}) {
  for (let attempt = 0; attempt < retries; attempt++) {
    const saved = await io.read(path);
    if (!saved) throw fail('Document not found.', 404);
    const draft = structuredClone(saved.document), result = await mutator(draft);
    try { await io.write(path, draft, saved.revision); return { record: draft, result }; }
    catch (error) { if (!isConflict(error)) throw error; }
  }
  throw fail('The document is being updated at the same time. Please try again.', 409);
}
export function addActivity(record, actor, action, detail = {}) {
  record.activity = [...(record.activity ?? []), { id: randomUUID(), at: new Date().toISOString(), actor, action, detail }].slice(-500);
}
export function newDocumentRecord({ owner, id, versionId, filename, bytes, paragraphs, blobPath, watermark, now = new Date().toISOString() }) {
  return { id, owner, filename, mime: DOCX_MIME, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), createdAt: now, updatedAt: now, currentVersion: versionId, watermark, versions: [{ id: versionId, parentId: null, createdAt: now, author: owner, source: { type: 'upload' }, summary: 'Original upload', filename, size: bytes.length, blobPath, paragraphs }], comments: [], proposals: [], invitations: [], activity: [{ id: randomUUID(), at: now, actor: owner, action: 'document.uploaded', detail: { filename } }] };
}
export const currentVersion = record => {
  const version = record.versions?.find(v => v.id === record.currentVersion);
  if (!version) throw fail('Document version not found.', 404);
  return version;
};
const OPEN = ['open', 'accepted', 'needs-reanchor'];
export function reviewStatus(record, now = Date.now()) {
  const invitations = record.invitations ?? [];
  if (!invitations.length) return 'Not shared';
  const waiting = (record.comments ?? []).filter(c => OPEN.includes(c.status)).length + (record.proposals ?? []).filter(p => !p.status || p.status === 'pending').length;
  if (waiting) return 'Review items waiting';
  if (invitations.some(i => ['sent', 'opened', 'in_progress'].includes(i.status) && i.expiresAt > now)) return 'In review';
  return 'Shared';
}
// Keep the library list in step with the record. Never fails the caller: the record is the source of truth.
export async function syncIndex(io, owner, record) {
  try {
    await updateRecord(io, paths.index(owner), index => {
      const item = (index.documents ?? []).find(d => d.id === record.id);
      if (item) Object.assign(item, { updatedAt: record.updatedAt, currentVersion: record.currentVersion, versionCount: record.versions.length, paragraphCount: currentVersion(record).paragraphs.length, reviewStatus: reviewStatus(record) });
    });
  } catch { /* library list is refreshed on the next change */ }
}

// Generate a new .docx version from paragraph edits. The previous file is never modified.
export async function createVersion(io, { owner, record, edits, actor, source, summary }) {
  const current = currentVersion(record), buffer = await io.readBuffer(current.blobPath);
  if (!buffer) throw fail('The stored Word file could not be found.', 404);
  const next = patchParagraphs(buffer, edits), paragraphs = parseWordDocument(next);
  if (paragraphs.length !== current.paragraphs.length || paragraphs.some((p, i) => p.id !== current.paragraphs[i].id)) throw fail('The generated version failed validation and was not saved.', 500);
  const id = randomUUID(), blobPath = paths.version(owner, record.id, id), now = new Date().toISOString();
  await io.writeBuffer(blobPath, next, DOCX_MIME);
  const version = { id, parentId: current.id, createdAt: now, author: actor, source, summary, filename: record.filename, size: next.length, sha256: createHash('sha256').update(next).digest('hex'), blobPath, paragraphs };
  if (io.render) { try { version.renderPath = await io.render(owner, record.id, id, next); } catch { /* formatted view is optional */ } }
  record.versions = [...record.versions, version]; record.currentVersion = id; record.updatedAt = now;
  record.comments = (record.comments ?? []).map(c => reanchor(c, paragraphs, id));
  return version;
}

export async function acceptProposal(io, { owner, documentID, proposalId, actor }) {
  documentId(documentID);
  const { record, result } = await updateRecord(io, paths.record(owner, documentID), async rec => {
    const proposal = (rec.proposals ?? []).find(p => p.id === proposalId);
    if (!proposal) throw fail('Proposal not found.', 404);
    if (proposal.status && proposal.status !== 'pending') throw fail('This proposal has already been ' + proposal.status + '.', 409);
    const current = currentVersion(rec);
    if (proposal.baseVersion !== current.id) throw fail('This proposal was based on an older version. Reject it and ask for a new review.', 409);
    const base = new Map(current.paragraphs.map(p => [p.id, p.text])), edits = new Map();
    for (const p of proposal.paragraphs) {
      if (!base.has(p.id)) throw fail('The proposal does not match this document.', 409);
      if (p.text === base.get(p.id)) continue;
      const text = cleanEditText(p.text);
      if (!text.trim()) throw fail('The proposal would empty a paragraph.', 409);
      if (text !== base.get(p.id)) edits.set(p.id, text);
    }
    if (!edits.size) throw fail('This proposal contains no changes.', 409);
    const version = await createVersion(io, { owner, record: rec, edits, actor, source: { type: 'proposal', id: proposal.id, reviewer: proposal.reviewer }, summary: `Accepted revision from ${proposal.reviewer}: ${edits.size} paragraph${edits.size === 1 ? '' : 's'} edited` });
    const now = new Date().toISOString();
    Object.assign(proposal, { status: 'accepted', reviewedAt: now, resultVersion: version.id });
    for (const other of rec.proposals) if (other.id !== proposal.id && (!other.status || other.status === 'pending')) Object.assign(other, { status: 'stale', reviewedAt: now });
    addActivity(rec, actor, 'proposal.accepted', { proposalId, versionId: version.id, paragraphs: edits.size });
    return version;
  });
  await syncIndex(io, owner, record);
  return { version: result, currentVersion: result.id };
}
export async function rejectProposal(io, { owner, documentID, proposalId, actor }) {
  documentId(documentID);
  const { record, result } = await updateRecord(io, paths.record(owner, documentID), rec => {
    const proposal = (rec.proposals ?? []).find(p => p.id === proposalId);
    if (!proposal) throw fail('Proposal not found.', 404);
    if (proposal.status && proposal.status !== 'pending') throw fail('This proposal has already been ' + proposal.status + '.', 409);
    Object.assign(proposal, { status: 'rejected', reviewedAt: new Date().toISOString() });
    addActivity(rec, actor, 'proposal.rejected', { proposalId });
    return proposal;
  });
  await syncIndex(io, owner, record);
  return { proposal: result };
}

const TRANSITIONS = {
  accept: { from: ['open'], to: 'accepted', editOnly: true },
  reject: { from: ['open', 'accepted', 'needs-reanchor'], to: 'rejected' },
  resolve: { from: ['open'], to: 'resolved', commentOnly: true },
  reopen: { from: ['resolved', 'rejected', 'accepted'], to: 'open' }
};
export async function decideAnnotation(io, { owner, documentID, annotationId, action, actor }) {
  documentId(documentID);
  const rule = TRANSITIONS[action];
  if (!rule) throw fail('Unsupported action.');
  const { record, result } = await updateRecord(io, paths.record(owner, documentID), rec => {
    const item = (rec.comments ?? []).find(c => c.id === annotationId);
    if (!item) throw fail('Comment not found.', 404);
    if (!rule.from.includes(item.status)) throw fail(`A ${item.status} item cannot be ${action}ed.`, 409);
    const isEdit = EDIT_KINDS.includes(item.kind);
    if (rule.editOnly && !isEdit) throw fail('Only suggested changes can be accepted. Resolve comments instead.', 409);
    if (rule.commentOnly && isEdit) throw fail('Accept or reject suggested changes. Resolve applies to comments.', 409);
    item.status = rule.to; item.decidedAt = new Date().toISOString(); item.decidedBy = actor;
    addActivity(rec, actor, 'annotation.' + rule.to, { annotationId, kind: item.kind });
    return item;
  });
  await syncIndex(io, owner, record);
  return { comment: result };
}
export async function replyToAnnotation(io, { owner, documentID, annotationId, body, actor, role = 'researcher' }) {
  documentId(documentID);
  const { record, result } = await updateRecord(io, paths.record(owner, documentID), rec => {
    const item = (rec.comments ?? []).find(c => c.id === annotationId);
    if (!item) throw fail('Comment not found.', 404);
    if ((item.replies ?? []).length >= 100) throw fail('This thread has reached its reply limit.', 409);
    const reply = validateReply({ body }, { author: actor, role });
    item.replies = [...(item.replies ?? []), reply];
    addActivity(rec, actor, 'annotation.replied', { annotationId });
    return reply;
  });
  return { reply: result, record };
}
// Apply every accepted suggestion as one new version.
export async function publishSuggestions(io, { owner, documentID, actor }) {
  documentId(documentID);
  const { record, result } = await updateRecord(io, paths.record(owner, documentID), async rec => {
    const accepted = (rec.comments ?? []).filter(c => c.status === 'accepted' && EDIT_KINDS.includes(c.kind));
    if (!accepted.length) throw fail('Accept at least one suggested change first.', 409);
    const current = currentVersion(rec), edits = buildEdits(current.paragraphs, accepted), now = new Date().toISOString();
    for (const item of accepted) Object.assign(item, { status: 'applied', appliedAt: now });
    const version = await createVersion(io, { owner, record: rec, edits, actor, source: { type: 'suggestions', ids: accepted.map(a => a.id) }, summary: `Applied ${accepted.length} accepted suggestion${accepted.length === 1 ? '' : 's'} to ${edits.size} paragraph${edits.size === 1 ? '' : 's'}` });
    for (const item of accepted) item.appliedVersion = version.id;
    addActivity(rec, actor, 'suggestions.published', { versionId: version.id, count: accepted.length });
    return version;
  });
  await syncIndex(io, owner, record);
  return { version: result, currentVersion: result.id };
}
export function compareVersions(record, fromId, toId) {
  const find = id => { const v = record.versions.find(x => x.id === id); if (!v) throw fail('Version not found.', 404); return v; };
  return { from: fromId, to: toId, changes: compareParagraphs(find(fromId).paragraphs, find(toId).paragraphs) };
}
export function compareProposal(record, proposalId) {
  const proposal = (record.proposals ?? []).find(p => p.id === proposalId);
  if (!proposal) throw fail('Proposal not found.', 404);
  const base = record.versions.find(v => v.id === proposal.baseVersion);
  if (!base) throw fail('The version this proposal was based on is no longer available.', 404);
  return { proposalId, baseVersion: base.id, stale: proposal.baseVersion !== record.currentVersion, changes: compareParagraphs(base.paragraphs, proposal.paragraphs.map(p => ({ id: p.id, text: p.text }))) };
}
