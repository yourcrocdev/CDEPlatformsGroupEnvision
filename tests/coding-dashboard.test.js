import test from 'node:test';
import assert from 'node:assert/strict';
import { highlightHtml, responseCandidates, documentCandidates, questionnaireCandidates, codingDashboard } from '../epq-survey-studio/src/coding-dashboard.js';
import { newProject, addCode, addCoder, addSources, addSegment } from '../lib/coding-core.js';
const evil = '<img src=x onerror=alert(1)>';
test('highlighting escapes text, handles overlaps and clamps ranges', () => {
  const codes = [{ id: 'a', name: 'A "x"', colour: '#112233' }, { id: 'b', name: 'B', colour: 'red;background:url(x)' }];
  const text = 'ab<' + evil.slice(1, 5) + 'cdefgh';
  const html = highlightHtml(text, [{ start: 1, end: 6, codeId: 'a' }, { start: 4, end: 99, codeId: 'b' }, { start: -5, end: 2, codeId: 'zzz' }], codes);
  assert.doesNotMatch(html, /<img|<[a-z]+ [^>]*onerror/); assert.match(html, /&lt;/);
  assert.doesNotMatch(html, /background:url/); assert.match(html, /--mark:#666666/);
  assert.equal(html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<'), text);
  assert.equal(highlightHtml('plain', [], codes), 'plain');
});
test('candidate sources come from free-text answers, documents and questionnaires', () => {
  const record = { id: 'abcdefgh-1', participantCode: 'P-1', study: { sections: [{ questions: [{ code: 'OPEN', type: 'text' }, { code: 'CHOICE', type: 'single' }] }] }, answers: { OPEN: 'I felt judged', CHOICE: '1' } };
  const empty = { id: 'x', study: record.study, answers: { OPEN: '  ' } };
  assert.deepEqual(responseCandidates([record, empty]).map(i => [i.ref, i.label, i.text]), [['abcdefgh-1:OPEN', 'P-1 · OPEN', 'I felt judged']]);
  const doc = { id: 'd', currentVersion: 'v', filename: 'p.docx', paragraphs: Array.from({ length: 5 }, (_, i) => ({ text: String(i).repeat(15000) })) };
  const parts = documentCandidates(doc);
  assert.equal(parts.length, 3); assert.ok(parts.every(p => p.text.length <= 40000)); assert.match(parts[1].label, /part 2 of 3/);
  assert.equal(documentCandidates({ id: 'd', paragraphs: [] }).length, 0);
  const study = { id: 's', version: '1', title: 'T', sections: [{ title: 'Sec', questions: [{ code: 'Q1', text: 'Why?', instruction: 'Probe', type: 'single', options: [{ code: 1, label: 'Yes' }] }] }] };
  assert.match(questionnaireCandidates(study)[0].text, /Q1 — Why\?\nNote: Probe\nAnswers: 1=Yes/);
  assert.deepEqual(questionnaireCandidates(null), []);
});
test('every coding screen renders and escapes project content', () => {
  const tool = codingDashboard({ render() {}, status() {}, getStudy: () => null }), { state } = tool.__test;
  const p = newProject({ title: 'P ' + evil, owner: 'o' });
  const c = addCode(p, { name: 'C ' + evil, description: 'd ' + evil }); addCoder(p, 'Ana'); addCoder(p, 'Ben');
  const [s] = addSources(p, [{ ref: 'r', label: 'S ' + evil, text: 'hello ' + evil }]);
  addSegment(p, { sourceId: s.id, start: 0, end: 5, codeId: c.id, coder: 'Ana' });
  state.loaded = true; state.projects = [{ id: 'i', title: 'P ' + evil, updatedAt: new Date().toISOString(), sources: 1, codes: 1, segments: 1, coders: 2 }];
  assert.doesNotMatch(tool.markup(), /<img src=x/);
  state.project = p; state.selected = 'i'; state.sourceId = s.id; state.coder = 'Ana'; state.codeId = c.id; state.frequencies = [{ codeId: c.id, name: c.name, segments: 1, sources: 1, coders: ['Ana'] }];
  state.candidates = [{}, {}];
  state.agreement = { sources: 1, characters: 10, codes: [{ name: 'C ' + evil, kappa: 0.5, label: 'moderate', dice: 0.4, percentAgreement: 0.8 }], overall: { kappa: 0.5, label: 'moderate', dice: 0.4, percentAgreement: 0.8 } };
  for (const tab of ['sources', 'code', 'codebook', 'results', 'export']) { state.tab = tab; const html = tool.markup(); assert.doesNotMatch(html, /undefined|\[object|<img src=x/, tab); }
  state.tab = 'code'; assert.match(tool.markup(), /<mark/);
  state.tab = 'results'; assert.match(tool.markup(), /0\.500/); assert.match(tool.markup(), /moderate/);
  state.tab = 'export'; assert.match(tool.markup(), /export=matrix/);
});
