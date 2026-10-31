import test from 'node:test';
import assert from 'node:assert/strict';
import {createEPQStudy} from '../epq-survey-studio/src/epq-study.js';
import {reviseSectionScripts,scriptRevision} from '../epq-survey-studio/src/section-scripts.js';
test('scripts cover every supplied section and keep questions and study-specific consent details',()=>{
  const original=createEPQStudy();original.sections[0].interviewerScript='My agreed introduction. Contact: research@example.test. Withdrawal: 20 November.';
  const snapshot=structuredClone(original);const next=reviseSectionScripts(original);
  assert.deepEqual(original,snapshot);assert.deepEqual(next.sections.map(s=>s.questions),original.sections.map(s=>s.questions));
  assert.ok(next.sections.every(s=>s.interviewerScript.trim().length>30));assert.match(next.sections[0].interviewerScript,/20 November/);assert.match(next.sections[0].interviewerScript,/separate choice/);
  assert.equal(next.scriptRevision,scriptRevision);assert.match(next.wording.handoverIntro,/private link/);assert.match(next.wording.handoverIntro,/read your private answers afterwards/);
});
test('reapplying the scripts does not duplicate consent text',()=>{
  const first=reviseSectionScripts(createEPQStudy());assert.deepEqual(reviseSectionScripts(first),first);
});
