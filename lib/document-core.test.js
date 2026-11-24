import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAnnotation, validateReply, reanchor, buildEdits, applyToText, cleanEditText } from './document-core.js';
import { wordDiff, compareParagraphs } from './text-diff.js';
const paragraphs = [{ id: '1', text: 'The quick brown fox jumps over the lazy dog.' }, { id: '2', text: 'Second paragraph here.' }];
const ctx = { versionId: 'v1', author: 'a@example.com', role: 'reviewer' };
const make = (over) => validateAnnotation({ paragraphId: '1', quote: 'quick brown', start: 4, end: 15, body: 'why', ...over }, paragraphs, ctx);
test('annotation kinds validate their replacement text', () => {
  assert.equal(make({}).kind, 'comment'); assert.equal(make({ kind: 'change' }).kind, 'comment');
  assert.equal(make({ kind: 'replace', replacement: 'slow red\n' }).replacement, 'slow red ');
  assert.throws(() => make({ kind: 'replace' }), /replacement/);
  assert.throws(() => make({ kind: 'bogus' }), { status: 403 });
});
test('only permitted kinds are accepted and stale anchors are rejected', () => {
  assert.throws(() => validateAnnotation({ paragraphId: '1', quote: 'quick brown', start: 4, end: 15, kind: 'delete' }, paragraphs, { ...ctx, allowedKinds: ['comment'] }), { status: 403 });
  assert.throws(() => make({ quote: 'wrong' }), { status: 409 });
  assert.throws(() => validateAnnotation({ paragraphId: '9', quote: 'x', start: 0, end: 1, body: 'b' }, paragraphs, ctx), { status: 409 });
  assert.throws(() => validateAnnotation({ paragraphId: '2', quote: 'Second paragraph here.', start: 0, end: 22, kind: 'delete' }, paragraphs, ctx), /remove all/);
});
test('replies are validated', () => { assert.throws(() => validateReply({ body: '  ' }, ctx)); assert.equal(validateReply({ body: ' ok ' }, ctx).body, 'ok'); });
test('applyToText and buildEdits handle replace, insert and delete together', () => {
  const r = make({ kind: 'replace', replacement: 'slow red' }), i = validateAnnotation({ paragraphId: '1', quote: 'fox', start: 16, end: 19, kind: 'insert', replacement: ' cub', body: '' }, paragraphs, ctx), d = validateAnnotation({ paragraphId: '1', quote: ' lazy', start: 34, end: 39, kind: 'delete', body: '' }, paragraphs, ctx);
  assert.equal(applyToText(paragraphs[0].text, r), 'The slow red fox jumps over the lazy dog.');
  assert.equal(buildEdits(paragraphs, [r, i, d]).get('1'), 'The slow red fox cub jumps over the dog.');
});
test('overlapping or stale suggestions cannot be combined', () => {
  const a = make({ kind: 'replace', replacement: 'x' }), b = validateAnnotation({ paragraphId: '1', quote: 'brown fox', start: 10, end: 19, kind: 'delete', body: '' }, paragraphs, ctx);
  assert.throws(() => buildEdits(paragraphs, [a, b]), /overlap/);
  assert.throws(() => buildEdits([{ id: '1', text: 'Different text entirely.' }], [a]), /re-anchoring/);
});
test('re-anchoring follows moved text and flags ambiguous or missing text', () => {
  const a = make({});
  const unchanged = reanchor(a, paragraphs, 'v2'); assert.equal(unchanged.versionId, 'v2'); assert.equal(unchanged.status, 'open');
  const shifted = reanchor(a, [{ id: '1', text: 'Well, The quick brown fox jumps over the lazy dog.' }, paragraphs[1]], 'v2');
  assert.equal(shifted.status, 'open'); assert.equal(shifted.start, 10);
  assert.equal(reanchor(a, [{ id: '1', text: 'A quick brown dog and a quick brown cat.' }, paragraphs[1]], 'v2').status, 'needs-reanchor');
  assert.equal(reanchor(a, [{ id: '1', text: 'Completely rewritten.' }, paragraphs[1]], 'v2').status, 'needs-reanchor');
  assert.equal(reanchor(a, [paragraphs[1]], 'v2').status, 'needs-reanchor');
  const flagged = reanchor(a, [{ id: '1', text: 'Completely rewritten.' }], 'v2');
  assert.equal(reanchor(flagged, paragraphs, 'v3').status, 'open', 'a flagged annotation recovers if its text returns');
  assert.equal(reanchor({ ...a, status: 'resolved' }, [], 'v2').status, 'resolved');
});
test('cleanEditText removes line breaks and control characters', () => assert.equal(cleanEditText('a\r\nb\u0000c'), 'a b c'));
test('word diff marks insertions and deletions and compare lists only changed paragraphs', () => {
  assert.deepEqual(wordDiff('a b c', 'a x c').map(d => d.type + ':' + d.text), ['eq:a ', 'del:b', 'ins:x', 'eq: c']);
  assert.deepEqual(wordDiff('same', 'same'), [{ type: 'eq', text: 'same' }]);
  const changes = compareParagraphs([{ id: '1', text: 'one two' }, { id: '2', text: 'keep' }], [{ id: '1', text: 'one three' }, { id: '2', text: 'keep' }, { id: '3', text: 'new' }]);
  assert.deepEqual(changes.map(c => c.id + c.change), ['1edited', '3added']);
});
