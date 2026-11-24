import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { makeDocx } from './testing/docx-fixture.js';
import { memoryIO } from './testing/memory-io.js';
import { parseWordDocument } from './document-review.js';
import { newDocumentRecord, paths, acceptProposal } from './document-service.js';
import { createDocumentInvitation, resendDocumentInvitation, revokeDocumentInvitation, loadDocumentReview, submitDocumentReview, invitationView } from './document-review-invitations.js';
const owner = 'user_1', origin = 'https://example.test';
async function setup() {
  const io = memoryIO(), bytes = makeDocx(['The quick brown fox.', 'Second paragraph here.']), id = randomUUID(), versionId = randomUUID(), blobPath = paths.version(owner, id, versionId);
  io.buffers.set(blobPath, bytes);
  await io.write(paths.record(owner, id), newDocumentRecord({ owner, id, versionId, filename: 'protocol.docx', bytes, paragraphs: parseWordDocument(bytes), blobPath, watermark: { enabled: true, template: 'MARK-{ROLE}-{REVIEWER}' } }));
  await io.write(paths.index(owner), { documents: [{ id, title: 'protocol', reviewStatus: 'Not shared' }] });
  const sent = [], mail = { emails: { send: async (payload, options) => { sent.push({ payload, options }); return sent.fail ? { error: { message: 'bad' } } : { data: { id: 'prov' + sent.length } }; } } };
  const invite = (body = {}) => createDocumentInvitation({ io, mail, owner, documentID: id, origin, from: 'a@b.test', body: { email: 'Rev@Example.com', mode: 'suggest', days: 7, ...body } });
  const tokenOf = () => sent.at(-1).payload.text.match(/#token=([a-f0-9]{64})/)[1];
  return { io, id, versionId, sent, mail, invite, tokenOf };
}
const record = async (io, id) => (await io.read(paths.record(owner, id))).document;
test('the invitation link uses the URL fragment, the token is stored only as a hash, and status updates', async () => {
  const { io, id, sent, invite, tokenOf } = await setup();
  const out = await invite({ reviewerName: 'Dr R' });
  assert.equal(out.invitation.status, 'sent'); assert.match(sent[0].payload.html, /document-review#token=[a-f0-9]{64}/); assert.doesNotMatch(sent[0].payload.html, /\?token=/);
  const saved = await record(io, id), inv = saved.invitations[0], token = tokenOf();
  assert.equal(inv.status, 'sent'); assert.equal(inv.email, 'rev@example.com'); assert.notEqual(inv.tokenHash, token); assert.equal(JSON.stringify(saved).includes(token), false);
  assert.equal(saved.activity.some(a => a.action === 'invitation.created'), true);
  assert.equal((await io.read(paths.index(owner))).document.documents[0].reviewStatus, 'In review');
  assert.equal(invitationView({ ...inv, status: 'sent', expiresAt: 1 }).status, 'expired'); assert.equal('tokenHash' in invitationView(inv), false);
});
test('previewing an invitation sends nothing and stores nothing', async () => {
  const { io, id, sent, invite } = await setup();
  const out = await invite({ preview: true, emailTemplate: { heading: 'Hello <b>{REVIEWER}</b>' }, reviewerName: 'Sam' });
  assert.match(out.preview.html, /Hello &lt;b&gt;Sam&lt;\/b&gt;/); assert.equal(sent.length, 0); assert.equal((await record(io, id)).invitations.length, 0);
});
test('a failed send disables the link and leaves a revocable record', async () => {
  const { io, id, sent, invite } = await setup(); sent.fail = true;
  await assert.rejects(() => invite(), { status: 503 });
  const inv = (await record(io, id)).invitations[0];
  assert.equal(inv.status, 'send_failed');
  const tokenFile = [...io.docs.entries()].find(([k]) => k.startsWith('document-review-tokens/'));
  assert.equal(tokenFile[1].doc.revoked, true, 'the undelivered link cannot be used');
  assert.deepEqual(await revokeDocumentInvitation({ io, owner, documentID: id, invitationID: inv.id }), { revoked: true });
});
test('validation: email, mode and expiry', async () => {
  const { invite } = await setup();
  await assert.rejects(() => invite({ email: 'nope' }), /valid reviewer email/); await assert.rejects(() => invite({ mode: 'x' }), /Choose suggest/); await assert.rejects(() => invite({ days: 99 }), /between 1 and 30/);
});
test('opening marks the invitation opened; suggestions are limited to the invitation and anchored', async () => {
  const { io, id, versionId, invite, tokenOf } = await setup(); await invite(); const token = tokenOf();
  const view = await loadDocumentReview({ io, token });
  assert.equal(view.document.mode, 'suggest'); assert.equal(view.document.watermark.text, 'MARK-REVIEWER-rev@example.com');
  assert.equal((await record(io, id)).invitations[0].status, 'opened');
  const out = await submitDocumentReview({ io, token, body: { action: 'annotate', versionId, paragraphId: '1', quote: 'quick brown', start: 4, end: 15, kind: 'replace', replacement: 'slow red', body: 'tone' } });
  assert.equal(out.comment.kind, 'replace'); assert.equal((await record(io, id)).invitations[0].status, 'in_progress');
  await assert.rejects(() => submitDocumentReview({ io, token, body: { action: 'annotate', versionId: 'old', paragraphId: '1', quote: 'quick', start: 4, end: 9, body: 'x' } }), { status: 409 });
  await assert.rejects(() => submitDocumentReview({ io, token, body: { action: 'annotate', versionId, paragraphId: '1', quote: 'nope', start: 4, end: 9, body: 'x' } }), { status: 409 });
  await assert.rejects(() => submitDocumentReview({ io, token, body: { action: 'propose', versionId, paragraphs: [] } }), { status: 403 });
  const reply = await submitDocumentReview({ io, token, body: { action: 'reply', annotationId: out.comment.id, body: 'More detail' } });
  assert.equal(reply.reply.role, 'reviewer'); assert.equal((await loadDocumentReview({ io, token })).document.comments[0].replies.length, 1);
  assert.equal((await submitDocumentReview({ io, token, body: { action: 'finish' } })).finished, true); assert.equal((await record(io, id)).invitations[0].status, 'submitted');
});
test('reviewers only see and reply to their own comments', async () => {
  const { io, versionId, invite, tokenOf } = await setup(); await invite(); const a = tokenOf(); await invite({ email: 'two@example.com' }); const b = tokenOf();
  const mine = await submitDocumentReview({ io, token: a, body: { action: 'annotate', versionId, paragraphId: '1', quote: 'quick', start: 4, end: 9, body: 'A' } });
  assert.equal((await loadDocumentReview({ io, token: b })).document.comments.length, 0);
  await assert.rejects(() => submitDocumentReview({ io, token: b, body: { action: 'reply', annotationId: mine.comment.id, body: 'hijack' } }), { status: 404 });
});
test('editors may only comment, can submit a proposal once per change and are capped', async () => {
  const { io, id, versionId, invite, tokenOf } = await setup(); await invite({ mode: 'edit' }); const token = tokenOf();
  const base = (await loadDocumentReview({ io, token })).document.paragraphs;
  await assert.rejects(() => submitDocumentReview({ io, token, body: { action: 'annotate', versionId, paragraphId: '1', quote: 'quick', start: 4, end: 9, kind: 'delete' } }), { status: 403 });
  await assert.rejects(() => submitDocumentReview({ io, token, body: { versionId, paragraphs: base } }), /not changed anything/);
  await assert.rejects(() => submitDocumentReview({ io, token, body: { versionId, paragraphs: base.map(p => ({ ...p, text: '' })) } }), /empty/);
  const edited = base.map(p => ({ id: p.id, text: p.id === '2' ? 'Edited\nsecond.' : p.text }));
  const out = await submitDocumentReview({ io, token, body: { versionId, paragraphs: edited } });
  const saved = await record(io, id), proposal = saved.proposals[0];
  assert.equal(proposal.paragraphs[1].text, 'Edited second.'); assert.equal(saved.invitations[0].status, 'submitted'); assert.equal(out.proposalId, proposal.id);
  for (let i = 0; i < 4; i++) await submitDocumentReview({ io, token, body: { versionId, paragraphs: edited } });
  await assert.rejects(() => submitDocumentReview({ io, token, body: { versionId, paragraphs: edited } }), { status: 429 });
  const accepted = await acceptProposal(io, { owner, documentID: id, proposalId: proposal.id, actor: owner });
  assert.equal(accepted.version.paragraphs[1].text, 'Edited second.');
});
test('revoked and expired links stop working; unknown tokens disclose nothing', async () => {
  const { io, id, invite, tokenOf } = await setup(); await invite(); const token = tokenOf();
  await revokeDocumentInvitation({ io, owner, documentID: id, invitationID: (await record(io, id)).invitations[0].id });
  await assert.rejects(() => loadDocumentReview({ io, token }), { status: 410 });
  await assert.rejects(() => submitDocumentReview({ io, token, body: { action: 'finish' } }), { status: 410 });
  await assert.rejects(() => loadDocumentReview({ io, token: 'f'.repeat(64) }), { status: 404 }); await assert.rejects(() => loadDocumentReview({ io, token: 'short' }), { status: 404 });
  await invite(); const second = tokenOf(); const file = [...io.docs.entries()].find(([k, v]) => v.doc.invitationId && !v.doc.revoked); file[1].doc.expiresAt = Date.now() - 1;
  await assert.rejects(() => loadDocumentReview({ io, token: second }), { status: 410 });
});
test('resending rotates the link: old link works until the new email is accepted, then stops', async () => {
  const { io, id, sent, mail, invite, tokenOf } = await setup(); await invite(); const oldToken = tokenOf(), invitationID = (await record(io, id)).invitations[0].id;
  sent.fail = true;
  await assert.rejects(() => resendDocumentInvitation({ io, mail, owner, documentID: id, invitationID, origin, from: 'a@b.test' }), { status: 503 });
  await loadDocumentReview({ io, token: oldToken }); sent.fail = false;
  const out = await resendDocumentInvitation({ io, mail, owner, documentID: id, invitationID, origin, from: 'a@b.test' }); const newToken = tokenOf();
  assert.notEqual(newToken, oldToken); assert.equal(out.invitation.status, 'sent');
  await assert.rejects(() => loadDocumentReview({ io, token: oldToken }), { status: 410 }); assert.ok((await loadDocumentReview({ io, token: newToken })).document);
  assert.equal(sent.at(-1).options.idempotencyKey.endsWith('-1'), true);
  await revokeDocumentInvitation({ io, owner, documentID: id, invitationID });
  await assert.rejects(() => resendDocumentInvitation({ io, mail, owner, documentID: id, invitationID, origin, from: 'a@b.test' }), { status: 409 });
});
