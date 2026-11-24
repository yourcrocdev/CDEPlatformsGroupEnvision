// Reading, patching and writing .docx packages without touching the uploaded original.
// Every function works on Buffers and returns new Buffers.
import { deflateRawSync } from 'node:zlib';
import { zipEntries, entryData } from './document-review.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const CRC_TABLE = (() => { const table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; } return table; })();
export function crc32(buffer) { let c = 0xffffffff; for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export const escapeXml = value => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const decodeXml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// Returns Map<name, Buffer> of every file in the package, applying the same size guards as upload parsing.
export function readPackage(buffer) {
  const entries = zipEntries(buffer), files = new Map();
  for (const [name, entry] of entries) files.set(name, name.endsWith('/') ? Buffer.alloc(0) : entryData(buffer, entry));
  return files;
}

export function writePackage(files) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameBuffer = Buffer.from(name, 'utf8'), body = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const compressed = body.length ? deflateRawSync(body, { level: 6 }) : Buffer.alloc(0), method = body.length ? 8 : 0, crc = crc32(body);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(method, 8); local.writeUInt16LE(0, 10); local.writeUInt16LE(0x0021, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(body.length, 22); local.writeUInt16LE(nameBuffer.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(method, 10); central.writeUInt16LE(0, 12); central.writeUInt16LE(0x0021, 14);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(body.length, 24); central.writeUInt16LE(nameBuffer.length, 28); central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuffer, compressed); centrals.push(central, nameBuffer);
    offset += local.length + nameBuffer.length + compressed.length;
  }
  const centralBuffer = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.size, 8); end.writeUInt16LE(files.size, 10); end.writeUInt32LE(centralBuffer.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuffer, end]);
}

const PARAGRAPH = /(<w:p(?:\s[^>]*)?>)([\s\S]*?)(<\/w:p>)/g;
const TEXT_RUN = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
const paragraphText = inner => decodeXml([...inner.matchAll(TEXT_RUN)].map(x => x[1]).join(''));

// Paragraph ids are the 1-based ordinals of paragraphs that contain text. This matches parseWordDocument.
export function paragraphsOf(xml) {
  const out = [];
  for (const m of xml.matchAll(PARAGRAPH)) { const text = paragraphText(m[2]); if (text.trim()) out.push({ id: String(out.length + 1), text }); }
  return out;
}

// Replace the text of the listed paragraphs. The first text run keeps its formatting; other text runs in that
// paragraph are emptied. Paragraphs that are not listed are copied byte for byte.
export function patchParagraphs(buffer, edits) {
  const files = readPackage(buffer), document = files.get('word/document.xml');
  if (!document) throw fail('This file is not a supported .docx document.');
  const xml = document.toString('utf8'), wanted = new Map(edits instanceof Map ? edits : Object.entries(edits)), applied = new Set();
  let ordinal = 0;
  const patched = xml.replace(PARAGRAPH, (whole, open, inner, close) => {
    if (!paragraphText(inner).trim()) return whole;
    const id = String(++ordinal);
    if (!wanted.has(id)) return whole;
    const text = String(wanted.get(id));
    if (!text.trim()) throw fail('A paragraph cannot be emptied by an edit.');
    let first = true;
    const next = inner.replace(TEXT_RUN, () => { if (!first) return ''; first = false; return '<w:t xml:space="preserve">' + escapeXml(text) + '</w:t>'; });
    applied.add(id);
    return open + next + close;
  });
  for (const id of wanted.keys()) if (!applied.has(id)) throw fail('Paragraph ' + id + ' was not found in this document.', 409);
  files.set('word/document.xml', Buffer.from(patched, 'utf8'));
  return writePackage(files);
}

const NS_W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const watermarkParagraph = text => '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="595959"/><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">' + escapeXml(text) + '</w:t></w:r></w:p>';
const attr = (tag, name) => (tag.match(new RegExp('(?:^|\\s)' + name.replace(':', '\\:') + '="([^"]*)"')) || [])[1];

// Adds the watermark text to the footer of every section (and to first/even page footers where they exist).
// Existing footer content is kept; the watermark is appended below it.
export function addFooterWatermark(buffer, text) {
  const files = readPackage(buffer), docName = 'word/document.xml', relsName = 'word/_rels/document.xml.rels', typesName = '[Content_Types].xml';
  if (!files.has(docName) || !files.has(typesName)) throw fail('This file is not a supported .docx document.');
  let doc = files.get(docName).toString('utf8'), rels = (files.get(relsName) ?? Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>')).toString('utf8'), types = files.get(typesName).toString('utf8');
  const paragraph = watermarkParagraph(text), targets = new Map();
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = attr(m[0], 'Id'), target = attr(m[0], 'Target'); if (id && target) targets.set(id, target.startsWith('/') ? target.slice(1) : 'word/' + target); }
  const handled = new Set(); let newPart = false;
  const ownRef = 'rIdCdeWatermark1', ownPart = 'word/footer-cde-watermark.xml';
  const sectionPattern = /<w:sectPr(?:\s[^>]*)?>[\s\S]*?<\/w:sectPr>/g;
  let sections = 0;
  doc = doc.replace(sectionPattern, section => {
    sections++;
    const present = new Set();
    for (const ref of section.matchAll(/<w:footerReference\b[^>]*\/?>/g)) {
      const type = attr(ref[0], 'w:type') ?? 'default', part = targets.get(attr(ref[0], 'r:id'));
      present.add(type);
      if (part && files.has(part) && !handled.has(part)) {
        const footer = files.get(part).toString('utf8');
        if (!/<\/w:ftr>/.test(footer)) throw fail('The document footer could not be read.');
        files.set(part, Buffer.from(footer.replace(/<\/w:ftr>\s*$/, paragraph + '</w:ftr>'), 'utf8'));
        handled.add(part);
      }
    }
    const missing = ['default', ...(/<w:titlePg\b/.test(section) ? ['first'] : []), 'even'].filter(type => !present.has(type));
    if (!missing.length) return section;
    newPart = true;
    return section.replace(/(<w:sectPr(?:\s[^>]*)?>)/, '$1' + missing.map(type => '<w:footerReference w:type="' + type + '" r:id="' + ownRef + '"/>').join(''));
  });
  if (!sections) { newPart = true; doc = doc.replace(/<\/w:body>/, '<w:sectPr><w:footerReference w:type="default" r:id="' + ownRef + '"/></w:sectPr></w:body>'); }
  if (newPart) {
    if (!/xmlns:r=/.test(doc.slice(0, 2000))) doc = doc.replace(/<w:document\b/, '<w:document xmlns:r="' + NS_R + '"');
    files.set(ownPart, Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="' + NS_W + '" xmlns:r="' + NS_R + '">' + paragraph + '</w:ftr>', 'utf8'));
    rels = rels.replace(/<\/Relationships>/, '<Relationship Id="' + ownRef + '" Type="' + NS_R + '/footer" Target="footer-cde-watermark.xml"/></Relationships>');
    types = types.replace(/<\/Types>/, '<Override PartName="/' + ownPart + '" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');
    files.set(relsName, Buffer.from(rels, 'utf8')); files.set(typesName, Buffer.from(types, 'utf8'));
  }
  files.set(docName, Buffer.from(doc, 'utf8'));
  return writePackage(files);
}
