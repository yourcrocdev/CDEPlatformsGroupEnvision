import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanFreeAnswer, limitProblems, isFreeEntry } from '../epq-survey-studio/src/question-types.js';
import { parseResponseCodes } from '../epq-survey-studio/src/response-codes.js';
import { studyProblems, responseOptions } from '../epq-survey-studio/src/study-tools.js';
const num = (extra = {}) => ({ code: 'AGE', type: 'number', text: 'Age', instruction: '', options: [], required: true, allowRefusal: true, sensitive: false, privateMode: false, ...extra });
test('number answers are parsed, bounded and keep 96 to 99 reserved', () => {
  assert.equal(cleanFreeAnswer(num(), ' 42 '), 42);
  assert.equal(cleanFreeAnswer(num(), '3.5'), 3.5);
  assert.equal(cleanFreeAnswer(num(), ''), undefined);
  assert.equal(cleanFreeAnswer(num(), 97), 97);
  assert.throws(() => cleanFreeAnswer(num(), 'abc'), /Enter a number/);
  assert.throws(() => cleanFreeAnswer(num(), '1e3'), /Enter a number/);
  assert.throws(() => cleanFreeAnswer(num(), '98'), /reserved/);
  assert.throws(() => cleanFreeAnswer(num({ allowRefusal: false }), 97), /reserved/);
  const bounded = num({ min: '18', max: '99.5' });
  assert.equal(cleanFreeAnswer(bounded, '18'), 18);
  assert.throws(() => cleanFreeAnswer(bounded, '17'), /at least 18/);
  assert.throws(() => cleanFreeAnswer(bounded, '100'), /no larger/);
  assert.equal(cleanFreeAnswer(num({ min: '', max: '' }), '-5'), -5);
});
test('date answers must be real calendar dates inside the limits', () => {
  const date = num({ type: 'date', code: 'DOB', min: '1900-01-01', max: '2026-12-31' });
  assert.equal(cleanFreeAnswer(date, '2000-02-29'), '2000-02-29');
  assert.throws(() => cleanFreeAnswer(date, '2001-02-29'), /real date/);
  assert.throws(() => cleanFreeAnswer(date, '31/12/2000'), /real date/);
  assert.throws(() => cleanFreeAnswer(date, '1899-12-31'), /on or after/);
  assert.throws(() => cleanFreeAnswer(date, '2027-01-01'), /on or before/);
});
test('text answers are trimmed and capped', () => {
  const text = num({ type: 'text' });
  assert.equal(cleanFreeAnswer(text, '  hi '), 'hi');
  assert.equal(cleanFreeAnswer(text, '   '), undefined);
  assert.throws(() => cleanFreeAnswer(text, 'x'.repeat(20001)), /Invalid text/);
  assert.throws(() => cleanFreeAnswer(text, 5), /Invalid text/);
});
test('limits are validated and typed questions need no answer options', () => {
  assert.deepEqual(limitProblems(num({ min: '5', max: '1' })).length, 1);
  assert.equal(limitProblems(num({ min: 'x' })).length, 1);
  assert.equal(limitProblems({ ...num({ type: 'date' }), min: '2026-13-01' }).length, 1);
  assert.equal(limitProblems(num({ min: '1', max: '5' })).length, 0);
  assert.ok(isFreeEntry('number') && isFreeEntry('date') && !isFreeEntry('single'));
  assert.deepEqual(responseOptions({ wording: {} }, num({ allowRefusal: false })), []);
  const study = { title: 'T', version: '1', wording: {}, sections: [{ id: 's', title: 'S', questions: [num(), num({ code: 'DOB', type: 'date' })] }] };
  assert.deepEqual(studyProblems(study).filter(e => /answer option/.test(e)), []);
  study.sections[0].questions[0].min = '9'; study.sections[0].questions[0].max = '1';
  assert.ok(studyProblems(study).some(e => /smallest number is larger/.test(e)));
});
test('interviewer response codes accept only blank or 97 for typed questions', () => {
  assert.equal(parseResponseCodes(num(), ''), undefined);
  assert.equal(parseResponseCodes(num(), '97'), 97);
  assert.throws(() => parseResponseCodes(num(), '12'), /leave the code blank/);
});
