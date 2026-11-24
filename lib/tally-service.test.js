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
