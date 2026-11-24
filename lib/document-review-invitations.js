import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { documentId } from './document-review.js';
import { validateAnnotation, validateReply, cleanEditText, ANNOTATION_KINDS } from './document-core.js';
import { updateRecord, addActivity, currentVersion, paths, syncIndex } from './document-service.js';
import { documentWatermarkFooter } from './document-watermark.js';
import { emailLayout, emailParagraph, emailButton } from '../epq-survey-studio/src/email-layout.js';
import { brandingOrDefault } from '../epq-survey-studio/src/email-branding.js';
const hash=value=>createHash('sha256').update(value).digest('hex');
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=(value,max)=>String(value??'').replace(/[\r\n\0-\x1f]/g,' ').trim().slice(0,max);
const tokenPath=token=>'document-review-tokens/'+hash(token)+'.json';
export function invitationTemplate(input={},context={}){
 const subject=clean(input.subject||'Document review requested: {DOCUMENT}',180);
 const heading=clean(input.heading||'You have been invited to review a document',180);
 const message=clean(input.message||'Please review the document using the secure link below.',3000);
 const button=clean(input.button||'Open document review',80);
 const footer=clean(input.footer||'This link is private and intended only for the invited reviewer.',500);
 const values={DOCUMENT:clean(context.documentTitle,160),REVIEWER:clean(context.reviewer,120),ROLE:context.mode==='edit'?'Editor':'Reviewer',EXPIRES:context.expires||''};
 const expand=value=>value.replace(/\{([A-Z]+)\}/g,(_m,k)=>values[k]??'');
 const url=String(context.url||''),brand=brandingOrDefault(context.branding),year=new Date().toLocaleDateString('en-GB',{timeZone:'Europe/London',year:'numeric'});
 const copyright=brand.copyright.replace(/\{year\}/g,year),identity=clean(context.identity,240);
 let origin='https://invalid.example';try{origin=new URL(url).origin;}catch{}
 const body='<h1 style="font-size:26px;line-height:1.25;color:'+brand.dark+';margin:0 0 22px;font-weight:600">'+escape(expand(heading))+'</h1><p style="'+emailParagraph+'">'+escape(expand(message)).replaceAll('\n','<br>')+'</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dfe6e1;border-left:3px solid '+brand.accent+';margin:24px 0"><tr><td style="padding:18px 20px;font-size:14px;line-height:1.8"><strong>Document:</strong> '+escape(values.DOCUMENT)+'<br><strong>Permission:</strong> '+escape(values.ROLE)+'<br><strong>Expires:</strong> '+escape(values.EXPIRES)+'</td></tr></table><p style="margin:0">'+emailButton(url,expand(button),brand.accent)+'</p>';
 const html=emailLayout({origin,title:expand(subject),preheader:expand(heading),brand:brand.brand,product:brand.product,identity,body,footer:expand(footer),copyright,disclaimer:'',palette:{accent:brand.accent,canvas:brand.canvas,card:brand.card,ink:brand.ink}});
 return {subject:expand(subject),html,text:[expand(heading),expand(message),'Document: '+values.DOCUMENT,'Permission: '+values.ROLE,'Expires: '+values.EXPIRES,url,expand(footer),copyright,identity].filter(Boolean).join('\n\n')};
}
const TOKEN = /^[a-f0-9]{64}$/;
const ACTIVE = ['pending', 'sent', 'opened', 'in_progress'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_COMMENTS_PER_INVITATION = 100, MAX_PROPOSALS_PER_INVITATION = 5;
const linkFor = (origin, token) => origin + '/document-review#token=' + token;
// Status shown to the owner: expiry is computed, never stored.
export function invitationView(invitation, now = Date.now()) {
  const { tokenHash, token, template, ...rest } = invitation;
  return { ...rest, status: ACTIVE.includes(rest.status) && rest.expiresAt <= now ? 'expired' : rest.status };
}
async function deliver({ mail, from, to, template, id, attempt }) {
  const sent = await mail.emails.send({ from, to: [to], subject: template.subject, html: template.html, text: template.text }, { idempotencyKey: 'envision-document-review-' + id + (attempt ? '-' + attempt : '') });
  if (sent.error || !sent.data?.id) throw fail('The invitation email could not be sent.', 503);
  return sent.data.id;
}
async function setTokenRevoked(io, token, revoked = true) {
  const path = tokenPath(token), saved = await io.read(path);
  if (saved && saved.document.revoked !== revoked) { try { await io.write(path, { ...saved.document, revoked }, saved.revision); } catch { const again = await io.read(path); if (again) await io.write(path, { ...again.document, revoked }, again.revision); } }
}
async function setTokenRevokedByHash(io, tokenHash) {
  const path = 'document-review-tokens/' + tokenHash + '.json', saved = await io.read(path);
  if (saved && !saved.document.revoked) await io.write(path, { ...saved.document, revoked: true }, saved.revision);
}
export async function createDocumentInvitation({ io, mail, owner, documentID, body, origin, from, branding = null, identity = '', actor = owner }) {
  documentId(documentID);
  const path = paths.record(owner, documentID), saved = await io.read(path);
  if (!saved) throw fail('Document not found.', 404);
  const email = clean(body?.email, 254).toLowerCase();
  if (!EMAIL.test(email)) throw fail('Enter a valid reviewer email.');
  const mode = body.mode;
  if (!['suggest', 'edit'].includes(mode)) throw fail('Choose suggest changes or direct editing.');
  const days = Number(body.days ?? 14);
  if (!Number.isInteger(days) || days < 1 || days > 30) throw fail('Invitation expiry must be between 1 and 30 days.');
  const reviewerName = clean(body.reviewerName, 120), emailTemplate = sanitiseTemplate(body.emailTemplate);
  const token = randomBytes(32).toString('hex'), id = randomUUID(), expiresAt = Date.now() + days * 86400000, expires = new Date(expiresAt).toUTCString();
  const context = { documentTitle: saved.document.filename, reviewer: reviewerName, mode, expires, url: linkFor(origin, token), branding, identity };
  const template = invitationTemplate(emailTemplate, context);
  if (body.preview === true) return { preview: { subject: template.subject, html: template.html, text: template.text.replace(token, 'PREVIEW') } };
  const createdAt = new Date().toISOString();
  await io.write(tokenPath(token), { owner, documentId: documentID, invitationId: id, email, mode, expiresAt, createdAt, revoked: false });
  const invitation = { id, email, reviewerName, mode, tokenHash: hash(token), expiresAt, createdAt, status: 'pending', template: emailTemplate };
  await updateRecord(io, path, record => { record.invitations = [...(record.invitations ?? []), invitation]; record.updatedAt = createdAt; addActivity(record, actor, 'invitation.created', { invitationId: id, email, mode }); });
  try {
    const providerId = await deliver({ mail, from, to: email, template, id });
    const { record } = await updateRecord(io, path, record => { const item = record.invitations.find(x => x.id === id); Object.assign(item, { status: 'sent', sentAt: new Date().toISOString(), providerId }); });
    await syncIndex(io, owner, record);
  } catch {
    // A link that was never delivered must not stay usable.
    await setTokenRevoked(io, token);
    try { const { record } = await updateRecord(io, path, record => { Object.assign(record.invitations.find(x => x.id === id), { status: 'send_failed', failedAt: new Date().toISOString() }); }); await syncIndex(io, owner, record); } catch { /* status is corrected on the next change */ }
    throw fail('The invitation could not be sent and its link has been disabled. Check the address and try again.', 503);
  }
  return { sent: true, invitation: { id, email, mode, expiresAt, status: 'sent' } };
}
// Rotate the link and email it again. The previous link keeps working until the new email has been accepted.
export async function resendDocumentInvitation({ io, mail, owner, documentID, invitationID, body = {}, origin, from, branding = null, identity = '', actor = owner }) {
  documentId(documentID);
  const path = paths.record(owner, documentID), saved = await io.read(path);
  if (!saved) throw fail('Document not found.', 404);
  const invitation = saved.document.invitations?.find(x => x.id === invitationID);
  if (!invitation) throw fail('Invitation not found.', 404);
  if (['revoked', 'submitted'].includes(invitation.status)) throw fail('This invitation can no longer be resent. Create a new invitation instead.', 409);
  const now = Date.now(), days = Number(body.days ?? 14);
  if (!Number.isInteger(days) || days < 1 || days > 30) throw fail('Invitation expiry must be between 1 and 30 days.');
  const expiresAt = invitation.expiresAt > now ? invitation.expiresAt : now + days * 86400000;
  const token = randomBytes(32).toString('hex'), attempt = String((invitation.resendCount ?? 0) + 1);
  const template = invitationTemplate(invitation.template ?? {}, { documentTitle: saved.document.filename, reviewer: invitation.reviewerName, mode: invitation.mode, expires: new Date(expiresAt).toUTCString(), url: linkFor(origin, token), branding, identity });
  await io.write(tokenPath(token), { owner, documentId: documentID, invitationId: invitation.id, email: invitation.email, mode: invitation.mode, expiresAt, createdAt: new Date().toISOString(), revoked: false });
  let providerId;
  try { providerId = await deliver({ mail, from, to: invitation.email, template, id: invitation.id, attempt }); }
  catch { await setTokenRevoked(io, token); throw fail('The invitation could not be sent again. The previous link has not been changed.', 503); }
  const oldHash = invitation.tokenHash;
  const { record } = await updateRecord(io, path, record => {
    const item = record.invitations.find(x => x.id === invitationID);
    Object.assign(item, { tokenHash: hash(token), expiresAt, status: item.status === 'in_progress' ? 'in_progress' : 'sent', resentAt: new Date().toISOString(), resendCount: (item.resendCount ?? 0) + 1, providerId });
    addActivity(record, actor, 'invitation.resent', { invitationId: invitationID });
  });
  if (oldHash) await setTokenRevokedByHash(io, oldHash);
  await syncIndex(io, owner, record);
  return { sent: true, invitation: invitationView(record.invitations.find(x => x.id === invitationID)) };
}
export async function revokeDocumentInvitation({ io, owner, documentID, invitationID, actor = owner }) {
  documentId(documentID);
  const { record, result } = await updateRecord(io, paths.record(owner, documentID), record => {
    const item = record.invitations?.find(x => x.id === invitationID);
    if (!item) throw fail('Invitation not found.', 404);
    const hashToRevoke = item.tokenHash;
    Object.assign(item, { status: 'revoked', revokedAt: new Date().toISOString() });
    addActivity(record, actor, 'invitation.revoked', { invitationId: invitationID });
    return hashToRevoke;
  });
  if (result) await setTokenRevokedByHash(io, result);
  await syncIndex(io, owner, record);
  return { revoked: true };
}
// Keep only known, size-limited template fields.
function sanitiseTemplate(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  return Object.fromEntries([['subject', 180], ['heading', 180], ['message', 3000], ['button', 80], ['footer', 500]].map(([key, max]) => [key, clean(source[key], max)]).filter(([, value]) => value));
}
export async function readInvitation(io, token) {
  if (typeof token !== 'string' || !TOKEN.test(token)) throw fail('Review link not found.', 404);
  const saved = await io.read(tokenPath(token));
  if (!saved) throw fail('Review link not found.', 404);
  const invite = saved.document;
  if (invite.revoked || invite.expiresAt <= Date.now()) throw fail('This review link has expired or been revoked.', 410);
  return invite;
}
const roleOf = invite => invite.mode === 'edit' ? 'EDITOR' : 'REVIEWER';
export const watermarkFor = (record, invite) => documentWatermarkFooter(record.watermark, { role: roleOf(invite), documentTitle: record.filename, reviewer: invite.email });
export async function loadDocumentReview({ io, token }) {
  const invite = await readInvitation(io, token);
  const path = paths.record(invite.owner, invite.documentId), doc = await io.read(path);
  if (!doc) throw fail('Document not found.', 404);
  const record = doc.document, version = currentVersion(record), mine = record.invitations?.find(x => x.id === invite.invitationId);
  if (!mine || mine.status === 'revoked') throw fail('This review link has expired or been revoked.', 410);
  if (['pending', 'sent'].includes(mine.status)) {
    try { const { record: updated } = await updateRecord(io, path, r => { const item = r.invitations.find(x => x.id === invite.invitationId); if (item && ['pending', 'sent'].includes(item.status)) { Object.assign(item, { status: 'opened', openedAt: new Date().toISOString() }); addActivity(r, invite.email, 'invitation.opened', { invitationId: invite.invitationId }); } }); await syncIndex(io, invite.owner, updated); } catch { /* opening is recorded on a later request */ }
  }
  const comments = (record.comments ?? []).filter(c => c.invitationId === invite.invitationId).map(({ decidedBy, ...c }) => c);
  const proposals = (record.proposals ?? []).filter(p => p.invitationId === invite.invitationId).map(p => ({ id: p.id, createdAt: p.createdAt, status: p.status ?? 'pending' }));
  return { document: { id: record.id, title: record.filename, versionId: version.id, versionCount: record.versions.length, paragraphs: version.paragraphs, comments, proposals, mode: invite.mode, expiresAt: invite.expiresAt, hasFormatted: Boolean(version.renderPath), exportAvailable: true, watermark: watermarkFor(record, invite) } };
}
export async function submitDocumentReview({ io, token, body }) {
  const invite = await readInvitation(io, token), path = paths.record(invite.owner, invite.documentId);
  if (!body || typeof body !== 'object') throw fail('Invalid request.');
  const action = body.action ?? (Array.isArray(body.paragraphs) ? 'propose' : 'annotate');
  const { record, result } = await updateRecord(io, path, record => {
    const version = currentVersion(record), item = record.invitations?.find(x => x.id === invite.invitationId);
    if (!item || item.status === 'revoked') throw fail('This review link has expired or been revoked.', 410);
    const actor = invite.email, now = new Date().toISOString();
    if (action !== 'reply' && action !== 'finish' && body.versionId !== version.id) throw fail('The document has changed. Reload before submitting.', 409);
    if (action === 'annotate') {
      if ((record.comments ?? []).filter(c => c.invitationId === invite.invitationId).length >= MAX_COMMENTS_PER_INVITATION) throw fail('This review link has reached its comment limit.', 429);
      const annotation = validateAnnotation(body, version.paragraphs, { versionId: version.id, author: actor, role: invite.mode === 'edit' ? 'editor' : 'reviewer', invitationId: invite.invitationId, allowedKinds: invite.mode === 'suggest' ? ANNOTATION_KINDS : ['comment'] });
      record.comments = [...(record.comments ?? []), annotation];
      Object.assign(item, { status: 'in_progress', lastActivityAt: now });
      addActivity(record, actor, 'annotation.created', { annotationId: annotation.id, kind: annotation.kind });
      return { submitted: true, comment: annotation };
    }
    if (action === 'reply') {
      const thread = (record.comments ?? []).find(c => c.id === body.annotationId && c.invitationId === invite.invitationId);
      if (!thread) throw fail('Comment not found.', 404);
      if ((thread.replies ?? []).length >= 100) throw fail('This thread has reached its reply limit.', 429);
      const reply = validateReply(body, { author: actor, role: invite.mode === 'edit' ? 'editor' : 'reviewer' });
      thread.replies = [...(thread.replies ?? []), reply];
      addActivity(record, actor, 'annotation.replied', { annotationId: thread.id });
      return { submitted: true, reply };
    }
    if (action === 'propose') {
      if (invite.mode !== 'edit') throw fail('This link does not allow direct editing.', 403);
      if ((record.proposals ?? []).filter(p => p.invitationId === invite.invitationId).length >= MAX_PROPOSALS_PER_INVITATION) throw fail('This review link has reached its submission limit.', 429);
      if (!Array.isArray(body.paragraphs) || body.paragraphs.length !== version.paragraphs.length || body.paragraphs.some((p, i) => !p || p.id !== version.paragraphs[i].id || typeof p.text !== 'string' || p.text.length > 20000)) throw fail('The proposed document revision is invalid.');
      const paragraphs = body.paragraphs.map((p, i) => ({ id: p.id, text: p.text === version.paragraphs[i].text ? p.text : cleanEditText(p.text) }));
      if (paragraphs.some((p, i) => p.text !== version.paragraphs[i].text && !p.text.trim())) throw fail('A paragraph cannot be left empty.');
      if (paragraphs.every((p, i) => p.text === version.paragraphs[i].text)) throw fail('You have not changed anything yet.');
      const proposal = { id: randomUUID(), invitationId: invite.invitationId, reviewer: actor, createdAt: now, baseVersion: version.id, status: 'pending', paragraphs };
      record.proposals = [...(record.proposals ?? []), proposal];
      Object.assign(item, { status: 'submitted', submittedAt: now });
      addActivity(record, actor, 'proposal.submitted', { proposalId: proposal.id, paragraphs: paragraphs.filter((p, i) => p.text !== version.paragraphs[i].text).length });
      return { submitted: true, proposalId: proposal.id };
    }
    if (action === 'finish') {
      Object.assign(item, { status: 'submitted', submittedAt: now });
      addActivity(record, actor, 'review.finished', { invitationId: invite.invitationId });
      return { submitted: true, finished: true };
    }
    throw fail('Unsupported action.');
  });
  await syncIndex(io, invite.owner, record);
  return result;
}
