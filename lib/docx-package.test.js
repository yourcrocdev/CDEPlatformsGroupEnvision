import test from 'node:test';
import assert from 'node:assert/strict';
import { readPackage, patchParagraphs, addFooterWatermark, paragraphsOf, crc32 } from './docx-package.js';
import { parseWordDocument } from './document-review.js';
import { makeDocx } from './testing/docx-fixture.js';
test('crc32 matches the standard check value', () => assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926));
test('a written package can be read back and parsed', () => {
  const buffer = makeDocx(['One', '', 'Two']);
  assert.deepEqual(parseWordDocument(buffer).map(p => p.text), ['One tail', 'Two tail']);
  assert.equal(readPackage(buffer).get('word/document.xml').toString().includes('<w:body>'), true);
});
test('patching changes only the listed paragraphs, keeps formatting and keeps ids aligned with parsing', () => {
  const original = makeDocx(['Alpha', '', 'Beta', 'Gamma & <co>']);
  const patched = patchParagraphs(original, new Map([['2', 'Beta changed & <ok>']]));
  const before = parseWordDocument(original), after = parseWordDocument(patched);
  assert.deepEqual(after.map(p => p.id), before.map(p => p.id));
  assert.equal(after[1].text, 'Beta changed & <ok>');
  assert.equal(after[0].text, before[0].text); assert.equal(after[2].text, before[2].text);
  const xml = readPackage(patched).get('word/document.xml').toString();
  assert.match(xml, /<w:rPr><w:b\/><\/w:rPr><w:t xml:space="preserve">Beta changed &amp; &lt;ok&gt;<\/w:t>/);
  assert.equal(readPackage(original).get('word/document.xml').toString().includes('Beta changed'), false, 'the original buffer is never modified');
  assert.deepEqual(paragraphsOf(xml).map(p => p.id), ['1', '2', '3']);
});
test('patching rejects unknown paragraphs and emptied paragraphs', () => {
  const original = makeDocx(['Alpha']);
  assert.throws(() => patchParagraphs(original, new Map([['9', 'x']])), { status: 409 });
  assert.throws(() => patchParagraphs(original, new Map([['1', '   ']])), /cannot be emptied/);
});
test('footer watermark is added to a document without a footer and the text is escaped', () => {
  const marked = addFooterWatermark(makeDocx(['Alpha'], { titlePg: true }), 'CDESYNC-SHARED-(x)-REVIEWER <b>');
  const files = readPackage(marked), document = files.get('word/document.xml').toString();
  assert.match(files.get('word/footer-cde-watermark.xml').toString(), /CDESYNC-SHARED-\(x\)-REVIEWER &lt;b&gt;/);
  assert.match(document, /<w:footerReference w:type="default" r:id="rIdCdeWatermark1"\/>/);
  assert.match(document, /w:type="first"/);
  assert.match(files.get('[Content_Types].xml').toString(), /footer-cde-watermark\.xml/);
  assert.match(files.get('word/_rels/document.xml.rels').toString(), /rIdCdeWatermark1/);
  assert.deepEqual(parseWordDocument(marked).map(p => p.text), ['Alpha tail']);
});
test('footer watermark is appended to an existing footer without removing it', () => {
  const files = readPackage(addFooterWatermark(makeDocx(['Alpha'], { footer: true }), 'MARK'));
  const footer = files.get('word/footer1.xml').toString();
  assert.match(footer, /Existing footer[\s\S]*MARK/);
  assert.equal(files.has('word/footer-cde-watermark.xml'), true, 'missing even-page footer receives the watermark part');
});
