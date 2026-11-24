import test from 'node:test';
import assert from 'node:assert/strict';
import { renderDocxToHtml, assertNoDtd } from './docx-render.js';
import { writePackage } from './docx-package.js';
import { makeDocx } from './testing/docx-fixture.js';
import { rateLimit, resetRateLimits } from './rate-limit.js';
test('the formatted view keeps structure and strips anything executable', async () => {
  const html = (await renderDocxToHtml(makeDocx(['Hello <script>alert(1)</script> & world']))).html;
  assert.match(html, /<p><strong>Hello &lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; world<\/strong> tail<\/p>/);
  assert.doesNotMatch(html, /<script/i);
});
test('documents that declare entities are refused', () => {
  const evil = writePackage(new Map([['[Content_Types].xml', Buffer.from('<Types/>')], ['word/document.xml', Buffer.from('<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa">]><w:document xmlns:w="x"><w:body/></w:document>')]]));
  assert.throws(() => assertNoDtd(evil), /unsupported markup/);
});
test('rate limiting counts per key and window', () => {
  resetRateLimits(); const o = { limit: 2, windowMs: 1000 };
  assert.equal(rateLimit('a', o, 0), true); assert.equal(rateLimit('a', o, 1), true); assert.equal(rateLimit('a', o, 2), false);
  assert.equal(rateLimit('b', o, 2), true); assert.equal(rateLimit('a', o, 1001), true);
});
