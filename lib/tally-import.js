// Turns a Tally webhook submission into an Envision interview record.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cleanFreeAnswer, isFreeEntry } from '../epq-survey-studio/src/question-types.js';
import { responseRecord } from '../epq-survey-studio/src/engine.js';

const norm = value => String(value ?? '').toLowerCase().replace(/\*+$/, '').replace(/\s+/g, ' ').trim();

export function verifySignature(rawBody, header, secret) {
  if (!secret || typeof header !== 'string' || !header) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('base64'), given = Buffer.from(header.trim()), want = Buffer.from(expected);
  return given.length === want.length && timingSafeEqual(given, want);
}
// The same Tally response always gets the same interview id, so retries never create duplicates.
export function interviewId(formId, responseId) {
  const hex = createHash('sha256').update(`tally:${formId}:${responseId}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${'89ab'[parseInt(hex[16], 16) % 4]}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function findQuestion(study, label, key) {
  const questions = study.sections.flatMap(s => s.questions);
  if (key) { const byKey = questions.find(q => q.sourceRef === key); if (byKey) return byKey; }
  const wanted = norm(label); if (!wanted) return null;
  return questions.find(q => norm(q.code) === wanted) ?? questions.find(q => q.sourceRef && norm(q.sourceRef) === wanted) ?? questions.find(q => norm(q.text) === wanted) ?? null;
}
function selectedLabels(field) {
  const value = field.value, options = Array.isArray(field.options) ? field.options : [];
  const lookup = id => options.find(o => o.id === id)?.text ?? id;
  if (Array.isArray(value)) return value.map(lookup).map(String);
  if (value == null || value === '') return [];
  return [String(lookup(value))];
}
function optionCode(question, label) {
  const wanted = norm(label);
  return question.options.find(o => norm(o.label) === wanted)?.code ?? question.options.find(o => norm(o.code) === wanted)?.code;
}

export function mapSubmission(study, fields) {
  const answers = {}, warnings = [], picked = new Map();
  for (const field of Array.isArray(fields) ? fields : []) {
    if (SKIP_TYPES.has(field?.type)) continue;
    const label = String(field?.label ?? '').slice(0, 300);
    // Tally can send one true/false field per checkbox, labelled "Question (Option)".
    if (typeof field?.value === 'boolean') {
      const match = /^(.*)\s\(([^()]*)\)\s*$/.exec(label), question = match && findQuestion(study, match[1]);
      if (question?.type === 'multi') { const set = picked.get(question.code) ?? new Set(); if (field.value) { const code = optionCode(question, match[2]); if (code == null) warnings.push(`“${match[2]}” is not an answer option of ${question.code}.`); else set.add(String(code)); } picked.set(question.code, set); }
      else warnings.push(`No question matches “${label}”.`);
      continue;
    }
    const question = findQuestion(study, label, field?.key);
    if (!question) { if (field?.value != null && field.value !== '') warnings.push(`No question matches “${label}”.`); continue; }
    if (field.value == null || field.value === '' || (Array.isArray(field.value) && !field.value.length)) continue;
    try {
      if (isFreeEntry(question.type)) {
        const raw = Array.isArray(field.value) ? (field.value.some(v => v && typeof v === 'object') ? JSON.stringify(field.value) : selectedLabels(field).join('; ')) : typeof field.value === 'object' ? JSON.stringify(field.value) : String(field.value);
        answers[question.code] = cleanFreeAnswer(question, question.type === 'date' ? raw.slice(0, 10) : raw);
      } else {
        const labels = field.type === 'LINEAR_SCALE' || field.type === 'RATING' || typeof field.value === 'number' ? [String(field.value)] : selectedLabels(field);
        const codes = labels.map(l => ({ l, code: optionCode(question, l) }));
        const bad = codes.find(c => c.code == null);
        if (bad) { warnings.push(`“${bad.l}” is not an answer option of ${question.code}.`); continue; }
        if (question.type === 'multi') answers[question.code] = codes.map(c => String(c.code));
        else { if (codes.length > 1) warnings.push(`${question.code} is single choice but ${codes.length} answers were sent; the first was kept.`); answers[question.code] = String(codes[0].code); }
      }
    } catch (error) { warnings.push(`${question.code}: ${error.message}`); }
  }
  for (const [code, set] of picked) if (set.size) answers[code] = [...set];
  return { answers, warnings: warnings.slice(0, 20) };
}

export function recordFromPayload(connection, payload) {
  if (payload?.eventType !== 'FORM_RESPONSE' || !payload.data) throw Object.assign(new Error('Unsupported Tally event.'), { status: 202 });
  const data = payload.data, responseId = String(data.responseId ?? data.submissionId ?? '').slice(0, 120), formId = String(data.formId ?? '').slice(0, 60);
  if (!responseId || !formId) throw Object.assign(new Error('The Tally payload has no response or form ID.'), { status: 400 });
  const completedAt = [data.createdAt, payload.createdAt].find(v => typeof v === 'string' && Number.isFinite(Date.parse(v))) ?? new Date(0).toISOString();
  const { answers, warnings } = mapSubmission(connection.study, data.fields);
  const id = interviewId(formId, responseId);
  return { id, participantCode: 'T-' + id.slice(0, 6).toUpperCase(), startedAt: completedAt, completedAt, status: 'completed', isTest: false, study: connection.study, answers: responseRecord(connection.study, answers), source: 'tally', tally: { connectionId: connection.id, formId, formName: String(data.formName ?? '').slice(0, 200), responseId, warnings } };
}

// ---- Building a questionnaire from the Tally form itself --------------------------------------
const SKIP_TYPES = new Set(['HIDDEN_FIELDS', 'FILE_UPLOAD', 'SIGNATURE', 'PAYMENT', 'CAPTCHA']);
const NUMBER_TYPES = new Set(['INPUT_NUMBER', 'LINEAR_SCALE', 'RATING']);
function kindOf(field) {
  if (!field || typeof field.key !== 'string' || typeof field.value === 'boolean' || SKIP_TYPES.has(field.type)) return null;
  const hasOptions = Array.isArray(field.options) && field.options.length > 0;
  if ((field.type === 'MULTIPLE_CHOICE' || field.type === 'DROPDOWN') && hasOptions) return 'single';
  if ((field.type === 'CHECKBOXES' || field.type === 'MULTI_SELECT') && hasOptions) return 'multi';
  if (NUMBER_TYPES.has(field.type)) return 'number';
  if (field.type === 'INPUT_DATE') return 'date';
  return 'text';
}
const newStudyId = () => 'study-' + createHash('sha256').update(String(Math.random()) + Date.now()).digest('hex').slice(0, 12);
function addOptions(question, field) {
  const known = new Set(question.options.map(o => norm(o.label)));
  let next = question.options.reduce((max, o) => Math.max(max, Number(o.code)), 0) + 1, changed = false;
  for (const option of field.options ?? []) {
    const label = String(option?.text ?? '').trim().slice(0, 300);
    if (!label || known.has(norm(label)) || question.options.length >= 200) continue;
    known.add(norm(label)); question.options.push({ code: next++, label }); changed = true;
  }
  return changed;
}
// Adds a question for every new Tally field, and any new answer options, without touching existing codes.
export function extendStudy(study, fields) {
  const next = structuredClone(study), questions = next.sections.flatMap(s => s.questions);
  let changed = false;
  for (const field of Array.isArray(fields) ? fields : []) {
    const kind = kindOf(field);
    if (!kind) continue;
    const label = String(field.label ?? '').replace(/\s+/g, ' ').trim().slice(0, 500) || `Question ${questions.length + 1}`;
    let question = questions.find(q => q.sourceRef === field.key);
    if (!question) {
      if (questions.length >= 500) continue;
      question = { code: 'Q' + String(questions.length + 1).padStart(2, '0'), type: kind, text: label, instruction: '', sensitive: false, privateMode: false, required: false, allowRefusal: false, options: [], routing: null, sourceRef: field.key };
      next.sections[0].questions.push(question); questions.push(question); changed = true;
    }
    if ((question.type === 'single' || question.type === 'multi') && addOptions(question, field)) changed = true;
  }
  return { study: next, changed };
}
export function studyFromFields(fields, title) {
  const name = String(title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || 'Tally form';
  const base = { version: '1.0.0', id: newStudyId(), title: name, description: 'Built automatically from a Tally form.', sections: [{ id: 'tally', title: 'Questions', questions: [] }], builtFromTally: true };
  const { study } = extendStudy(base, fields);
  if (!study.sections[0].questions.length) throw Object.assign(new Error('The Tally submission has no questions to build from.'), { status: 400 });
  return study;
}
