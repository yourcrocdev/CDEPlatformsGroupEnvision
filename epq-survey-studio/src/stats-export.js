import { responseRecord } from './engine.js';
import { SPECIAL_CODES } from './questionnaire.js';
import { isFreeEntry } from './question-types.js';

// Wide, analysis-ready data: one row per completed interview, one numeric column per closed question,
// one 0/1 column per option of a multiple-choice question, with SPSS syntax, an R script and a dictionary.
const MISSING_CODES = [96, 97, 98, 99];
const SPECIAL_LABELS = { 96: 'Not applicable', 97: 'Prefer not to say', 98: "Don't know", 99: 'Missing' };
const TEXT_MARKERS = { 96: '[not applicable]', 97: '[prefer not to say]', 98: "[don't know]", 99: '[missing]' };
const safeSuffix = value => String(value).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'X';
const questionsOf = study => study.sections.flatMap(s => s.questions);
const clip = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function variables(study) {
  const out = [], used = new Set();
  const add = variable => { let name = variable.name, n = 2; while (used.has(name.toUpperCase())) name = variable.name + '_' + n++; used.add(name.toUpperCase()); out.push({ ...variable, name }); };
  for (const q of questionsOf(study)) {
    const label = clip(q.text, 200), options = q.options.filter(o => String(o.code) !== '97').map(o => ({ code: Number(o.code), label: String(o.label) })).filter(o => Number.isFinite(o.code));
    if (q.type === 'multi') for (const o of options) add({ name: `${q.code}_${safeSuffix(o.code)}`, question: q.code, kind: 'dummy', optionCode: o.code, label: `${label} [${clip(o.label, 80)}]`, values: [{ code: 0, label: 'Not selected' }, { code: 1, label: 'Selected' }] });
    else if (isFreeEntry(q.type) && q.type !== 'number') add({ name: q.code, question: q.code, kind: q.type === 'date' ? 'date' : 'text', label, values: [] });
    else add({ name: q.code, question: q.code, kind: q.type === 'number' ? 'number' : 'choice', label, values: options.filter(() => q.type !== 'number') });
  }
  return out;
}

// A reserved missing-data code (96 to 99) in a closed answer, whether stored as a number, a string or inside a list.
const specialOf = raw => { const hit = (Array.isArray(raw) ? raw : [raw]).find(x => x != null && String(x).trim() !== '' && MISSING_CODES.includes(Number(x))); return hit == null ? null : Number(hit); };
const cellText = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
const guardedText = value => (/^[=+@\-\t\r]/.test(value) ? "'" + value : value);

export function statsRows(study, records) {
  const vars = variables(study), rows = [], excluded = { otherVersion: 0, test: 0, noAnswers: 0 };
  for (const record of records) {
    if (record.isTest) { excluded.test++; continue; }
    if (record.status === 'declined' || !record.answers) { excluded.noAnswers++; continue; }
    if (record.study?.id !== study.id || record.study?.version !== study.version) { excluded.otherVersion++; continue; }
    const full = responseRecord(study, record.answers);
    const values = vars.map(v => {
      const raw = full[v.question];
      if (v.kind === 'text' || v.kind === 'date') return typeof raw === 'number' && MISSING_CODES.includes(raw) ? TEXT_MARKERS[raw] : raw == null ? '' : guardedText(String(raw));
      const special = specialOf(raw);
      if (special != null) return special;
      if (v.kind === 'dummy') return (Array.isArray(raw) ? raw : [raw]).map(String).includes(String(v.optionCode)) ? 1 : 0;
      const number = Number(raw);
      return raw == null || raw === '' || !Number.isFinite(number) ? SPECIAL_CODES.MISSING : number;
    });
    rows.push([record.participantCode ?? '', record.id, record.status, record.completedAt, record.study.version, ...values]);
  }
  return { rows, excluded, vars };
}

export function statsCSV(study, records) {
  const { rows, vars, excluded } = statsRows(study, records);
  const header = ['PARTICIPANT', 'SESSION_ID', 'STATUS', 'COMPLETED', 'STUDY_VERSION', ...vars.map(v => v.name)];
  const text = [header, ...rows].map(row => row.map((value, i) => (typeof value === 'number' ? String(value) : cellText(value))).join(',')).join('\r\n');
  return { csv: text, rows: rows.length, excluded, vars };
}

const spssLabel = value => "'" + String(value).replaceAll("'", "''").replace(/\s+/g, ' ').slice(0, 250) + "'";
export function spssSyntax(study, csvName) {
  const { vars } = { vars: variables(study) }, lines = [];
  const lengths = Object.fromEntries(vars.map(v => [v.name, v.kind === 'date' ? 24 : 2000]));
  lines.push(`* Statistical export for "${study.title}" version ${study.version}.`, '* Missing-value convention: 96 not applicable, 97 prefer not to say, 98 don\'t know, 99 missing.', '* Free-text and date answers use the markers [prefer not to say] etc. Date columns are read as text; the last step converts them.', '');
  lines.push(`GET DATA /TYPE=TXT /FILE='${csvName.replaceAll("'", "''")}' /ENCODING='UTF8' /DELIMITERS=',' /QUALIFIER='"' /ARRANGEMENT=DELIMITED /FIRSTCASE=2 /VARIABLES=`);
  const spec = [['PARTICIPANT', 'A64'], ['SESSION_ID', 'A40'], ['STATUS', 'A20'], ['COMPLETED', 'A30'], ['STUDY_VERSION', 'A20'], ...vars.map(v => [v.name, v.kind === 'text' || v.kind === 'date' ? `A${lengths[v.name]}` : 'F8.2'])];
  lines.push(...spec.map(([name, format]) => `  ${name} ${format}`), '.', 'CACHE.', 'EXECUTE.', '');
  lines.push('VARIABLE LABELS', ...vars.map(v => `  ${v.name} ${spssLabel(v.label)}`), '.', '');
  const labelled = vars.filter(v => v.kind === 'choice' || v.kind === 'dummy');
  if (labelled.length) lines.push('VALUE LABELS', labelled.map(v => `  ${v.name} ${[...v.values.map(o => `${o.code} ${spssLabel(o.label)}`), ...(v.kind === 'dummy' ? [] : MISSING_CODES.filter(c => !v.values.some(o => o.code === c)).map(c => `${c} ${spssLabel(SPECIAL_LABELS[c])}`))].join(' ')}`).join(' /\n') + '.', '');
  const numeric = vars.filter(v => v.kind === 'choice' || v.kind === 'dummy' || v.kind === 'number').map(v => v.name);
  if (numeric.length) lines.push('MISSING VALUES ' + numeric.map(n => `${n} (96 THRU 99)`).join(' ') + '.', '');
  for (const v of vars.filter(v => v.kind === 'date')) lines.push(`COMPUTE ${v.name}_DATE = NUMBER(${v.name}, SDATE10).`, `FORMATS ${v.name}_DATE (SDATE10).`);
  lines.push('EXECUTE.');
  return lines.join('\n');
}

const rString = value => '"' + String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s+/g, ' ') + '"';
export function rScript(study, csvName) {
  const vars = variables(study), lines = [];
  lines.push(`# Statistical export for "${String(study.title).replace(/\n/g, ' ')}" version ${study.version}.`, '# Codes 96 to 99 are missing values (96 not applicable, 97 prefer not to say, 98 don\'t know, 99 missing).', '', `data <- read.csv(${rString(csvName)}, fileEncoding = "UTF-8", stringsAsFactors = FALSE)`, 'missing_codes <- c(96, 97, 98, 99)', '');
  for (const v of vars) {
    if (v.kind === 'choice' || v.kind === 'dummy' || v.kind === 'number') lines.push(`data$${v.name}[data$${v.name} %in% missing_codes] <- NA`);
    if (v.kind === 'date') lines.push(`data$${v.name} <- suppressWarnings(as.Date(data$${v.name}, format = "%Y-%m-%d"))`);
    if (v.kind === 'choice' && v.values.length) lines.push(`data$${v.name} <- factor(data$${v.name}, levels = c(${v.values.map(o => o.code).join(', ')}), labels = c(${v.values.map(o => rString(o.label)).join(', ')}))`);
    if (v.kind === 'dummy') lines.push(`data$${v.name} <- factor(data$${v.name}, levels = c(0, 1), labels = c("Not selected", "Selected"))`);
  }
  lines.push('', '# Variable labels (use with Hmisc::label or as a lookup)', 'variable_labels <- c(', vars.map(v => `  ${v.name} = ${rString(v.label)}`).join(',\n'), ')', '');
  return lines.join('\n');
}

export function dictionaryCSV(study) {
  const cell = value => { const t = String(value ?? ''); return '"' + (/^[=+@\-\t\r]/.test(t) ? "'" + t : t).replaceAll('"', '""') + '"'; };
  const rows = [['Variable', 'Question', 'Kind', 'Label', 'Value', 'Value label']];
  for (const v of variables(study)) {
    const values = [...v.values, ...((v.kind === 'choice' || v.kind === 'number') ? MISSING_CODES.filter(c => !v.values.some(o => o.code === c)).map(c => ({ code: c, label: SPECIAL_LABELS[c] + ' (missing)' })) : [])];
    if (!values.length) rows.push([v.name, v.question, v.kind, v.label, '', '']);
    for (const o of values) rows.push([v.name, v.question, v.kind, v.label, o.code, o.label]);
  }
  return '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
