import test from 'node:test';
import assert from 'node:assert/strict';
import {createEPQStudy} from '../epq-survey-studio/src/epq-study.js';
import {studyProblems,importStudy} from '../epq-survey-studio/src/study-tools.js';
import {validateDraft} from '../lib/cloud-schema.js';
import {visibleQuestions,responseRecord} from '../epq-survey-studio/src/engine.js';
import {parseResponseCodes} from '../epq-survey-studio/src/response-codes.js';
const study=createEPQStudy(),questions=study.sections.flatMap(s=>s.questions),by=ref=>questions.find(q=>q.sourceRef===ref);
test('supplied EPQ becomes an additional valid study with all original references and random codes',()=>{
  validateDraft(study);assert.deepEqual(studyProblems(study),[]);assert.equal(questions.length,65);
  for(let i=1;i<=33;i++)assert.ok(by('Q'+i));for(let i=1;i<=18;i++)assert.equal(by('P'+i).privateMode,true);
  const other=createEPQStudy();assert.notEqual(other.id,study.id);assert.notEqual(other.sections[0].questions[0].code,questions[0].code);assert.equal(new Set(questions.map(q=>q.code)).size,65);assert.equal(importStudy(JSON.stringify(study)).sections.length,11);
});
test('campaign recall branches skip to general attitudes and design questions',()=>{
  const answers={[by('Q4').code]:2};const visible=new Set(visibleQuestions(study,answers).map(q=>q.sourceRef));for(const ref of ['Q5','Q7','Q11','Q24','Q26','Q27'])assert.equal(visible.has(ref),false);for(const ref of ['Q12','Q20','Q28','Q33'])assert.equal(visible.has(ref),true);
});
test('Q27 only appears after a reported action; none and uncertainty stay exclusive',()=>{
  const answers={[by('Q4').code]:1,[by('Q26').code]:['1']};assert.ok(visibleQuestions(study,answers).includes(by('Q27')));answers[by('Q26').code]=['0'];assert.equal(visibleQuestions(study,answers).includes(by('Q27')),false);
  assert.throws(()=>parseResponseCodes(by('Q21'),'1,2,3,4'),/up to 3/);assert.throws(()=>parseResponseCodes(by('Q21'),'0,1'),/own/);assert.throws(()=>parseResponseCodes(by('Q26'),'1,98'),/own/);
});
test('private routing follows experiences and campaign branches without confusing refusal with missing',()=>{
  const answers={[by('P7').code]:2,[by('P12').code]:97};const record=responseRecord(study,answers);
  for(const ref of ['P8','P9','P10','P11','P13','P14','P15','P16'])assert.equal(record[by(ref).code],96);assert.equal(record[by('P12').code],97);assert.equal(record[by('P17').code],99);
});
