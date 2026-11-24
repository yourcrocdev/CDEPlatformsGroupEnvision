import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryIO } from './testing/memory-io.js';
import { createConnection, listConnections, syncPage } from './tally-service.js';
import { fetchSubmissionPage, fieldsFor } from './tally-api.js';
import { validateInterview } from './cloud-schema.js';

const opt = (type, title, n) => ({ uuid: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, type, blockGroupUuid: 'g', title });
const questions = [
  { id: 'Q8Ldlp', type: 'MULTIPLE_CHOICE', title: 'Do you reside in the UK?', fields: [opt('TITLE', 'Do you reside in the UK?', 1), opt('MULTIPLE_CHOICE_OPTION', 'Yes', 2), opt('MULTIPLE_CHOICE_OPTION', 'No', 3)] },
  { id: 'BAzEzK', type: 'MULTI_SELECT', title: 'What makes it difficult?', fields: [opt('MULTI_SELECT_OPTION', 'Fear of being judged', 4), opt('MULTI_SELECT_OPTION', 'Cost', 5), opt('MULTI_SELECT_OPTION', 'Waiting lists', 6)] },
  { id: 'M8kG4A', type: 'LINEAR_SCALE', title: 'How confident?', fields: [] },
  { id: 'L5Aorp', type: 'TEXTAREA', title: 'Describe', fields: [] },
  { id: 'NoOpts', type: 'MULTIPLE_CHOICE', title: 'Options not listed', fields: [] },
  { id: 'Mx', type: 'MATRIX', title: 'Comfort', fields: [opt('MATRIX_ROW', 'GP', 7), opt('MATRIX_COLUMN', 'Comfortable', 8)] },
  { id: 'Gone', type: 'TEXTAREA', title: 'Deleted', isDeleted: true, fields: [] },
  { id: 'Blank', type: 'MULTIPLE_CHOICE', title: null, fields: [] }
];
const submission = (id, responses) => ({ id, isCompleted: true, submittedAt: '2026-11-24T17:39:08.000Z', responses });
const first = submission('4aMGM8B', [{ questionId: 'Q8Ldlp', answer: ['Yes'] }, { questionId: 'BAzEzK', answer: ['Fear of being judged', 'Waiting lists'] }, { questionId: 'M8kG4A', answer: 7 }, { questionId: 'L5Aorp', answer: 'Speak to GP' }, { questionId: 'NoOpts', answer: ['Maybe'] }, { questionId: 'Mx', answer: { '00000000-0000-4000-8000-000000000007': ['Comfortable'] } }]);
const reply = (body, status = 200) => async () => ({ ok: status < 300, status, json: async () => body });
const page = (submissions, extra = {}) => ({ page: 1, limit: 50, hasMore: false, questions, submissions, ...extra });

test('submissions become webhook-style fields keyed like the webhook', () => {
  const f = Object.fromEntries(fieldsFor(questions, first).map(x => [x.key, x]));
  assert.equal(Object.keys(f).length, 7, 'deleted questions are left out');
  assert.deepEqual(f.question_Q8Ldlp.options.map(o => o.text), ['Yes', 'No']); assert.deepEqual(f.question_Q8Ldlp.value, ['Yes']);
  assert.deepEqual(f.question_NoOpts.options.map(o => o.text), ['Maybe']);
  assert.equal(f.question_M8kG4A.value, 7); assert.equal(f.question_Mx.value, 'GP: Comfortable'); assert.equal(f.question_Blank.label, null);
  assert.equal(fieldsFor(questions, submission('x', []))[0].value, null);
});
test('fetching checks the key, form id and Tally errors', async () => {
  await assert.rejects(fetchSubmissionPage({ formId: 'o9e2G1', apiKey: '' }), { status: 503 });
  await assert.rejects(fetchSubmissionPage({ formId: '../x', apiKey: 'k' }), /form ID/);
  for (const [status, text] of [[401, /rejected the API key/], [404, /could not find/], [429, /limiting/], [500, /could not return/]]) await assert.rejects(fetchSubmissionPage({ formId: 'o9e2G1', apiKey: 'k', fetchImpl: reply({}, status) }), text);
  await assert.rejects(fetchSubmissionPage({ formId: 'o9e2G1', apiKey: 'k', fetchImpl: async () => { throw new Error('net'); } }), { status: 502 });
  await assert.rejects(fetchSubmissionPage({ formId: 'o9e2G1', apiKey: 'k', fetchImpl: reply({ nope: 1 }) }), /unexpected/);
  let seen; await fetchSubmissionPage({ formId: 'o9e2G1', apiKey: 'secret', page: 2, fetchImpl: async (url, init) => { seen = { url, auth: init.headers.Authorization }; return { ok: true, status: 200, json: async () => page([]) }; } });
  assert.match(seen.url, /^https:\/\/api\.tally\.so\/forms\/o9e2G1\/submissions\?filter=completed&page=2&limit=50$/); assert.equal(seen.auth, 'Bearer secret');
});
test('syncing imports every completed submission, builds the questionnaire, and replaces the earlier all-99 import', async () => {
  const io = memoryIO(), owner = 'u1', { connection, token } = await createConnection(io, { owner, name: 'Live', build: true });
  const second = submission('Zed2', [{ questionId: 'Q8Ldlp', answer: ['No'] }]), partial = { ...submission('Part', []), isCompleted: false };
  const result = await syncPage(io, { owner, connectionId: connection.id, formId: 'o9e2G1', apiKey: 'k', fetchImpl: reply(page([first, second, partial])) });
  assert.deepEqual({ n: result.new, u: result.updated, s: result.skipped, more: result.hasMore, q: result.questions }, { n: 2, u: 0, s: 0, more: false, q: 7 });
  const listed = await io.docs; const keys = [...listed.keys()].filter(k => k.includes('/interviews/'));
  assert.equal(keys.length, 2);
  const records = keys.map(k => listed.get(k).doc);
  for (const r of records) assert.doesNotThrow(() => validateInterview(r));
  const r1 = records.find(r => r.tally.responseId === '4aMGM8B'), q = Object.fromEntries(r1.study.sections[0].questions.map(x => [x.sourceRef, x]));
  assert.equal(r1.answers[q.question_Q8Ldlp.code], '1'); assert.deepEqual(r1.answers[q.question_BAzEzK.code], ['1', '3']); assert.equal(r1.answers[q.question_M8kG4A.code], 7);
  assert.equal(r1.answers[q.question_L5Aorp.code], 'Speak to GP'); assert.equal(r1.answers[q.question_Mx.code], 'GP: Comfortable'); assert.equal(r1.answers[q.question_NoOpts.code], '1');
  assert.equal(r1.tally.warnings.length, 0);
  const again = await syncPage(io, { owner, connectionId: connection.id, formId: 'o9e2G1', apiKey: 'k', fetchImpl: reply(page([first, second])) });
  assert.deepEqual({ n: again.new, u: again.updated, same: again.unchanged }, { n: 0, u: 0, same: 2 });
  const [c] = await listConnections(io, owner); assert.equal(c.formId, 'o9e2G1'); assert.equal(c.received, 2);
  assert.ok(token);
});
test('an earlier webhook import of the same submission is replaced; pages continue; other forms are refused', async () => {
  const io = memoryIO(), owner = 'u1', { connection } = await createConnection(io, { owner, name: 'Live', build: true });
  const p1 = await syncPage(io, { owner, connectionId: connection.id, formId: 'o9e2G1', apiKey: 'k', fetchImpl: reply(page([submission('A', [])], { hasMore: true })) });
  assert.equal(p1.hasMore, true); assert.equal(p1.nextPage, 2);
  const changed = await syncPage(io, { owner, connectionId: connection.id, formId: 'o9e2G1', apiKey: 'k', page: 2, fetchImpl: reply(page([submission('A', [{ questionId: 'L5Aorp', answer: 'now answered' }])])) });
  assert.deepEqual({ n: changed.new, u: changed.updated }, { n: 0, u: 1 });
  await assert.rejects(syncPage(io, { owner, connectionId: connection.id, formId: 'other1', apiKey: 'k', fetchImpl: reply(page([])) }), { status: 403 });
  await assert.rejects(syncPage(io, { owner, connectionId: 'nope', formId: 'o9e2G1', apiKey: 'k', fetchImpl: reply(page([])) }), { status: 404 });
  await assert.rejects(syncPage(io, { owner, connectionId: connection.id, formId: 'o9e2G1', apiKey: '', fetchImpl: reply(page([])) }), { status: 503 });
});
