import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWordDocument } from './document-review.js';
test('rejects a non-DOCX upload',()=>assert.throws(()=>parseWordDocument(Buffer.from('not a Word document')),/valid ZIP/));
