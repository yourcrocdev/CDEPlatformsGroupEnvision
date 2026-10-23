import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResponseCodes } from './response-codes.js';
const q = { type: 'single', allowRefusal: true, options: [{ code: 1 }, { code: 2 }] };
test('researcher codes validate refusal and permitted values', () => {
  assert.equal(parseResponseCodes(q, '97'), '97');
  assert.equal(parseResponseCodes(q, '1'), '1');
  assert.equal(parseResponseCodes(q, ''), undefined);
  assert.throws(() => parseResponseCodes(q, '55'));
  assert.throws(() => parseResponseCodes({ ...q, allowRefusal: false }, '97'));
});
test('multiple codes allow multiple answers but exclusive refusal', () => {
  const multi = { ...q, type: 'multi' };
  assert.deepEqual(parseResponseCodes(multi, '1, 2'), ['1', '2']);
  assert.throws(() => parseResponseCodes(multi, '1, 97'));
  assert.throws(() => parseResponseCodes(multi, '1, 1'));
  assert.throws(() => parseResponseCodes(q, '1, 2'));
});
test('text refusal code is distinct from verbatim text', () => {
  assert.equal(parseResponseCodes({ ...q, type: 'text' }, '97'), 97);
  assert.equal(parseResponseCodes({ ...q, type: 'text' }, ''), undefined);
  assert.throws(() => parseResponseCodes({ ...q, type: 'text' }, '1'));
});
