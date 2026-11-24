import test from 'node:test';
import assert from 'node:assert/strict';
import { newProject, addCode, updateCode, deleteCode, mergeCodes, addCoder, addSources, removeSource, addSegment, removeSegment, frequencies, agreement, interpretKappa, codebookExport, segmentsExport, matrixExport, LIMITS } from './coding-core.js';

function setup() {
  const p = newProject({ title: ' Study ', owner: 'o1' });
  const x = addCode(p, { name: 'Stigma' }), y = addCode(p, { name: 'Support' });
  addCoder(p, 'Ana'); addCoder(p, 'Ben');
  const [src] = addSources(p, [{ kind: 'response', ref: 'r1', label: 'Resp 1', text: 'abcdefghij' }]);
  return { p, x, y, src };
}
test('projects, codes and coders are validated', () => {
  assert.throws(() => newProject({ title: '  ', owner: 'o' }), /name/);
  const { p, x } = setup();
  assert.equal(p.title, 'Study');
  assert.throws(() => addCode(p, { name: 'stigma' }), /already a code/);
  assert.throws(() => addCode(p, { name: '' }), /name/);
  const child = addCode(p, { name: 'Self-stigma', parentId: x.id });
  assert.throws(() => addCode(p, { name: 'Deep', parentId: child.id }), /one level/);
  assert.throws(() => addCode(p, { name: 'Orphan', parentId: 'nope' }), /parent/);
  assert.equal(addCode(p, { name: 'Self-stigma' }).parentId, null, 'same name allowed under a different parent');
  assert.throws(() => updateCode(p, x.id, { colour: 'red' }), /six-digit/);
  assert.equal(updateCode(p, x.id, { name: 'Public stigma', colour: '#ABCDEF' }).colour, '#abcdef');
  assert.throws(() => addCoder(p, 'ana'), /already/);
  assert.throws(() => updateCode(p, 'zz', {}), /not found/);
});
test('segments need real text, known code and coder, and are not duplicated', () => {
  const { p, x, src } = setup();
  const seg = addSegment(p, { sourceId: src.id, start: 2, end: 5, codeId: x.id, coder: 'Ana' });
  assert.equal(seg.quote, 'cde');
  assert.throws(() => addSegment(p, { sourceId: src.id, start: 2, end: 5, codeId: x.id, coder: 'Ana' }), /already has/);
  assert.throws(() => addSegment(p, { sourceId: src.id, start: 5, end: 5, codeId: x.id, coder: 'Ana' }), /Select some text/);
  assert.throws(() => addSegment(p, { sourceId: src.id, start: 0, end: 99, codeId: x.id, coder: 'Ana' }), /Select some text/);
  assert.throws(() => addSegment(p, { sourceId: src.id, start: 0, end: 2, codeId: 'no', coder: 'Ana' }), /codebook/);
  assert.throws(() => addSegment(p, { sourceId: src.id, start: 0, end: 2, codeId: x.id, coder: 'Zed' }), /coder/);
  assert.throws(() => addSegment(p, { sourceId: 'no', start: 0, end: 2, codeId: x.id, coder: 'Ana' }), /not found/);
  const [blank] = addSources(p, [{ ref: 'sp', label: 'sp', text: 'ab   cd' }]);
  assert.throws(() => addSegment(p, { sourceId: blank.id, start: 2, end: 5, codeId: x.id, coder: 'Ana' }), /not only spaces/);
  removeSegment(p, seg.id); assert.equal(p.codings.length, 0);
});
test('sources skip duplicates and empties and enforce size limits', () => {
  const { p } = setup();
  assert.throws(() => addSources(p, [{ kind: 'response', ref: 'r1', text: 'again' }]), /Nothing new/);
  assert.throws(() => addSources(p, [{ ref: 'big', label: 'Big', text: 'x'.repeat(LIMITS.sourceChars + 1) }]), /longer than/);
  assert.throws(() => addSources(p, []), /Choose something/);
  assert.equal(addSources(p, [{ ref: 'e', text: '   ' }, { ref: 'ok', label: 'Ok', text: 'fine\r\ntext' }]).length, 1);
  assert.equal(p.sources.at(-1).text, 'fine\ntext');
});
test('deleting, merging and removing keep the project consistent', () => {
  const { p, x, y, src } = setup();
  addSegment(p, { sourceId: src.id, start: 0, end: 3, codeId: x.id, coder: 'Ana' });
  addSegment(p, { sourceId: src.id, start: 0, end: 3, codeId: y.id, coder: 'Ana' });
  addSegment(p, { sourceId: src.id, start: 4, end: 6, codeId: y.id, coder: 'Ana' });
  assert.deepEqual(mergeCodes(p, x.id, y.id), { moved: 0 }, 'identical passage already has the target code');
  assert.equal(p.codes.length, 1); assert.equal(p.codings.length, 2);
  assert.throws(() => mergeCodes(p, y.id, y.id), /different/);
  assert.deepEqual(deleteCode(p, y.id), { removedSegments: 2 }); assert.equal(p.codings.length, 0);
  const z = addCode(p, { name: 'Z' }); addSegment(p, { sourceId: src.id, start: 0, end: 2, codeId: z.id, coder: 'Ben' });
  removeSource(p, src.id); assert.equal(p.codings.length, 0); assert.equal(p.sources.length, 0);
});
test('frequencies count segments, sources and coders', () => {
  const { p, x, src } = setup();
  addSegment(p, { sourceId: src.id, start: 0, end: 3, codeId: x.id, coder: 'Ana' });
  addSegment(p, { sourceId: src.id, start: 4, end: 6, codeId: x.id, coder: 'Ben' });
  assert.deepEqual(frequencies(p).find(f => f.codeId === x.id), { codeId: x.id, name: 'Stigma', parentId: null, segments: 2, sources: 1, coders: ['Ana', 'Ben'] });
});
test('agreement matches hand-computed kappa and Dice', () => {
  const { p, x, src } = setup();
  addSegment(p, { sourceId: src.id, start: 0, end: 5, codeId: x.id, coder: 'Ana' });
  addSegment(p, { sourceId: src.id, start: 3, end: 8, codeId: x.id, coder: 'Ben' });
  const result = agreement(p, 'Ana', 'Ben'), code = result.codes[0];
  assert.equal(result.sources, 1); assert.equal(result.characters, 10);
  assert.equal(code.percentAgreement, 0.4); assert.equal(code.dice, 0.4); assert.equal(code.kappa, -0.2);
  assert.equal(code.codedByA, 5); assert.equal(code.codedByB, 5);
  assert.equal(result.overall.kappa, -0.2);
  const q = setup(); addSegment(q.p, { sourceId: q.src.id, start: 0, end: 5, codeId: q.x.id, coder: 'Ana' }); addSegment(q.p, { sourceId: q.src.id, start: 0, end: 5, codeId: q.x.id, coder: 'Ben' });
  assert.equal(agreement(q.p, 'Ana', 'Ben').codes[0].kappa, 1);
  assert.equal(interpretKappa(1), 'almost perfect'); assert.equal(interpretKappa(-0.2), 'worse than chance'); assert.equal(interpretKappa(null), 'not defined'); assert.equal(interpretKappa(0.5), 'moderate');
});
test('agreement only uses sources both coders coded and rejects bad input', () => {
  const { p, x, src } = setup();
  assert.deepEqual(agreement(p, 'Ana', 'Ben').codes, []);
  addSegment(p, { sourceId: src.id, start: 0, end: 5, codeId: x.id, coder: 'Ana' });
  assert.equal(agreement(p, 'Ana', 'Ben').sources, 0);
  assert.throws(() => agreement(p, 'Ana', 'Ana'), /different/); assert.throws(() => agreement(p, 'Ana', 'Zed'), /two coders/);
});
test('kappa is undefined when a coder codes everything or nothing identically', () => {
  const { p, x, src } = setup();
  addSegment(p, { sourceId: src.id, start: 0, end: 10, codeId: x.id, coder: 'Ana' });
  addSegment(p, { sourceId: src.id, start: 0, end: 10, codeId: x.id, coder: 'Ben' });
  const code = agreement(p, 'Ana', 'Ben').codes[0];
  assert.equal(code.kappa, null); assert.equal(code.percentAgreement, 1); assert.equal(code.dice, 1);
});
test('exports escape spreadsheet formulas and quotes', () => {
  const { p, src } = setup();
  const evil = addCode(p, { name: '=cmd|calc', description: 'He said "hi"' });
  addSegment(p, { sourceId: src.id, start: 0, end: 3, codeId: evil.id, coder: 'Ana', note: '+1' });
  assert.match(codebookExport(p), /"'=cmd\|calc"/); assert.match(codebookExport(p), /"He said ""hi"""/);
  assert.match(segmentsExport(p), /"'\+1"/);
  const matrix = matrixExport(p).split('\r\n'); assert.equal(matrix.length, 2); assert.match(matrix[1], /"Resp 1","response","Ana","0","0","1"/);
});
