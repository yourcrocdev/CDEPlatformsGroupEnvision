// Formatted, read-only view of a .docx. Mammoth converts the document to simple semantic HTML and an allowlist
// sanitiser removes everything else, so nothing from the document can run in the reader's browser.
import mammoth from 'mammoth';
import sanitizeHtml from 'sanitize-html';
import { readPackage } from './docx-package.js';
const MAX_HTML = 4_000_000, MAX_IMAGE_DATA = 3_000_000;
const TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'a', 'img', 'blockquote'];
const IMAGE_SRC = /^data:image\/(?:png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
// Word documents never contain a DTD. Refuse any that do, which also blocks entity expansion attacks.
export function assertNoDtd(buffer) {
  for (const [name, data] of readPackage(buffer)) if (/\.(xml|rels)$/i.test(name) && /<!(?:DOCTYPE|ENTITY)/i.test(data.toString('utf8', 0, Math.min(data.length, 4096)))) throw fail('This document contains unsupported markup.');
}
function clean(html, { images }) {
  return sanitizeHtml(html, {
    allowedTags: images ? TAGS : TAGS.filter(t => t !== 'img'),
    allowedAttributes: { a: ['href', 'rel', 'target'], img: ['src', 'alt'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'] },
    allowedSchemes: ['http', 'https', 'mailto'], allowedSchemesByTag: { img: ['data'] }, allowProtocolRelative: false,
    transformTags: { a: (tagName, attribs) => ({ tagName, attribs: { ...(attribs.href ? { href: attribs.href } : {}), rel: 'noopener noreferrer nofollow', target: '_blank' } }), img: (tagName, attribs) => ({ tagName, attribs: { src: attribs.src, alt: String(attribs.alt ?? '').slice(0, 200) } }) },
    exclusiveFilter: frame => frame.tag === 'img' && !IMAGE_SRC.test(frame.attribs.src ?? '')
  });
}
export async function renderDocxToHtml(buffer) {
  assertNoDtd(buffer);
  let imageData = 0;
  const result = await mammoth.convertToHtml({ buffer }, { convertImage: mammoth.images.imgElement(async image => {
    if (!/^image\/(?:png|jpeg|gif)$/.test(image.contentType)) return { src: '' };
    const data = await image.readAsBase64String(); imageData += data.length;
    return imageData > MAX_IMAGE_DATA ? { src: '' } : { src: 'data:' + image.contentType + ';base64,' + data, alt: image.altText ?? '' };
  }) });
  let html = clean(result.value, { images: true }), imagesOmitted = false;
  if (html.length > MAX_HTML) { html = clean(result.value, { images: false }); imagesOmitted = true; }
  if (html.length > MAX_HTML) return { html: '<p>This document is too large for the formatted view. Use the text view or download the file.</p>', imagesOmitted, tooLarge: true, warnings: [] };
  return { html, imagesOmitted, tooLarge: false, warnings: result.messages.filter(m => m.type === 'warning').slice(0, 5).map(m => String(m.message).slice(0, 200)) };
}
