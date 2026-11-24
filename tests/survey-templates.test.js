import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, studyFromTemplate, bumpVersion, newVersionOf, parseCSV, studyFromCSV } from '../epq-survey-studio/src/survey-templates.js';
import { studyProblems, importStudy } from '../epq-survey-studio/src/study-tools.js';
import { validateDraft } from '../lib/cloud-schema.js';
test('every template builds a study that passes all checks and the server schema', () => {
  for (const template of TEMPLATES) {
    const study = studyFromTemplate(template.id);
    assert.deepEqual(studyProblems(study), [], template.id);
    assert.doesNotThrow(() => validateDraft(study), template.id);
    assert.doesNotThrow(() => importStudy(JSON.stringify(study)), template.id);
  }
  assert.throws(() => studyFromTemplate('nope'), /Choose a template/);
  assert.notEqual(studyFromTemplate('blank').id, studyFromTemplate('blank').id);
  assert.equal(studyFromTemplate('blank', '  My study ').title, 'My study');
});
test('new versions are separate copies that remember their origin', () => {
  assert.equal(bumpVersion('0.1.0'), '0.2.0'); assert.equal(bumpVersion('1.4.2', 'major'), '2.0.0'); assert.equal(bumpVersion('1.4.2', 'patch'), '1.4.3'); assert.equal(bumpVersion('weird'), '0.2.0');
  const original = studyFromTemplate('satisfaction'), copy = newVersionOf(original);
  assert.notEqual(copy.id, original.id); assert.equal(copy.version, '0.2.0'); assert.deepEqual(copy.basedOn, { id: original.id, version: '0.1.0', title: original.title });
  copy.sections[0].questions[0].text = 'changed'; assert.notEqual(original.sections[0].questions[0].text, 'changed');
  assert.doesNotThrow(() => validateDraft(copy));
});
test('CSV parsing handles quotes, commas, CRLF and blank lines', () => {
  assert.deepEqual(parseCSV('a,"b,1","c ""q"""\r\n\r\nx,y,z\n'), [['a', 'b,1', 'c "q"'], ['x', 'y', 'z']]);
  assert.throws(() => parseCSV('a,"b'), /never closed/);
});
test('instrument import builds sections, option codes, types and unique variable codes', () => {
  const csv = '﻿Section,Code,Question,Type,Options,Required\r\nA,q 1,"Do you agree, truly?",single,"1=Yes; 2=No",yes\r\nA,q 1,Pick all,multi,Red;Green;Blue,\r\nB,,Your age,number,,true\r\nB,DOB,Date of birth,date,,\r\nB,NOTE,Anything else?,,,\r\n';
  const study = studyFromCSV(csv, 'Imported');
  assert.deepEqual(study.sections.map(s => s.title), ['A', 'B']);
  const [q1, q2] = study.sections[0].questions;
  assert.equal(q1.code, 'Q_1'); assert.equal(q2.code, 'Q_1_2'); assert.equal(q1.required, true);
  assert.deepEqual(q1.options, [{ code: 1, label: 'Yes' }, { code: 2, label: 'No' }]);
  assert.deepEqual(q2.options.map(o => o.code), [1, 2, 3]);
  const b = study.sections[1].questions; assert.deepEqual(b.map(q => q.type), ['number', 'date', 'text']); assert.match(b[0].code, /^Q\d+/);
  assert.deepEqual(studyProblems(study), []); assert.doesNotThrow(() => validateDraft(study));
});
test('instrument import reports clear row-level problems', () => {
  assert.throws(() => studyFromCSV('Question\n'), /at least one question/);
  assert.throws(() => studyFromCSV('Code,Type\nA,text\n'), /"question" column/);
  assert.throws(() => studyFromCSV('Question,Type\nHi,wobble\n'), /Row 2: the type "wobble"/);
  assert.throws(() => studyFromCSV('Question,Type,Options\nHi,single,\n'), /needs answer options/);
  assert.throws(() => studyFromCSV('Question,Type,Options\nHi,single,"1=A;1=B"\n'), /used twice/);
  assert.throws(() => studyFromCSV('Question\n\n,\n'), /at least one question|empty/);
});
