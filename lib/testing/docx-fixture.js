import { writePackage } from '../docx-package.js';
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
