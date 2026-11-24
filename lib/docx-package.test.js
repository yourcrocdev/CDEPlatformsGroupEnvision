import test from 'node:test';
import assert from 'node:assert/strict';
import { writePackage, readPackage, patchParagraphs, addFooterWatermark, paragraphsOf, crc32 } from './docx-package.js';
import { parseWordDocument } from './document-review.js';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
export function makeDocx(paragraphs, { footer = false, titlePg = false } = {}) {
  const body = paragraphs.map(text => text === '' ? '<w:p/>' : '<w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>' + text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</w:t></w:r><w:r><w:t xml:space="preserve"> tail</w:t></w:r></w:p>').join('');
  const sect = '<w:sectPr>' + (footer ? '<w:footerReference w:type="default" r:id="rId9"/>' : '') + (titlePg ? '<w:titlePg/>' : '') + '<w:pgSz w:w="11906" w:h="16838"/></w:sectPr>';
  const files = new Map([
    ['[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', '<?xml version="1.0"?><w:document ' + W + '><w:body>' + body + sect + '</w:body></w:document>'],
    ['word/_rels/document.xml.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + (footer ? '<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' : '') + '</Relationships>']
  ]);
  if (footer) files.set('word/footer1.xml', '<?xml version="1.0"?><w:ftr ' + W + '><w:p><w:r><w:t>Existing footer</w:t></w:r></w:p></w:ftr>');
  return writePackage(new Map([...files].map(([k, v]) => [k, Buffer.from(v)])));
}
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
