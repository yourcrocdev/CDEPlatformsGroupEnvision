// Word-level diff used by the compare view. Pure functions, no I/O.
const tokens = value => String(value ?? '').match(/\s+|[^\s]+/g) ?? [];
export function wordDiff(before, after) {
  const a = tokens(before), b = tokens(after);
  if (before === after) return [{ type: 'eq', text: String(before ?? '') }];
  if (a.length * b.length > 4_000_000) return [{ type: 'del', text: String(before ?? '') }, { type: 'ins', text: String(after ?? '') }];
  const width = b.length + 1, table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i * width + j] = a[i] === b[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  const out = [], push = (type, text) => { const last = out[out.length - 1]; if (last?.type === type) last.text += text; else out.push({ type, text }); };
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { push('eq', a[i]); i++; j++; }
    else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) push('del', a[i++]);
    else push('ins', b[j++]);
  }
  while (i < a.length) push('del', a[i++]);
  while (j < b.length) push('ins', b[j++]);
  return out;
}
// Compare two paragraph lists by id. Returns only paragraphs that differ.
export function compareParagraphs(before, after) {
  const old = new Map(before.map(p => [p.id, p.text])), seen = new Set(), changes = [];
  for (const p of after) {
    seen.add(p.id);
    if (!old.has(p.id)) changes.push({ id: p.id, change: 'added', diff: [{ type: 'ins', text: p.text }] });
    else if (old.get(p.id) !== p.text) changes.push({ id: p.id, change: 'edited', diff: wordDiff(old.get(p.id), p.text) });
  }
  for (const [id, text] of old) if (!seen.has(id)) changes.push({ id, change: 'removed', diff: [{ type: 'del', text }] });
  return changes;
}
