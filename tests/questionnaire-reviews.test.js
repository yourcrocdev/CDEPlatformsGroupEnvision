import test from 'node:test';
import assert from 'node:assert/strict';
import { initialStudy } from '../epq-survey-studio/src/questionnaire.js';
import { approvedReviewer, manageReview, reviewerRequest } from '../lib/questionnaire-reviews.js';
import { questionnaireHTML, reviewQuestions, cleanTestAnswers, testAnswersComplete } from '../epq-survey-studio/src/questionnaire-review-tools.js';
import { uiFieldGroups, interfaceText } from '../epq-survey-studio/src/appearance.js';

function fixture() {
  let count = 0;
  const data = new Map();
  const read = async path => data.has(path) ? structuredClone(data.get(path)) : null;
  const write = async (path, document, expected) => {
    if ((data.get(path)?.revision ?? null) !== (expected ?? null)) throw new Error('ETag mismatch');
    const revision = String(++count); data.set(path, { document: structuredClone(document), revision }); return revision;
  };
  const study = structuredClone(initialStudy);
  data.set('owners/owner/workspace.json', { document: { study, library: [] }, revision: 'workspace' });
  const create = async (extra = {}) => (await manageReview(read, write, 'owner', { action: 'create', studyId: study.id, revision: 'workspace', access: 'link', days: 7, ...extra }, { authAvailable: true })).link;
  return { data, read, write, study, create };
}
const review = { id: 'c1a9a628-4f96-4e82-a776-123456789abc', name: 'Reviewer', decision: 'approved', comment: 'Ready to use.', questions: {} };
const user = { id: 'reviewer', emailAddresses: [{ emailAddress: 'Approved@Example.com', verification: { status: 'verified' } }] };

test('link exposes only a fixed questionnaire snapshot, not owner data or reviews', async () => {
  const f = fixture(), link = await f.create();
  assert.match(link.token, /^[a-f0-9]{64}$/);
  assert.equal(link.owner, undefined);
  f.data.get('owners/owner/workspace.json').document.study.title = 'Edited later';
  const loaded = await reviewerRequest(f.read, f.write, { token: link.token, action: 'load' });
  assert.equal(loaded.study.title, initialStudy.title);
  assert.equal(loaded.reviews, undefined); assert.equal(loaded.owner, undefined);
  assert.equal(loaded.study.sections.flatMap(s => s.questions).length, 3);
});
test('creation requires a saved current revision and a checked questionnaire', async () => {
  const f = fixture();
  await assert.rejects(f.create({ revision: 'stale' }), error => error.status === 409);
  f.data.get('owners/owner/workspace.json').document.study.sections[0].questions[0].text = '';
  await assert.rejects(f.create(), error => error.code === 'testFixQuestions');
  await assert.rejects(f.create({ access: 'anything' }), error => error.status === 400);
  await assert.rejects(f.create({ days: 31 }), error => error.status === 400);
});
test('owner scope prevents creating or revoking another owner’s link', async () => {
  const f = fixture(), link = await f.create();
  assert.deepEqual(await manageReview(f.read, f.write, 'other', { action: 'load', studyId: f.study.id }), { link: null });
  await assert.rejects(manageReview(f.read, f.write, 'other', { action: 'revoke', studyId: f.study.id, token: link.token }));
  await assert.rejects(manageReview(f.read, f.write, 'other', { action: 'create', studyId: f.study.id, revision: 'workspace', access: 'link', days: 7 }));
});
test('tokens expire, can be revoked and are invalidated by a replacement link', async () => {
  const f = fixture(), first = await f.create(), second = await f.create();
  await assert.rejects(reviewerRequest(f.read, f.write, { token: first.token, action: 'load' }), error => error.status === 410);
  await assert.rejects(manageReview(f.read, f.write, 'owner', { action: 'revoke', studyId: f.study.id, token: first.token }), error => error.status === 409);
  await manageReview(f.read, f.write, 'owner', { action: 'revoke', studyId: f.study.id, token: second.token });
  await assert.rejects(reviewerRequest(f.read, f.write, { token: second.token, action: 'load' }), error => error.status === 410);
  const third = await f.create();
  for (const [path, stored] of f.data) if (path.startsWith('questionnaire-reviews/') && stored.document.expiresAt === third.expiresAt) stored.document.expiresAt = 0;
  await assert.rejects(reviewerRequest(f.read, f.write, { token: third.token, action: 'load' }), error => error.status === 410);
  await assert.rejects(reviewerRequest(f.read, f.write, { token: '../../owner', action: 'load' }), error => error.status === 404);
});
test('email links require the matching verified, unblocked Clerk account for reads and writes', async () => {
  const f = fixture(), link = await f.create({ access: 'email', email: ' APPROVED@example.com ' });
  for (const action of ['load', 'submit']) {
    const body = { ...review, token: link.token, action, email: 'approved@example.com' };
    await assert.rejects(reviewerRequest(f.read, f.write, body), error => error.status === 401);
    for (const wrong of [{ ...user, banned: true }, { ...user, locked: true }, { ...user, emailAddresses: [{ emailAddress: 'approved@example.com', verification: { status: 'unverified' } }] }, { ...user, emailAddresses: [{ emailAddress: 'wrong@example.com', verification: { status: 'verified' } }] }]) {
      await assert.rejects(reviewerRequest(f.read, f.write, body, async () => wrong), error => error.status === 403);
    }
  }
  const opened = await reviewerRequest(f.read, f.write, { token: link.token, action: 'load' }, async () => user);
  assert.equal(opened.access, 'email'); assert.equal(opened.email, undefined);
  await reviewerRequest(f.read, f.write, { ...review, token: link.token, action: 'submit', verifiedEmail: 'forged@example.com' }, async () => user);
  const saved = await manageReview(f.read, f.write, 'owner', { action: 'load', studyId: f.study.id });
  assert.equal(saved.link.reviews[0].verifiedEmail, 'approved@example.com');
  assert.equal(approvedReviewer(user, 'approved@example.com'), true);
});
test('missing auth configuration or invalid recipient fails email-link creation', async () => {
  const f = fixture();
  await assert.rejects(f.create({ access: 'email', email: 'invalid' }), error => error.code === 'testEmailRequired');
  await assert.rejects(manageReview(f.read, f.write, 'owner', { action: 'create', studyId: f.study.id, access: 'email', email: 'valid@example.com', days: 7 }), error => error.code === 'testAuthUnavailable');
});
test('review submissions are retry-safe and exclude test answers and claimed identities', async () => {
  const f = fixture(), link = await f.create();
  const body = { ...review, token: link.token, action: 'submit', answers: { CONSENT01: '1' }, verifiedEmail: 'forged@example.com' };
  const first = await reviewerRequest(f.read, f.write, body);
  assert.deepEqual(await reviewerRequest(f.read, f.write, body), first);
  const stored = await manageReview(f.read, f.write, 'owner', { action: 'load', studyId: f.study.id });
  assert.equal(stored.link.reviews.length, 1);
  assert.equal(stored.link.reviews[0].answers, undefined); assert.equal(stored.link.reviews[0].verifiedEmail, undefined);
  assert.ok([...f.data.keys()].every(path => !path.includes('/interviews/') && !path.includes('/drafts/')));
  const loaded = await reviewerRequest(f.read, f.write, { token: link.token, action: 'load' });
  assert.equal(loaded.reviews, undefined);
  await assert.rejects(reviewerRequest(f.read, f.write, { ...body, comment: 'Changed' }), error => error.status === 409);
});
test('changes requested require a reason and comments must refer to snapshot questions', async () => {
  const f = fixture(), link = await f.create(), body = { ...review, token: link.token, action: 'submit', decision: 'changes_requested', comment: '' };
  await assert.rejects(reviewerRequest(f.read, f.write, body), error => error.code === 'testFeedbackRequired');
  await assert.rejects(reviewerRequest(f.read, f.write, { ...body, questions: { UNKNOWN: 'change' } }), error => error.code === 'testInvalidFeedback');
  await reviewerRequest(f.read, f.write, { ...body, questions: { CONSENT01: 'Clarify wording' } });
});
test('simultaneous feedback uses CAS rather than losing a reviewer’s submission', async () => {
  const f = fixture(), link = await f.create();
  const results = await Promise.allSettled([reviewerRequest(f.read, f.write, { ...review, token: link.token, action: 'submit' }), reviewerRequest(f.read, f.write, { ...review, id: 'd1a9a628-4f96-4e82-a776-123456789abc', token: link.token, action: 'submit' })]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.code, 'testRetryFeedback');
});
test('readable offline exports include questions, codes, notes and routing, escaping markup', () => {
  const study = structuredClone(initialStudy); study.title = '<script>alert(1)</script>'; study.ui = { testVersion: 'Revision label', testTitle: 'My review title' };
  const html = questionnaireHTML(study);
  assert.ok(html.includes('&lt;script&gt;')); assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('Revision label')); assert.ok(html.includes('ATT01')); assert.ok(html.includes('CONSENT01 equals 1'));
  assert.ok(html.includes(study.sections[0].questions[0].instruction));
  assert.equal(interfaceText(study).testTitle, 'My review title');
  assert.ok(uiFieldGroups['Test questionnaire'].testExpired);
});
test('test routing clears answers hidden by changes and honours consent gates', () => {
  const study = structuredClone(initialStudy);
  assert.deepEqual(reviewQuestions(study, {}).map(question => question.code), ['CONSENT01']);
  assert.equal(testAnswersComplete(study, {}), false);
  assert.equal(reviewQuestions(study, { CONSENT01: '1' }).length, 3);
  assert.equal(testAnswersComplete(study, { CONSENT01: '1' }), true);
  assert.equal(reviewQuestions(study, { CONSENT01: '2' }).length, 1);
  assert.deepEqual(cleanTestAnswers(study, { CONSENT01: '2', ATT01: '4' }), { CONSENT01: '2' });
});

test('sending reuses an active link and never replaces edited questionnaire text', async () => {
  const f = fixture(), original = await f.create();
  const workspace = f.data.get('owners/owner/workspace.json');
  workspace.document.study.ui = { inviteHeading: 'My own headline', inviteBody: 'Keep my exact email wording.' };
  workspace.document.study.sections[0].questions[0].text = 'My edited question';
  const before = structuredClone(workspace);
  const reused = await f.create({ onlyIfMissing: true, revision: 'older-revision' });
  assert.equal(reused.token, original.token);
  assert.equal(reused.study.sections[0].questions[0].text, original.study.sections[0].questions[0].text);
  assert.deepEqual(f.data.get('owners/owner/workspace.json'), before);
});
