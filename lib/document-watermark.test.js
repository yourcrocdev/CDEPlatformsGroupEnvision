import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DOCUMENT_WATERMARK, validateWatermarkConfig, renderDocumentWatermark, documentWatermarkFooter } from './document-watermark.js';

test('defaults to the product-named shared watermark with date-time and role', () => {
  assert.equal(DEFAULT_DOCUMENT_WATERMARK, 'ENVISION-SHARED-({DATETIME})-{ROLE}');
  assert.equal(renderDocumentWatermark(undefined, { datetime: '2026-11-24T17:30:00Z', role: 'reviewer' }), 'ENVISION-SHARED-(2026-11-24 17:30:00 UTC)-REVIEWER');
});

test('supports a custom watermark template and document context', () => {
  const settings = validateWatermarkConfig({ template: 'CDE | {DOCUMENT} | {REVIEWER} | {DATE} | {ROLE}' });
  assert.equal(renderDocumentWatermark(settings, { datetime: '2026-11-24T17:30:00Z', role: 'editor', documentTitle: 'Study protocol', reviewer: 'Alex' }), 'CDE | Study protocol | Alex | 2026-11-24 | EDITOR');
});

test('can disable the watermark', () => {
  assert.equal(renderDocumentWatermark({ enabled: false }), null);
  assert.equal(documentWatermarkFooter({ enabled: false }), null);
});

test('rejects unknown placeholders and markup', () => {
  assert.throws(() => validateWatermarkConfig({ template: 'Shared {TOKEN}' }), /Unsupported watermark placeholder/);
  assert.throws(() => validateWatermarkConfig({ template: '<img src=x>' }), /cannot contain markup/);
});

test('watermark footer is pinned to the bottom and repeats on pages', () => {
  assert.deepEqual(documentWatermarkFooter(undefined, { datetime: '2026-11-24T17:30:00Z', role: 'researcher' }), {
    text: 'ENVISION-SHARED-(2026-11-24 17:30:00 UTC)-RESEARCHER',
    placement: 'bottom',
    repeat: true,
    ariaLabel: 'Document sharing watermark'
  });
});
