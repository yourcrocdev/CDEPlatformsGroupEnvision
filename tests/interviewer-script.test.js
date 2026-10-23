import test from 'node:test';
import assert from 'node:assert/strict';
import { initialStudy } from '../epq-survey-studio/src/questionnaire.js';
import { sectionScript } from '../epq-survey-studio/src/interviewer-script.js';
import { importStudy } from '../epq-survey-studio/src/study-tools.js';
import { validateDraft } from '../lib/cloud-schema.js';
test('section script stays with its questions and survives imports',()=>{
  const study=structuredClone(initialStudy);study.sections[0].interviewerScript='My introduction.\nRead this next.';
  const loaded=importStudy(JSON.stringify(study));validateDraft(loaded);
  assert.equal(sectionScript(loaded,loaded.sections[0].questions[0]),study.sections[0].interviewerScript);
  assert.equal(sectionScript(loaded,loaded.sections[1].questions[0]),'');
  loaded.sections.reverse();assert.equal(sectionScript(loaded,loaded.sections[1].questions[0]),study.sections[0].interviewerScript);
});
test('existing questionnaires need no script; malformed scripts are rejected',()=>{
  validateDraft(initialStudy);const study=structuredClone(initialStudy);study.sections[0].interviewerScript={text:'wrong'};
  assert.throws(()=>validateDraft(study),/script/);assert.throws(()=>importStudy(JSON.stringify(study)),/script/);
});
