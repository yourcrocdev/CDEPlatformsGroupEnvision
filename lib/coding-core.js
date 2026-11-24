// Qualitative coding: codebook, coded text segments, frequencies and inter-coder agreement.
// Pure functions over a plain "coding project" object; storage lives in coding-service.js.
import { randomUUID } from 'node:crypto';

export const LIMITS = { codes: 300, coders: 12, sources: 500, sourceChars: 50000, totalChars: 3000000, codings: 20000 };
export const SOURCE_KINDS = ['response', 'document', 'questionnaire', 'other'];
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = (value, max) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const colour = value => (/^#[0-9a-f]{6}$/i.test(String(value ?? '')) ? String(value).toLowerCase() : null);
const PALETTE = ['#1f77b4', '#d95f02', '#1b9e77', '#7570b3', '#e7298a', '#66a61e', '#a6761d', '#666666'];

export function newProject({ title, owner }) {
  const name = clean(title, 200);
  if (!name) throw fail('Give the coding project a name.');
  const now = new Date().toISOString();
  return { id: randomUUID(), owner, title: name, createdAt: now, updatedAt: now, codes: [], coders: [], sources: [], codings: [], memos: [] };
}

const touch = project => { project.updatedAt = new Date().toISOString(); return project; };

export function addCode(project, { name, description = '', parentId = null, colour: chosen, example = '' }) {
  const label = clean(name, 80);
  if (!label) throw fail('Give the code a name.');
  if (project.codes.length >= LIMITS.codes) throw fail(`A project can have at most ${LIMITS.codes} codes.`);
  if (project.codes.some(c => c.name.toLowerCase() === label.toLowerCase() && (c.parentId ?? null) === (parentId ?? null))) throw fail(`There is already a code called “${label}” here.`);
  if (parentId != null) {
    const parent = project.codes.find(c => c.id === parentId);
    if (!parent) throw fail('Choose an existing parent code.');
    if (parent.parentId) throw fail('Codes can be nested one level deep only.');
  }
  const code = { id: randomUUID(), name: label, description: clean(description, 1000), example: clean(example, 500), parentId: parentId ?? null, colour: colour(chosen) ?? PALETTE[project.codes.length % PALETTE.length], createdAt: new Date().toISOString() };
  project.codes.push(code); touch(project);
  return code;
}

export function updateCode(project, id, changes) {
  const code = project.codes.find(c => c.id === id);
  if (!code) throw fail('Code not found.', 404);
  if (changes.name != null) {
    const label = clean(changes.name, 80);
    if (!label) throw fail('Give the code a name.');
    if (project.codes.some(c => c.id !== id && c.name.toLowerCase() === label.toLowerCase() && (c.parentId ?? null) === (code.parentId ?? null))) throw fail(`There is already a code called “${label}” here.`);
    code.name = label;
  }
  if (changes.description != null) code.description = clean(changes.description, 1000);
  if (changes.example != null) code.example = clean(changes.example, 500);
  if (changes.colour != null) { const c = colour(changes.colour); if (!c) throw fail('Use a six-digit colour such as #1f77b4.'); code.colour = c; }
  touch(project);
  return code;
}

// Deleting a code also removes its coded segments and promotes its children to top level.
export function deleteCode(project, id) {
  if (!project.codes.some(c => c.id === id)) throw fail('Code not found.', 404);
  const removed = project.codings.filter(x => x.codeId === id).length;
  project.codings = project.codings.filter(x => x.codeId !== id);
  project.codes = project.codes.filter(c => c.id !== id).map(c => (c.parentId === id ? { ...c, parentId: null } : c));
  touch(project);
  return { removedSegments: removed };
}

// Moves every segment from one code to another, dropping duplicates, then removes the first code.
export function mergeCodes(project, fromId, intoId) {
  if (fromId === intoId) throw fail('Choose two different codes.');
  if (!project.codes.some(c => c.id === fromId) || !project.codes.some(c => c.id === intoId)) throw fail('Code not found.', 404);
  const keys = new Set(project.codings.filter(x => x.codeId === intoId).map(x => `${x.sourceId}:${x.start}:${x.end}:${x.coder}`));
  let moved = 0;
  for (const segment of project.codings.filter(x => x.codeId === fromId)) {
    const key = `${segment.sourceId}:${segment.start}:${segment.end}:${segment.coder}`;
    if (keys.has(key)) continue;
    keys.add(key); segment.codeId = intoId; moved++;
  }
  project.codings = project.codings.filter(x => x.codeId !== fromId);
  project.codes = project.codes.filter(c => c.id !== fromId).map(c => (c.parentId === fromId ? { ...c, parentId: null } : c));
  touch(project);
  return { moved };
}

export function addCoder(project, name) {
  const label = clean(name, 60);
  if (!label) throw fail('Give the coder a name.');
  if (project.coders.length >= LIMITS.coders) throw fail(`A project can have at most ${LIMITS.coders} coders.`);
  if (project.coders.some(c => c.toLowerCase() === label.toLowerCase())) throw fail('That coder is already in the project.');
  project.coders.push(label); touch(project);
  return label;
}

export function addSources(project, items) {
  if (!Array.isArray(items) || !items.length) throw fail('Choose something to code.');
  let total = project.sources.reduce((sum, s) => sum + s.text.length, 0);
  const added = [], seen = new Set(project.sources.map(s => `${s.kind}:${s.ref}`));
  for (const item of items) {
    const kind = SOURCE_KINDS.includes(item?.kind) ? item.kind : 'other';
    const text = String(item?.text ?? '').replace(/\r\n?/g, '\n');
    if (!text.trim()) continue;
    const ref = clean(item.ref, 200) || randomUUID();
    if (seen.has(`${kind}:${ref}`)) continue;
    if (project.sources.length + added.length >= LIMITS.sources) throw fail(`A project can hold at most ${LIMITS.sources} sources.`);
    if (text.length > LIMITS.sourceChars) throw fail(`“${clean(item.label, 60)}” is longer than ${LIMITS.sourceChars} characters. Split it into parts.`);
    total += text.length;
    if (total > LIMITS.totalChars) throw fail('This project holds too much text. Start a second project.');
    seen.add(`${kind}:${ref}`);
    added.push({ id: randomUUID(), kind, ref, label: clean(item.label, 200) || 'Untitled source', text, addedAt: new Date().toISOString() });
  }
  if (!added.length) throw fail('Nothing new to add. Those items are already in the project or are empty.');
  project.sources.push(...added); touch(project);
  return added;
}

export function removeSource(project, id) {
  if (!project.sources.some(s => s.id === id)) throw fail('Source not found.', 404);
  project.sources = project.sources.filter(s => s.id !== id);
  project.codings = project.codings.filter(x => x.sourceId !== id);
  touch(project);
}

export function addSegment(project, { sourceId, start, end, codeId, coder, note = '' }) {
  const source = project.sources.find(s => s.id === sourceId);
  if (!source) throw fail('Source not found.', 404);
  if (!project.codes.some(c => c.id === codeId)) throw fail('Choose a code from the codebook.');
  if (!project.coders.includes(coder)) throw fail('Choose a coder from the project.');
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > source.text.length || start >= end) throw fail('Select some text to code.');
  if (!source.text.slice(start, end).trim()) throw fail('Select some text to code, not only spaces.');
  if (project.codings.length >= LIMITS.codings) throw fail('This project has reached its limit of coded segments.');
  if (project.codings.some(x => x.sourceId === sourceId && x.start === start && x.end === end && x.codeId === codeId && x.coder === coder)) throw fail('That passage already has this code from this coder.');
  const segment = { id: randomUUID(), sourceId, start, end, quote: source.text.slice(start, end), codeId, coder, note: clean(note, 500), createdAt: new Date().toISOString() };
  project.codings.push(segment); touch(project);
  return segment;
}

export function removeSegment(project, id) {
  if (!project.codings.some(x => x.id === id)) throw fail('Coded segment not found.', 404);
  project.codings = project.codings.filter(x => x.id !== id);
  touch(project);
}

export function frequencies(project) {
  return project.codes.map(code => {
    const own = project.codings.filter(x => x.codeId === code.id);
    return { codeId: code.id, name: code.name, parentId: code.parentId, segments: own.length, sources: new Set(own.map(x => x.sourceId)).size, coders: [...new Set(own.map(x => x.coder))].sort() };
  });
}

function round(value, places = 4) { return value == null ? null : Math.round(value * 10 ** places) / 10 ** places; }

// Agreement between two coders, counted character by character over sources that both coders coded.
// Per code: percent agreement, Dice overlap of the coded text, and Cohen's kappa (null when undefined).
// Counting characters means long uncoded stretches raise percent agreement, so read kappa and Dice first.
export function agreement(project, coderA, coderB) {
  if (!project.coders.includes(coderA) || !project.coders.includes(coderB)) throw fail('Choose two coders from the project.');
  if (coderA === coderB) throw fail('Choose two different coders.');
  const shared = project.sources.filter(s => project.codings.some(x => x.sourceId === s.id && x.coder === coderA) && project.codings.some(x => x.sourceId === s.id && x.coder === coderB));
  const empty = { coderA, coderB, sources: shared.length, characters: 0, codes: [], overall: null };
  if (!shared.length) return empty;
  const perCode = new Map(project.codes.map(c => [c.id, { a11: 0, a10: 0, a01: 0, a00: 0 }]));
  let characters = 0;
  for (const source of shared) {
    const length = source.text.length; characters += length;
    for (const code of project.codes) {
      const mark = coder => { const flags = new Uint8Array(length); for (const x of project.codings) if (x.sourceId === source.id && x.coder === coder && x.codeId === code.id) flags.fill(1, x.start, x.end); return flags; };
      const a = mark(coderA), b = mark(coderB), cell = perCode.get(code.id);
      for (let i = 0; i < length; i++) { if (a[i] && b[i]) cell.a11++; else if (a[i]) cell.a10++; else if (b[i]) cell.a01++; else cell.a00++; }
    }
  }
  const stats = cell => {
    const n = cell.a11 + cell.a10 + cell.a01 + cell.a00;
    if (!n) return { percentAgreement: null, dice: null, kappa: null };
    const po = (cell.a11 + cell.a00) / n, pA = (cell.a11 + cell.a10) / n, pB = (cell.a11 + cell.a01) / n, pe = pA * pB + (1 - pA) * (1 - pB);
    const denominator = 2 * cell.a11 + cell.a10 + cell.a01;
    return { percentAgreement: round(po), dice: denominator ? round(2 * cell.a11 / denominator) : null, kappa: pe >= 1 ? null : round((po - pe) / (1 - pe)) };
  };
  const codes = project.codes.filter(c => { const k = perCode.get(c.id); return k.a11 + k.a10 + k.a01 > 0; }).map(c => ({ codeId: c.id, name: c.name, ...stats(perCode.get(c.id)), codedByA: perCode.get(c.id).a11 + perCode.get(c.id).a10, codedByB: perCode.get(c.id).a11 + perCode.get(c.id).a01 }));
  const pooled = { a11: 0, a10: 0, a01: 0, a00: 0 };
  for (const c of codes) { const k = perCode.get(c.codeId); pooled.a11 += k.a11; pooled.a10 += k.a10; pooled.a01 += k.a01; pooled.a00 += k.a00; }
  return { ...empty, characters, codes, overall: codes.length ? stats(pooled) : null };
}

export function interpretKappa(kappa) {
  if (kappa == null) return 'not defined';
  if (kappa < 0) return 'worse than chance';
  if (kappa <= 0.2) return 'slight';
  if (kappa <= 0.4) return 'fair';
  if (kappa <= 0.6) return 'moderate';
  if (kappa <= 0.8) return 'substantial';
  return 'almost perfect';
}

const cell = value => { const text = String(value ?? ''); return '"' + (/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"'; };
const csv = rows => '﻿' + rows.map(row => row.map(cell).join(',')).join('\r\n');

export function codebookExport(project) {
  const parent = id => project.codes.find(c => c.id === id)?.name ?? '';
  const counts = new Map(frequencies(project).map(f => [f.codeId, f]));
  return csv([['Code', 'Parent code', 'Definition', 'Example', 'Segments', 'Sources'], ...project.codes.map(c => [c.name, parent(c.parentId), c.description, c.example, counts.get(c.id).segments, counts.get(c.id).sources])]);
}
export function segmentsExport(project) {
  const code = id => project.codes.find(c => c.id === id)?.name ?? '', source = id => project.sources.find(s => s.id === id);
  return csv([['Source', 'Source type', 'Source reference', 'Code', 'Coder', 'Start', 'End', 'Passage', 'Note'], ...project.codings.map(x => [source(x.sourceId)?.label, source(x.sourceId)?.kind, source(x.sourceId)?.ref, code(x.codeId), x.coder, x.start, x.end, x.quote, x.note])]);
}
// One row per source and coder, one 0/1 column per code, ready for statistical software.
export function matrixExport(project) {
  const names = project.codes.map(c => c.name);
  const rows = [['Source', 'Source type', 'Coder', ...names]];
  for (const source of project.sources) for (const coder of project.coders) {
    const own = project.codings.filter(x => x.sourceId === source.id && x.coder === coder);
    if (own.length) rows.push([source.label, source.kind, coder, ...project.codes.map(c => (own.some(x => x.codeId === c.id) ? 1 : 0))]);
  }
  return csv(rows);
}
