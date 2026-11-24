import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { memoryIO } from './testing/memory-io.js';
import { studyFromTemplate } from '../epq-survey-studio/src/survey-templates.js';
import { mapSubmission, verifySignature, interviewId } from './tally-import.js';
import { createConnection, listConnections, deleteConnection, receive } from './tally-service.js';
import { validateInterview, validSessionId } from './cloud-schema.js';

const study = () => {
  const s = studyFromTemplate('demographics', 'Demo');
  return s;
};
const sign = (body, secret) => createHmac('sha256', secret).update(body).digest('base64');
const payload = (fields, extra = {}) => JSON.stringify({ eventId: 'e1', eventType: 'FORM_RESPONSE', createdAt: '2026-11-24T10:00:00.000Z', data: { responseId: 'r1', formId: 'f1', formName: 'My form', createdAt: '2026-11-24T10:00:00.000Z', fields, ...extra } });

test('fields map to questions by code or wording and convert by type', () => {
  const s = study();
  const { answers, warnings } = mapSubmission(s, [
    { key: 'a', label: 'DEM_AGE', type: 'INPUT_NUMBER', value: 34 },
    { key: 'b', label: 'Which best describes your gender? *', type: 'MULTIPLE_CHOICE', value: ['o2'], options: [{ id: 'o1', text: 'Woman' }, { id: 'o2', text: 'non-binary' }] },
    { key: 'c', label: 'Which of these describe your work? Select all that apply. (Student)', type: 'CHECKBOXES', value: true },
    { key: 'd', label: 'Which of these describe your work? Select all that apply. (Retired)', type: 'CHECKBOXES', value: true },
    { key: 'e', label: 'Which of these describe your work? Select all that apply. (Employed)', type: 'CHECKBOXES', value: false },
    { key: 'f', label: 'What is your highest level of education?', type: 'DROPDOWN', value: ['x'], options: [{ id: 'x', text: 'Degree or higher' }] },
    { key: 'g', label: 'Favourite colour', type: 'INPUT_TEXT', value: 'blue' }]);
  assert.deepEqual(answers, { DEM_AGE: 34, DEM_GENDER: '3', DEM_JOB: ['3', '5'], DEM_EDU: '4' });
  assert.deepEqual(warnings, ['No question matches “Favourite colour”.']);
});
test('bad values become warnings, not failures', () => {
  const { answers, warnings } = mapSubmission(study(), [{ label: 'DEM_AGE', type: 'INPUT_NUMBER', value: 'abc' }, { label: 'DEM_AGE', value: 98 }, { label: 'DEM_GENDER', type: 'MULTIPLE_CHOICE', value: ['a', 'b'], options: [{ id: 'a', text: 'Woman' }, { id: 'b', text: 'Man' }] }, { label: 'DEM_EDU', value: 'Alien' }, { label: 'DEM_EDU', value: '' }, 'junk', null]);
  assert.equal(answers.DEM_GENDER, '1'); assert.equal(answers.DEM_AGE, undefined);
  assert.equal(warnings.length, 4); assert.match(warnings.join(' '), /Enter a number/); assert.match(warnings.join(' '), /first was kept/); assert.match(warnings.join(' '), /“Alien”/);
  assert.deepEqual(mapSubmission(study(), 'nope'), { answers: {}, warnings: [] });
});
test('signatures and ids', () => {
  assert.ok(verifySignature('{"a":1}', sign('{"a":1}', 's'), 's')); assert.ok(!verifySignature('{"a":2}', sign('{"a":1}', 's'), 's'));
  assert.ok(!verifySignature('x', '', 's')); assert.ok(!verifySignature('x', sign('x', 's'), '')); assert.ok(!verifySignature('x', 'short', 's'));
  assert.ok(validSessionId(interviewId('f', 'r'))); assert.equal(interviewId('f', 'r'), interviewId('f', 'r')); assert.notEqual(interviewId('f', 'r'), interviewId('f', 's'));
});
test('a signed submission is saved as a valid interview, once, and counted', async () => {
  const io = memoryIO(), owner = 'u1';
  const { token, secret, connection } = await createConnection(io, { owner, name: 'Intake form', study: study() });
  assert.equal(JSON.stringify(await listConnections(io, owner)).includes(secret), false);
  const body = payload([{ label: 'DEM_AGE', type: 'INPUT_NUMBER', value: 40 }, { label: 'Other', value: 'x' }]);
  const first = await receive(io, { token, rawBody: body, signature: sign(body, secret) });
  const again = await receive(io, { token, rawBody: body, signature: sign(body, secret) });
  assert.equal(first.id, again.id); assert.equal(first.warnings, 1);
  const saved = (await io.read(`owners/${owner}/interviews/${first.id}.json`)).document;
  assert.doesNotThrow(() => validateInterview(saved));
  assert.equal(saved.answers.DEM_AGE, 40); assert.equal(saved.answers.DEM_GENDER, 99); assert.equal(saved.source, 'tally'); assert.match(saved.participantCode, /^T-[0-9A-F]{6}$/);
  const [listed] = await listConnections(io, owner);
  assert.equal(listed.formId, 'f1'); assert.equal(listed.formName, 'My form'); assert.equal(listed.lastWarnings, 1); assert.equal(listed.id, connection.id);
});
test('bad signature, wrong token, other forms and other events are refused', async () => {
  const io = memoryIO(), owner = 'u1', { token, secret } = await createConnection(io, { owner, name: 'F', study: study() });
  const body = payload([]);
  await assert.rejects(receive(io, { token, rawBody: body, signature: sign(body, 'wrong') }), { status: 401 });
  await assert.rejects(receive(io, { token, rawBody: body, signature: undefined }), { status: 401 });
  await assert.rejects(receive(io, { token: 'A'.repeat(32), rawBody: body, signature: sign(body, secret) }), { status: 404 });
  await assert.rejects(receive(io, { token: 'bad token!', rawBody: body, signature: '' }), { status: 404 });
  await receive(io, { token, rawBody: body, signature: sign(body, secret) });
  const other = payload([], { formId: 'other', responseId: 'r9' });
  await assert.rejects(receive(io, { token, rawBody: other, signature: sign(other, secret) }), { status: 403 });
  const event = JSON.stringify({ eventType: 'FORM_UPDATED', data: {} });
  await assert.rejects(receive(io, { token, rawBody: event, signature: sign(event, secret) }), { status: 202 });
  const junk = 'not json';
  await assert.rejects(receive(io, { token, rawBody: junk, signature: sign(junk, secret) }), { status: 400 });
});
test('deleting a connection stops its webhook; names and validity are checked', async () => {
  const io = memoryIO(), owner = 'u1', { token, secret, connection } = await createConnection(io, { owner, name: 'F', study: study() });
  await assert.rejects(createConnection(io, { owner, name: ' ', study: study() }), /name/);
  await assert.rejects(createConnection(io, { owner, name: 'x', study: { title: 'bad' } }), /not valid/);
  await deleteConnection(io, owner, connection.id);
  const body = payload([]);
  await assert.rejects(receive(io, { token, rawBody: body, signature: sign(body, secret) }), { status: 404 });
  await assert.rejects(deleteConnection(io, owner, connection.id), { status: 404 });
  assert.deepEqual(await listConnections(io, owner), []);
});

const opts = (...texts) => texts.map((text, i) => ({ id: `id-${text}-${i}`, text }));
const idsOf = (options, ...texts) => texts.map(t => options.find(o => o.text === t).id);
function realistic(answers = true) {
  const yn = opts('Yes', 'No'), gender = opts('Male', 'Female', 'Other'), factors = opts('Worry about parents finding out', 'Fear of being judged', 'Other');
  return [
    { key: 'question_consent', label: 'By clicking "Yes", I consent. ', type: 'MULTIPLE_CHOICE', value: answers ? idsOf(yn, 'Yes') : null, options: yn },
    { key: 'question_gender', label: 'What gender do you identify as?', type: 'MULTIPLE_CHOICE', value: answers ? idsOf(gender, 'Male') : null, options: gender },
    { key: 'question_age', label: 'Could you confirm your age?', type: 'INPUT_NUMBER', value: answers ? 17 : null },
    { key: 'question_barriers', label: 'What factors make it difficult?', type: 'MULTI_SELECT', value: answers ? idsOf(factors, 'Fear of being judged', 'Other') : null, options: factors },
    { key: 'question_cb', label: 'Pick one', type: 'CHECKBOXES', value: answers ? idsOf(yn, 'No') : null, options: yn },
    { key: 'question_cb_x', label: 'Pick one (No)', type: 'CHECKBOXES', value: answers },
    { key: 'question_scale', label: 'How confident?', type: 'LINEAR_SCALE', value: answers ? 7 : null },
    { key: 'question_open', label: 'Anything else?', type: 'TEXTAREA', value: answers ? 'Speak to GP' : null },
    { key: 'question_unnamed', label: null, type: 'MULTIPLE_CHOICE', value: null, options: yn },
    { key: 'question_hidden', label: 'utm', type: 'HIDDEN_FIELDS', value: 'x' }
  ];
}
test('a connection can build its questionnaire from the first Tally submission and import the answers', async () => {
  const io = memoryIO(), owner = 'u1', { token, secret } = await createConnection(io, { owner, name: 'Live form', build: true });
  assert.deepEqual((await listConnections(io, owner))[0].questions, 0);
  const body = payload(realistic(), { formName: 'Research into mental health' });
  const result = await receive(io, { token, rawBody: body, signature: sign(body, secret) });
  assert.equal(result.warnings, 0);
  const record = (await io.read(`owners/${owner}/interviews/${result.id}.json`)).document;
  assert.doesNotThrow(() => validateInterview(record));
  const q = Object.fromEntries(record.study.sections[0].questions.map(x => [x.sourceRef, x]));
  assert.equal(record.study.title, 'Research into mental health'); assert.equal(Object.keys(q).length, 8, 'boolean checkbox duplicates and hidden fields are skipped');
  assert.equal(q.question_age.type, 'number'); assert.equal(q.question_scale.type, 'number'); assert.equal(q.question_barriers.type, 'multi'); assert.equal(q.question_unnamed.text, 'Question 8');
  assert.equal(record.answers[q.question_consent.code], '1'); assert.equal(record.answers[q.question_gender.code], '1');
  assert.equal(record.answers[q.question_age.code], 17); assert.equal(record.answers[q.question_scale.code], 7); assert.equal(record.answers[q.question_open.code], 'Speak to GP');
  assert.deepEqual(record.answers[q.question_barriers.code], ['2', '3']); assert.deepEqual(record.answers[q.question_cb.code], ['2']);
  assert.equal(record.answers[q.question_unnamed.code], 99, 'unanswered stays 99');
  assert.equal(Object.values(record.answers).filter(v => v === 99).length, 1);
  const [listed] = await listConnections(io, owner); assert.equal(listed.questions, 8); assert.equal(listed.autoBuild, true);
});
test('later submissions reuse the codes, add new options and replace a resent response', async () => {
  const io = memoryIO(), owner = 'u1', { token, secret } = await createConnection(io, { owner, name: 'F', build: true });
  const first = payload(realistic(false), { responseId: 'r1' });
  const a = await receive(io, { token, rawBody: first, signature: sign(first, secret) });
  const empty = (await io.read(`owners/${owner}/interviews/${a.id}.json`)).document;
  assert.ok(Object.values(empty.answers).every(v => v === 99));
  const fields = realistic(); fields[1].options = [...fields[1].options, { id: 'new', text: 'Non-binary' }]; fields[1].value = ['new'];
  const resend = payload(fields, { responseId: 'r1' });
  const b = await receive(io, { token, rawBody: resend, signature: sign(resend, secret) });
  assert.equal(a.id, b.id, 'same response replaces the earlier import');
  const record = (await io.read(`owners/${owner}/interviews/${b.id}.json`)).document;
  const gender = record.study.sections[0].questions.find(x => x.sourceRef === 'question_gender');
  assert.deepEqual(gender.options.map(o => o.label), ['Male', 'Female', 'Other', 'Non-binary']); assert.equal(record.answers[gender.code], '4'); assert.equal(gender.code, 'Q02');
  const other = payload(realistic(), { responseId: 'r2' });
  await receive(io, { token, rawBody: other, signature: sign(other, secret) });
});
test('resetting a connection lets it build from a different form', async () => {
  const io = memoryIO(), owner = 'u1', { token, secret, connection } = await createConnection(io, { owner, name: 'F', study: study() });
  const { resetConnection } = await import('./tally-service.js');
  await resetConnection(io, owner, connection.id);
  const body = payload(realistic(), { formId: 'newform' });
  await receive(io, { token, rawBody: body, signature: sign(body, secret) });
  const [listed] = await listConnections(io, owner); assert.equal(listed.formId, 'newform'); assert.equal(listed.questions, 8);
  await assert.rejects(resetConnection(io, owner, 'nope'), { status: 404 });
});
