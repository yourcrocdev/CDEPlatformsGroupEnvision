import { createHash } from 'node:crypto';
import { validSessionId } from './cloud-schema.js';
import { manageReview } from './questionnaire-reviews.js';
import { invitationEmail } from '../epq-survey-studio/src/invitation-email.js';

const fail = (code, status = 400) => Object.assign(new Error(code), { code, status });
export function senderAddress(env = process.env) {
  const domain = env.RESEND_EMAIL_DOMAIN;
  if (!env.RESEND_API_KEY || typeof domain !== 'string' || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(domain)) throw fail('inviteUnavailable', 503);
  return 'emails@' + domain.toLowerCase();
}
export async function invitationStatus(client, env = process.env) {
  const from = senderAddress(env), result = await client.domains.list();
  if (result.error) throw fail('inviteUnavailable', 503);
  const domain = result.data?.data?.find(item => item.name.toLowerCase() === env.RESEND_EMAIL_DOMAIN.toLowerCase());
  return { from, ready: domain?.status === 'verified', domain: env.RESEND_EMAIL_DOMAIN };
}
export async function sendReviewInvitation(read, write, client, owner, body, origin, env = process.env) {
  if (!body || !validSessionId(body.id) || typeof body.to !== 'string' || body.to.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.to) ||
      typeof body.name !== 'string' || body.name.length > 120) throw fail('inviteInvalid');
  const to = body.to.trim().toLowerCase();
  const { link } = await manageReview(read, write, owner, { action: 'load', studyId: body.studyId });
  if (!link || link.revoked || link.expiresAt <= Date.now() || link.token !== body.token) throw fail('testExpired', 410);
  if (link.access === 'email' && to !== link.email) throw fail('inviteMismatch');
  const from = senderAddress(env), path = `owners/${owner}/invitation-sends/${body.id}.json`;
  const signature = createHash('sha256').update(JSON.stringify({ from, to, name: body.name, token: body.token, studyId: body.studyId, origin })).digest('hex');
  let saved = await read(path);
  if (saved && saved.document.signature !== signature) throw fail('inviteChanged', 409);
  if (saved?.document.status === 'sent') return { sent: true, sentAt: saved.document.sentAt };
  if (!saved) {
    const workspace = await read(`owners/${owner}/workspace.json`);
    if (!workspace || workspace.revision !== body.revision) throw fail('testSaveFirst', 409);
    const template = [workspace.document.study, ...(workspace.document.library ?? [])].find(study => study.id === body.studyId);
    if (!template) throw fail('testSaveFirst', 409);
    // Freeze the actual outgoing email before the first provider call. A retry
    // must use this payload even if the owner later edits the dashboard template.
    const email = invitationEmail({ ...link.study, ui: template.ui }, { origin, token: link.token, expiresAt: link.expiresAt, access: link.access, reviewer: body.name });
    const payload = { from, to: [to], ...email };
    try { await write(path, { signature, payload, createdAt: Date.now(), status: 'pending' }); }
    catch { /* Another request with this ID may already have claimed the send. */ }
    saved = await read(path);
  }
  if (!saved) throw fail('inviteFailed', 503);
  if (saved.document.signature !== signature) throw fail('inviteChanged', 409);
  if (saved.document.status === 'sent') return { sent: true, sentAt: saved.document.sentAt };
  // Resend idempotency keys expire after 24h. Never silently resend an old uncertain attempt.
  if (Date.now() - saved.document.createdAt > 23 * 60 * 60 * 1000) throw fail('inviteExpiredRetry', 409);
  if (!(await invitationStatus(client, env)).ready) throw fail('inviteSetup', 503);
  const result = await client.emails.send(saved.document.payload, { idempotencyKey: 'envision-invitation-' + body.id });
  if (result.error || !result.data?.id) throw fail('inviteFailed', 503);
  const sentAt = new Date().toISOString();
  try { await write(path, { ...saved.document, status: 'sent', providerId: result.data.id, sentAt }, saved.revision); }
  catch {
    const existing = await read(path);
    if (existing?.document.status !== 'sent') throw fail('inviteFailed', 503);
    return { sent: true, sentAt: existing.document.sentAt };
  }
  return { sent: true, sentAt };
}
