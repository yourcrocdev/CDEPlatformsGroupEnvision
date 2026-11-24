import { validateStudy } from './engine.js';
import { TYPE_NAMES, isFreeEntry } from './question-types.js';

const newId = () => (globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random().toString(16).slice(2)).replaceAll('-', '').slice(0, 12).toLowerCase();
const REFUSAL = { code: 97, label: 'Prefer not to say' };

function question(code, text, type, extra = {}) {
  const options = isFreeEntry(type) ? [] : (extra.options ?? []);
  return { code, type, text, instruction: extra.instruction ?? '', sensitive: !!extra.sensitive, privateMode: !!extra.privateMode, required: !!extra.required, allowRefusal: extra.allowRefusal ?? false, options: extra.refusal && !isFreeEntry(type) ? [...options, REFUSAL] : options, routing: extra.routing ?? null, ...(extra.min != null ? { min: extra.min } : {}), ...(extra.max != null ? { max: extra.max } : {}), ...(extra.endsInterviewUnless != null ? { endsInterviewUnless: extra.endsInterviewUnless } : {}) };
}
const yesNo = [{ code: 1, label: 'Yes' }, { code: 2, label: 'No' }];
const agree = ['Strongly disagree', 'Disagree', 'Neither agree nor disagree', 'Agree', 'Strongly agree'].map((label, i) => ({ code: i + 1, label }));

export const TEMPLATES = [
  { id: 'blank', title: 'Blank questionnaire', description: 'One section with one question.', sections: () => [{ id: 'main', title: 'Questions', questions: [question('Q01', 'Your first question', 'single', { options: [{ code: 1, label: 'Option 1' }, { code: 2, label: 'Option 2' }], refusal: true, allowRefusal: true })] }] },
  { id: 'consent-screener', title: 'Consent and eligibility screener', description: 'Consent that ends the interview if declined, then age and eligibility checks.', sections: () => [{ id: 'consent', title: 'Consent', questions: [
    question('CONSENT', 'Do you agree to take part in this study?', 'single', { options: [{ code: 1, label: 'I agree' }, { code: 2, label: 'I do not agree' }], required: true, endsInterviewUnless: 1, instruction: 'Read the information sheet aloud first.' }),
    question('AGE', 'How old are you?', 'number', { required: true, min: 18, max: 120, instruction: 'Record age in whole years.' }),
    question('RESIDENT', 'Do you live in the study area?', 'single', { options: yesNo, required: true })] }] },
  { id: 'satisfaction', title: 'Satisfaction survey', description: 'Rating statements, a likelihood scale and open comments.', sections: () => [{ id: 'ratings', title: 'Ratings', questions: [
    question('SAT01', 'Overall, I am satisfied with the service.', 'scale', { options: agree, required: true }),
    question('SAT02', 'The service was easy to use.', 'scale', { options: agree, required: true }),
    question('SAT03', 'How likely are you to recommend us?', 'scale', { options: Array.from({ length: 11 }, (_, i) => ({ code: i, label: String(i) })), required: true, instruction: '0 means not at all likely, 10 means extremely likely.' }),
    question('SAT04', 'What could we improve?', 'text', { allowRefusal: true })] }] },
  { id: 'demographics', title: 'Demographics', description: 'Age, gender, education and employment with a prefer-not-to-say option.', sections: () => [{ id: 'demographics', title: 'About you', questions: [
    question('DEM_AGE', 'What is your age in years?', 'number', { min: 0, max: 120, allowRefusal: true }),
    question('DEM_GENDER', 'Which best describes your gender?', 'single', { options: [{ code: 1, label: 'Woman' }, { code: 2, label: 'Man' }, { code: 3, label: 'Non-binary' }, { code: 4, label: 'Another description' }], refusal: true, allowRefusal: true }),
    question('DEM_EDU', 'What is your highest level of education?', 'single', { options: [{ code: 1, label: 'Primary' }, { code: 2, label: 'Secondary' }, { code: 3, label: 'Post-secondary' }, { code: 4, label: 'Degree or higher' }], refusal: true, allowRefusal: true }),
    question('DEM_JOB', 'Which of these describe your work? Select all that apply.', 'multi', { options: [{ code: 1, label: 'Employed' }, { code: 2, label: 'Self-employed' }, { code: 3, label: 'Student' }, { code: 4, label: 'Unemployed' }, { code: 5, label: 'Retired' }], refusal: true, allowRefusal: true })] }] },
  { id: 'interview-guide', title: 'Qualitative interview guide', description: 'Open questions for interviews you will code afterwards.', sections: () => [{ id: 'guide', title: 'Interview guide', questions: [
    question('OPEN01', 'Tell me about your experience of this topic.', 'text', { instruction: 'Probe for examples and feelings.' }),
    question('OPEN02', 'What helped, and what made it harder?', 'text'),
    question('OPEN03', 'Is there anything else you would like to add?', 'text', { allowRefusal: true })] }] }
];

export function studyFromTemplate(templateId, title) {
  const template = TEMPLATES.find(item => item.id === templateId);
  if (!template) throw new Error('Choose a template.');
  const study = { version: '0.1.0', id: 'study-' + newId(), title: String(title || template.title).trim().slice(0, 200) || template.title, description: template.description, sections: template.sections(), basedOnTemplate: template.id };
  const errors = validateStudy(study);
  if (errors.length) throw new Error(errors[0]);
  return study;
}

export function bumpVersion(version, level = 'minor') {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version));
  const [major, minor, patch] = match ? match.slice(1).map(Number) : [0, 1, 0];
  return level === 'major' ? `${major + 1}.0.0` : level === 'patch' ? `${major}.${minor}.${patch + 1}` : `${major}.${minor + 1}.0`;
}

// A new, separate study that remembers where it came from; the original is untouched.
export function newVersionOf(study, level = 'minor') {
  const copy = structuredClone(study);
  copy.basedOn = { id: study.id, version: study.version, title: study.title };
  copy.id = 'study-' + newId();
  copy.version = bumpVersion(study.version, level);
  return copy;
}

export function parseCSV(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  const source = String(text).replace(/^﻿/, '');
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) { if (c === '"') { if (source[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && source[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(v => v.trim() !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  if (quoted) throw new Error('The file has an opening quote that is never closed.');
  row.push(cell); if (row.some(v => v.trim() !== '')) rows.push(row);
  return rows;
}

const TYPE_ALIASES = { single: 'single', radio: 'single', 'single choice': 'single', multi: 'multi', checkbox: 'multi', 'multiple choice': 'multi', scale: 'scale', rating: 'scale', 'rating scale': 'scale', text: 'text', open: 'text', 'free text': 'text', number: 'number', numeric: 'number', date: 'date' };
const truthy = value => /^(1|true|yes|y|required)$/i.test(String(value ?? '').trim());
const header = name => String(name).trim().toLowerCase().replace(/[^a-z]+/g, ' ').trim();

// Columns (any order, case-insensitive): section, code, question, type, options, required, note.
// options look like "1=Strongly disagree; 2=Disagree; 5=Strongly agree". Plain labels are numbered from 1.
export function studyFromCSV(text, title = 'Imported questionnaire') {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error('The file needs a header row and at least one question.');
  if (rows.length > 2001) throw new Error('Import at most 2000 questions at a time.');
  const columns = rows[0].map(header), at = names => columns.findIndex(c => names.includes(c));
  const index = { section: at(['section', 'part']), code: at(['code', 'variable', 'variable code', 'id']), text: at(['question', 'question text', 'text', 'wording']), type: at(['type', 'question type', 'answer type']), options: at(['options', 'answers', 'answer options', 'choices']), required: at(['required', 'mandatory']), note: at(['note', 'instruction', 'interviewer note']) };
  if (index.text < 0) throw new Error('Add a "question" column to the first row.');
  const sections = new Map(), used = new Set(), problems = [];
  rows.slice(1).forEach((cells, n) => {
    const line = n + 2, get = key => (index[key] >= 0 ? String(cells[index[key]] ?? '').trim() : '');
    const wording = get('text');
    if (!wording) { problems.push(`Row ${line}: the question is empty.`); return; }
    const type = TYPE_ALIASES[get('type').toLowerCase()] ?? (get('type') ? null : (get('options') ? 'single' : 'text'));
    if (!type || !TYPE_NAMES.includes(type)) { problems.push(`Row ${line}: the type "${get('type')}" is not recognised.`); return; }
    let code = get('code').toUpperCase().replace(/[^A-Z0-9_]+/g, '_').replace(/^[^A-Z]+/, 'Q$&').replace(/^_+|_+$/g, '');
    if (!code) code = 'Q' + String(used.size + 1).padStart(2, '0');
    let unique = code, copy = 2; while (used.has(unique)) unique = code + '_' + copy++; code = unique; used.add(code);
    const options = [];
    if (!isFreeEntry(type)) {
      const seen = new Set();
      get('options').split(/[;\n|]+/).map(item => item.trim()).filter(Boolean).forEach((item, i) => {
        const match = /^(-?\d+)\s*[=:]\s*(.+)$/.exec(item), optionCode = match ? Number(match[1]) : i + 1, label = (match ? match[2] : item).trim();
        if (seen.has(optionCode)) problems.push(`Row ${line}: answer code ${optionCode} is used twice.`); seen.add(optionCode); options.push({ code: optionCode, label });
      });
      if (!options.length) problems.push(`Row ${line}: ${code} needs answer options.`);
    }
    const sectionTitle = get('section') || 'Questions';
    if (!sections.has(sectionTitle)) sections.set(sectionTitle, { id: 'section-' + (sections.size + 1), title: sectionTitle, questions: [] });
    sections.get(sectionTitle).questions.push({ code, type, text: wording, instruction: get('note'), sensitive: false, privateMode: false, required: truthy(get('required')), allowRefusal: false, options, routing: null });
  });
  if (problems.length) throw new Error(problems.slice(0, 5).join(' ') + (problems.length > 5 ? ` (and ${problems.length - 5} more)` : ''));
  const study = { version: '0.1.0', id: 'study-' + newId(), title, description: 'Imported from a spreadsheet.', sections: [...sections.values()] };
  const errors = validateStudy(study);
  if (errors.length) throw new Error(errors[0]);
  return study;
}
