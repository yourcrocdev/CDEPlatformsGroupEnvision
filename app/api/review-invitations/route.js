import { Resend } from 'resend';
import { ownerId, json, readJSON } from '../../../lib/api.js';
import { readPrivate, writePrivate } from '../../../lib/cloud-storage.js';
import { invitationStatus, sendReviewInvitation, senderAddress } from '../../../lib/review-invitations.js';
export const dynamic = 'force-dynamic';
const mail = () => { senderAddress(); return new Resend(process.env.RESEND_API_KEY); };
export async function GET(request) {
  try { await ownerId(request); return json(await invitationStatus(mail())); }
  catch (error) { return json({ code: error.code ?? 'inviteUnavailable' }, error.status ?? 503); }
}
export async function POST(request) {
  try {
    const owner = await ownerId(request, true), body = await readJSON(request);
    return json(await sendReviewInvitation(readPrivate, writePrivate, mail(), owner, body, new URL(request.url).origin));
  } catch (error) { return json({ code: error.code ?? 'inviteFailed' }, error.status ?? 503); }
}
