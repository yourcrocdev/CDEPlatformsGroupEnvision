// Pure rules for document annotations and suggestions. No storage access here.
import { randomUUID } from 'node:crypto';
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const ANNOTATION_KINDS = ['comment', 'replace', 'insert', 'delete'];
export const EDIT_KINDS = ['replace', 'insert', 'delete'];
export const MAX_PARAGRAPH = 20000;
export const cleanEditText = (value, max = MAX_PARAGRAPH) => String(value ?? '').replace(/[\r\n\t\u0000-\u0008\u000b\u000c\u000e-\u001f]+/g, ' ').slice(0, max);

function anchorOf(input, paragraphs) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail('Invalid suggestion.');
  const paragraph = paragraphs.find(p => p.id === input.paragraphId);
  if (!paragraph) throw fail('The selected text belongs to an older document version.', 409);
  const quote = String(input.quote ?? ''), start = Number(input.start), end = Number(input.end);
  if (!quote || quote.length > 2000 || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > paragraph.text.length || paragraph.text.slice(start, end) !== quote) throw fail('The selected text could not be matched to this document.', 409);
  return { paragraph, quote, start, end };
}
// Resulting paragraph text if the annotation were applied.
export function applyToText(text, a) {
  if (a.kind === 'replace') return text.slice(0, a.start) + a.replacement + text.slice(a.end);
  if (a.kind === 'delete') return text.slice(0, a.start) + text.slice(a.end);
  if (a.kind === 'insert') return text.slice(0, a.end) + a.replacement + text.slice(a.end);
  return text;
}
export function validateAnnotation(input, paragraphs, { versionId, author, role, invitationId = null, allowedKinds = ANNOTATION_KINDS, now = new Date() } = {}) {
  const { paragraph, quote, start, end } = anchorOf(input, paragraphs);
  const kind = input.kind === 'change' || input.kind == null ? 'comment' : input.kind;
  if (!ANNOTATION_KINDS.includes(kind) || !allowedKinds.includes(kind)) throw fail('This kind of suggestion is not permitted for this link.', 403);
  const body = String(input.body ?? '').trim();
  if (body.length > 5000 || (kind === 'comment' && !body)) throw fail('Enter a comment of up to 5,000 characters.');
  let replacement;
  if (kind === 'replace' || kind === 'insert') { replacement = cleanEditText(input.replacement, 5000); if (!replacement.trim()) throw fail('Enter the replacement text.'); }
  const annotation = { id: randomUUID(), versionId, paragraphId: paragraph.id, quote, prefix: paragraph.text.slice(Math.max(0, start - 40), start), suffix: paragraph.text.slice(end, end + 40), start, end, kind, ...(replacement !== undefined ? { replacement } : {}), body, status: 'open', author, role, invitationId, createdAt: now.toISOString(), replies: [] };
  if (EDIT_KINDS.includes(kind) && !applyToText(paragraph.text, annotation).trim()) throw fail('A suggestion cannot remove all of a paragraph.');
  return annotation;
}
export function validateReply(input, { author, role, now = new Date() }) {
  const body = String(input?.body ?? '').trim();
  if (!body || body.length > 3000) throw fail('Enter a reply of up to 3,000 characters.');
  return { id: randomUUID(), author, role, body, createdAt: now.toISOString() };
}
// Re-locate an annotation in a new version of the document. If the passage cannot be located with
// certainty it is flagged for re-anchoring instead of being attached to the wrong text.
export function reanchor(annotation, paragraphs, versionId) {
  if (!['open', 'accepted', 'needs-reanchor'].includes(annotation.status)) return annotation;
  const paragraph = paragraphs.find(p => p.id === annotation.paragraphId);
  const flag = () => ({ ...annotation, status: 'needs-reanchor', anchorStatusBefore: annotation.status === 'needs-reanchor' ? annotation.anchorStatusBefore : annotation.status });
  if (!paragraph) return flag();
  const moved = (start) => {
    const end = start + annotation.quote.length;
    return { ...annotation, versionId, start, end, prefix: paragraph.text.slice(Math.max(0, start - 40), start), suffix: paragraph.text.slice(end, end + 40), status: annotation.status === 'needs-reanchor' ? (annotation.anchorStatusBefore ?? 'open') : annotation.status, anchorStatusBefore: undefined };
  };
  if (paragraph.text.slice(annotation.start, annotation.end) === annotation.quote && paragraph.text.slice(Math.max(0, annotation.start - annotation.prefix.length), annotation.start) === annotation.prefix) return moved(annotation.start);
  const hits = []; for (let i = paragraph.text.indexOf(annotation.quote); i >= 0; i = paragraph.text.indexOf(annotation.quote, i + 1)) hits.push(i);
  const tail = (value, n) => value.slice(Math.max(0, value.length - n)), head = (value, n) => value.slice(0, n);
  const score = h => {
    const before = paragraph.text.slice(0, h), after = paragraph.text.slice(h + annotation.quote.length);
    const prefixOk = annotation.prefix ? tail(before, Math.min(12, annotation.prefix.length)) === tail(annotation.prefix, 12) : h === 0;
    const suffixOk = annotation.suffix ? head(after, Math.min(12, annotation.suffix.length)) === head(annotation.suffix, 12) : after.length === 0;
    return (prefixOk ? 1 : 0) + (suffixOk ? 1 : 0);
  };
  const strong = hits.filter(h => score(h) === 2);
  if (strong.length === 1) return moved(strong[0]);
  if (hits.length === 1 && score(hits[0]) >= 1) return moved(hits[0]);
  return flag();
}
// Combine accepted suggestions into whole-paragraph edits. Overlapping suggestions in one paragraph are refused.
export function buildEdits(paragraphs, suggestions) {
  const byParagraph = new Map();
  for (const s of suggestions) {
    const paragraph = paragraphs.find(p => p.id === s.paragraphId);
    if (!paragraph || paragraph.text.slice(s.start, s.end) !== s.quote) throw fail('A suggestion needs re-anchoring before it can be applied.', 409);
    (byParagraph.get(s.paragraphId) ?? byParagraph.set(s.paragraphId, []).get(s.paragraphId)).push(s);
  }
  const edits = new Map();
  for (const [id, list] of byParagraph) {
    const text = paragraphs.find(p => p.id === id).text;
    const span = s => s.kind === 'insert' ? [s.end, s.end] : [s.start, s.end];
    const ordered = [...list].sort((a, b) => span(a)[0] - span(b)[0] || span(a)[1] - span(b)[1]);
    for (let i = 1; i < ordered.length; i++) if (span(ordered[i])[0] < span(ordered[i - 1])[1]) throw fail('Two accepted suggestions overlap in the same passage. Reject one of them first.', 409);
    let result = text;
    for (const s of [...ordered].reverse()) { const [from, to] = span(s); result = result.slice(0, from) + (s.kind === 'delete' ? '' : s.replacement ?? '') + result.slice(to); }
    if (!result.trim()) throw fail('Applying the accepted suggestions would empty a paragraph.', 409);
    edits.set(id, result);
  }
  return edits;
}
