import test from 'node:test';
import assert from 'node:assert/strict';
import { variables, statsCSV, spssSyntax, rScript, dictionaryCSV } from '../epq-survey-studio/src/stats-export.js';
import { parseCSV } from '../epq-survey-studio/src/survey-templates.js';
const q = (code, type, extra = {}) => ({ code, type, text: code + ' question', instruction: '', sensitive: false, privateMode: false, required: false, allowRefusal: true, options: [], routing: null, ...extra });
const study = { id: 's1', version: '1.0.0', title: 'T "x"', description: '', sections: [{ id: 'a', title: 'A', questions: [
  q('SEX', 'single', { options: [{ code: 1, label: 'Woman' }, { code: 2, label: "Man's" }, { code: 97, label: 'Prefer not to say' }] }),
  q('WORK', 'multi', { options: [{ code: 1, label: 'Employed' }, { code: 2, label: 'Student' }, { code: 97, label: 'Prefer not to say' }] }),
  q('AGE', 'number'), q('DOB', 'date'), q('NOTE', 'text'),
  q('FOLLOW', 'single', { options: [{ code: 1, label: 'Yes' }], routing: { source: 'SEX', operator: 'equals', value: '1' } })] }] };
const rec = (id, answers, extra = {}) => ({ id, participantCode: 'P-' + id, status: 'completed', completedAt: '2026-11-24T10:00:00Z', study: { id: 's1', version: '1.0.0' }, answers, ...extra });
test('variables expand multiple choice into 0/1 columns and keep other types as single columns', () => {
  assert.deepEqual(variables(study).map(v => [v.name, v.kind]), [['SEX', 'choice'], ['WORK_1', 'dummy'], ['WORK_2', 'dummy'], ['AGE', 'number'], ['DOB', 'date'], ['NOTE', 'text'], ['FOLLOW', 'choice']]);
});
test('rows use numeric codes, dummies, routing codes and missing conventions', () => {
  const out = statsCSV(study, [
    rec('a', { SEX: '1', WORK: ['2'], AGE: 41, DOB: '1985-02-03', NOTE: '=HYPERLINK("x")', FOLLOW: '1' }),
    rec('b', { SEX: '97', WORK: ['97'], AGE: 97, DOB: 97, NOTE: 97 }),
    rec('c', { SEX: '2' }),
    rec('t', { SEX: '1' }, { isTest: true }), rec('d', {}, { status: 'declined', answers: undefined }), rec('o', { SEX: '1' }, { study: { id: 's1', version: '0.9.0' } })]);
  assert.equal(out.rows, 3); assert.deepEqual(out.excluded, { otherVersion: 1, test: 1, noAnswers: 1 });
  const table = parseCSV(out.csv), head = table[0], row = name => Object.fromEntries(head.map((h, i) => [h, null]).map(([h], i) => [h, table[name][i]]));
  assert.deepEqual(head.slice(5), ['SEX', 'WORK_1', 'WORK_2', 'AGE', 'DOB', 'NOTE', 'FOLLOW']);
  assert.deepEqual(Object.values(row(1)).slice(5), ['1', '0', '1', '41', '1985-02-03', "'=HYPERLINK(\"x\")", '1']);
  assert.deepEqual(Object.values(row(2)).slice(5), ['97', '97', '97', '97', '[prefer not to say]', '[prefer not to say]', '96']);
  assert.deepEqual(Object.values(row(3)).slice(5), ['2', '99', '99', '99', '[missing]', '[missing]', '96'], 'unanswered visible questions are 99, skipped ones 96');
});
test('SPSS syntax declares formats, labels, value labels and missing values', () => {
  const syntax = spssSyntax(study, "data's.csv");
  assert.match(syntax, /GET DATA \/TYPE=TXT \/FILE='data''s.csv'/); assert.match(syntax, /FIRSTCASE=2/);
  assert.match(syntax, /SEX F8\.2/); assert.match(syntax, /NOTE A2000/); assert.match(syntax, /DOB A24/);
  assert.match(syntax, /SEX 'SEX question'/); assert.match(syntax, /SEX 1 'Woman' 2 'Man''s' 96 'Not applicable' 97 'Prefer not to say' 98 'Don''t know' 99 'Missing' \/\n/);
  assert.match(syntax, /WORK_1 0 'Not selected' 1 'Selected' \/\n/); assert.doesNotMatch(syntax, / \/\n\.\n/);
  assert.match(syntax, /MISSING VALUES SEX \(96 THRU 99\) WORK_1 \(96 THRU 99\)/); assert.match(syntax, /COMPUTE DOB_DATE = NUMBER\(DOB, SDATE10\)/);
});
test('R script recodes missing values and labels factors', () => {
  const script = rScript(study, 'd.csv');
  assert.match(script, /read\.csv\("d\.csv"/); assert.match(script, /data\$SEX\[data\$SEX %in% missing_codes\] <- NA/);
  assert.match(script, /data\$SEX <- factor\(data\$SEX, levels = c\(1, 2\), labels = c\("Woman", "Man's"\)\)/);
  assert.match(script, /data\$DOB <- suppressWarnings\(as\.Date/); assert.match(script, /WORK_1 = "WORK question \[Employed\]"/);
});
test('dictionary lists every value label including reserved missing codes', () => {
  const rows = parseCSV(dictionaryCSV(study));
  assert.ok(rows.some(r => r[0] === 'SEX' && r[4] === '97' && /Prefer/.test(r[5]))); assert.ok(rows.some(r => r[0] === 'AGE' && r[4] === '99'));
  assert.ok(rows.some(r => r[0] === 'NOTE' && r[4] === '' && r[2] === 'text'));
});
