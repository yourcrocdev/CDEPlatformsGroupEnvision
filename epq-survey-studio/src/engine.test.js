import test from 'node:test';
import assert from 'node:assert/strict';
import { initialStudy, flattenQuestions } from './questionnaire.js';
import { shouldShow, visibleQuestions, validateStudy, responseRecord } from './engine.js';
test('flattened questions retain editable references', () => {
  const study = structuredClone(initialStudy);
  flattenQuestions(study)[1].text = 'Saved';
  assert.equal(study.sections[1].questions[0].text, 'Saved');
});
test('consent routing hides follow-up questions', () => {
  assert.equal(visibleQuestions(initialStudy, {}).length, 1);
  assert.equal(visibleQuestions(initialStudy, { CONSENT01: 2 }).length, 1);
  assert.equal(visibleQuestions(initialStudy, { CONSENT01: 1 }).length, 3);
});
test('unanswered and reserved codes cannot satisfy inequality routing', () => {
  const question = { routing: { source: 'A', operator: 'not-equals', value: 1 } };
  for (const answer of [undefined, 96, 97, 98, 99]) assert.equal(shouldShow(question, { A: answer }), false);
  assert.equal(shouldShow(question, { A: 2 }), true);
});
test('hidden stale answers cannot activate later questions', () => {
  const study = { sections: [{ questions: [{ code: 'A' }, { code: 'B', routing: { source: 'A', operator: 'equals', value: 1 } }, { code: 'C', routing: { source: 'B', operator: 'equals', value: 1 } }] }] };
  assert.deepEqual(visibleQuestions(study, { A: 2, B: 1 }).map(q => q.code), ['A']);
});
test('validation rejects duplicates and forward references', () => {
  const study = structuredClone(initialStudy);
  study.sections[0].questions[0].routing = { source: 'ATT01' };
  study.sections[1].questions[1].code = 'ATT01';
  assert.equal(validateStudy(study).length, 2);
});
test('records distinguish missing, refusal and inapplicable', () => {
  assert.equal(responseRecord(initialStudy, { CONSENT01: 2 }).ATT01, 96);
  assert.equal(responseRecord(initialStudy, { CONSENT01: 1 }).ATT01, 99);
  assert.equal(responseRecord(initialStudy, { CONSENT01: 1, ATT01: 97 }).ATT01, 97);
});
