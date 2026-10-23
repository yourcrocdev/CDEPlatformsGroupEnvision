import test from 'node:test';
import assert from 'node:assert/strict';
import { initialStudy } from './questionnaire.js';
import { importStudy, studyProblems, wording, responseOptions, codebookCSV, loadDraft } from './study-tools.js';
test('JSON definitions round trip custom screen wording and refusal labels', () => {
  const study=structuredClone(initialStudy);study.wording={handoverTitle:'Your turn'};study.sections[1].questions[0].options.at(-1).label='No answer';
  const copy=importStudy(JSON.stringify(study));
  assert.equal(wording(copy).handoverTitle,'Your turn');
  assert.equal(responseOptions(copy,copy.sections[1].questions[0]).at(-1).label,'No answer');
  assert.equal(studyProblems(copy).length,0);
});
test('imports reject malformed question settings without replacing a draft', () => {
  assert.throws(()=>importStudy('{}'));
  const study=structuredClone(initialStudy);study.sections[0].questions[0].options=null;
  assert.throws(()=>importStudy(JSON.stringify(study)));
});
test('checks catch mixed modes, broken termination code and empty answer labels', () => {
  const study=structuredClone(initialStudy);study.sections[1].questions[1].privateMode=false;study.sections[0].questions[0].endsInterviewUnless='88';study.sections[0].questions[0].options[0].label='';
  const errors=studyProblems(study);
  assert.ok(errors.some(e=>e.includes('move interview')));
  assert.ok(errors.some(e=>e.includes('continue code')));
  assert.ok(errors.some(e=>e.includes('labels')));
});
test('CSV quotes text, includes labels and neutralises spreadsheet formulas', () => {
  const study=structuredClone(initialStudy);study.title='=1+1';study.sections[0].questions[0].text='A, "quoted" question';
  const csv=codebookCSV(study);
  assert.ok(csv.includes('"\'=1+1"'));
  assert.ok(csv.includes('"A, ""quoted"" question"'));
  assert.ok(csv.includes('Prefer not to say'));
});
test('draft loading restores incomplete work and reports damaged storage', () => {
  const draft={study:structuredClone(initialStudy)};draft.study.title='';
  assert.equal(loadDraft({getItem:()=>JSON.stringify(draft)}).study.title,'');
  assert.ok(loadDraft({getItem:()=>'{broken'}).warning);
});
