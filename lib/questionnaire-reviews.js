import {readResearcherProfile} from './researcher-profile.js';
import {studyWithIdentity} from '../epq-survey-studio/src/researcher-profile.js';
import { decisionEventKey, decisionDeliveryStatus } from './review-decision-notifications.js';
import { createHash, randomBytes } from 'node:crypto';
import { validateDraft, validSessionId } from './cloud-schema.js';
import { studyProblems } from '../epq-survey-studio/src/study-tools.js';

const hash = value => createHash('sha256').update(value).digest('hex');
const indexPath = (owner, studyId) => `owners/${owner}/questionnaire-reviews/${hash(studyId)}.json`;
const tokenPath = token => `questionnaire-reviews/${hash(token)}.json`;
const fail = (code, status = 400, ui) => Object.assign(new Error(code), { status, code, ui });
export function reviewStudyId(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 200) throw fail('testInvalidRequest');
  return value;
}
export function approvedReviewer(user, email) {
  return Boolean(user?.id && !user.banned && !user.locked && user.emailAddresses?.some(item =>
    item.verification?.status === 'verified' && item.emailAddress?.trim().toLowerCase() === email));
}
function options(body) {
  if (!['link', 'email'].includes(body.access)) throw fail('testInvalidRequest');
  if (!Number.isInteger(body.days) || body.days < 1 || body.days > 30) throw fail('testInvalidRequest');
  const email = body.access === 'email' && typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (body.access === 'email' && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw fail('testEmailRequired');
  return { access: body.access, email, days: body.days };
}
export async function manageReview(read, write, owner, body, { authAvailable = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('testInvalidRequest');
  const studyId = reviewStudyId(body.studyId), path = indexPath(owner, studyId);
  const saved = await read(path);
  if (body.action === 'load') {
    if (!saved) return { link: null };
    const link = await read(tokenPath(saved.document.token));
    if (!link) return { link: null };
    const { study, reviews, createdAt, expiresAt, access, email } = link.document;
    const annotated = await Promise.all(reviews.map(async review => ({...review,notification:await decisionDeliveryStatus(read,owner,decisionEventKey(saved.document.token,review.id))})));
    return { link: { token: saved.document.token, revoked: saved.document.revoked, study, reviews:annotated, createdAt, expiresAt, access, email } };
  }
  if (body.action === 'revoke') {
    if (!saved || body.token !== saved.document.token) throw fail('testLinkChanged', 409);
    await write(path, { ...saved.document, revoked: true }, saved.revision);
    return { revoked: true };
  }
  if (body.action !== 'create') throw fail('testInvalidRequest');
  if (body.onlyIfMissing === true && saved && !saved.document.revoked) {
    const existing = await read(tokenPath(saved.document.token));
    if (existing && existing.document.expiresAt > Date.now()) {
      const {owner: _owner, studyId: _studyId, ...link} = existing.document;
      return {link:{...link,token:saved.document.token,revoked:false}};
    }
  }
  const config = options(body);
  if (config.access === 'email' && !authAvailable) throw fail('testAuthUnavailable', 503);
  const workspace = await read(`owners/${owner}/workspace.json`);
  if (!workspace || workspace.revision !== body.revision) throw fail('testSaveFirst', 409);
  const study = [workspace.document.study, ...(workspace.document.library ?? [])].find(item => item.id === studyId);
  if (!study) throw fail('testSaveFirst', 404);
  validateDraft(study);
  if (studyProblems(study).length) throw fail('testFixQuestions');
  const token = randomBytes(32).toString('hex'), createdAt = new Date().toISOString();
  const document = { owner, studyId, study: structuredClone(study), access: config.access, email: config.email,
    createdAt, expiresAt: Date.now() + config.days * 86400000, reviews: [] };
  await write(tokenPath(token), document);
  // CAS keeps two devices from silently replacing each other's invitations.
  try { await write(path, { token, revoked: false }, saved?.revision); }
  catch { throw fail('testLinkChanged', 409); }
  return { link: { token, revoked: false, ...Object.fromEntries(Object.entries(document).filter(([key]) => !['owner', 'studyId'].includes(key))) } };
}
async function context(read, token, getUser) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw fail('testUnavailable', 404);
  const stored = await read(tokenPath(token));
  if (!stored) throw fail('testUnavailable', 404);
  const link = stored.document, ui = link.study.ui;
  const index = await read(indexPath(link.owner, link.studyId));
  if (!index || index.document.revoked || index.document.token !== token || link.expiresAt <= Date.now()) throw fail('testExpired', 410, ui);
  let identity = null;
  if (link.access === 'email') {
    identity = await getUser();
    if (!identity) throw fail('testSignInRequired', 401, ui);
    if (!approvedReviewer(identity, link.email)) throw fail('testWrongEmail', 403, ui);
  }
  return { ...stored, identity, path: tokenPath(token) };
}
function feedback(body, study, verifiedEmail) {
  if (!validSessionId(body.id) || !['approved', 'changes_requested'].includes(body.decision) ||
      typeof body.name !== 'string' || !body.name.trim() || body.name.length > 120 ||
      typeof body.comment !== 'string' || body.comment.length > 10000 ||
      !body.questions || typeof body.questions !== 'object' || Array.isArray(body.questions)) throw fail('testInvalidFeedback');
  const codes = new Set(study.sections.flatMap(section => section.questions.map(question => question.code)));
  if (Object.entries(body.questions).some(([key, value]) => !codes.has(key) || typeof value !== 'string' || value.length > 2000)) throw fail('testInvalidFeedback');
  if (body.decision === 'changes_requested' && !body.comment.trim() && !Object.values(body.questions).some(value => value.trim())) throw fail('testFeedbackRequired');
  return { id: body.id, name: body.name.trim(), decision: body.decision, comment: body.comment.trim(),
    questions: Object.fromEntries(Object.entries(body.questions).filter(([, value]) => value.trim()).map(([key, value]) => [key, value.trim()])),
    ...(verifiedEmail ? { verifiedEmail } : {}) };
}
export async function reviewerRequest(read, write, body, getUser = async () => null, {onDecision} = {}) {
  if (!body || !['load', 'submit'].includes(body.action)) throw fail('testInvalidRequest');
  // Never trust a client-supplied reviewer identity or test-answer payload.
  const stored = await context(read, body.token, getUser), link = stored.document;
  if (body.action === 'load') {
    const {profile}=await readResearcherProfile(read,link.owner);
    return { study: studyWithIdentity(link.study,profile), expiresAt: link.expiresAt, access: link.access };
  }
  const complete = async review => {
    if (!onDecision) return {submittedAt:review.submittedAt};
    try {
      const result=await onDecision({owner:link.owner,study:link.study,review,eventKey:decisionEventKey(body.token,review.id)});
      return {submittedAt:review.submittedAt,notification:result.status};
    } catch {
      // Feedback is already stored. An email outage must never undo a decision.
      return {submittedAt:review.submittedAt,notification:'pending'};
    }
  };
  const clean = feedback(body, link.study, stored.identity ? link.email : null);
  const old = link.reviews.find(item => item.id === clean.id);
  if (old) {
    const { submittedAt, ...original } = old;
    if (JSON.stringify(original) !== JSON.stringify(clean)) throw fail('testFeedbackChanged', 409, link.study.ui);
    return complete(old);
  }
  if (link.reviews.length >= 100) throw fail('testReviewLimit', 429, link.study.ui);
  const submittedAt = new Date().toISOString();
  try { await write(stored.path, { ...link, reviews: [...link.reviews, { ...clean, submittedAt }] }, stored.revision); }
  catch { throw fail('testRetryFeedback', 409, link.study.ui); }
  return complete({...clean,submittedAt});
}
