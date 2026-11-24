// Pulls submissions from the Tally API and shapes them like webhook payloads so one import path serves both.
const API = 'https://api.tally.so';
const CHOICE = new Set(['MULTIPLE_CHOICE', 'DROPDOWN', 'CHECKBOXES', 'MULTI_SELECT']);
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

export async function fetchSubmissionPage({ formId, apiKey, page = 1, limit = 50, fetchImpl = fetch }) {
  if (!apiKey) throw fail('Add a Tally API key to Vercel as TALLY_API_KEY, then try again. Create one in Tally under Settings, API keys.', 503);
  if (!/^[A-Za-z0-9]{3,30}$/.test(String(formId ?? ''))) throw fail('Enter the Tally form ID (the code in the form link, for example o9e2G1).');
  const url = `${API}/forms/${encodeURIComponent(formId)}/submissions?filter=completed&page=${Number(page)}&limit=${Number(limit)}`;
  let response;
  try { response = await fetchImpl(url, { headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }, signal: AbortSignal.timeout(20000), cache: 'no-store' }); }
  catch { throw fail('Tally did not respond. Try again in a moment.', 502); }
  if (response.status === 401 || response.status === 403) throw fail('Tally rejected the API key. Check TALLY_API_KEY in Vercel.', 502);
  if (response.status === 404) throw fail('Tally could not find that form. Check the form ID and that the key belongs to the same account.', 404);
  if (response.status === 429) throw fail('Tally is limiting requests. Wait a minute and sync again.', 429);
  if (!response.ok) throw fail('Tally could not return the submissions.', 502);
  const body = await response.json().catch(() => null);
  if (!body || !Array.isArray(body.submissions) || !Array.isArray(body.questions)) throw fail('Tally returned an unexpected response.', 502);
  return { questions: body.questions, submissions: body.submissions, hasMore: Boolean(body.hasMore), page: Number(body.page ?? page) };
}

const optionFields = question => (question.fields ?? []).filter(f => /_OPTION$|^CHECKBOX$/.test(String(f?.type)) && String(f.title ?? '').trim());
function matrixText(question, answer) {
  const rows = new Map((question.fields ?? []).filter(f => f.type === 'MATRIX_ROW').map(f => [f.uuid, f.title])), columns = new Map((question.fields ?? []).filter(f => f.type === 'MATRIX_COLUMN').map(f => [f.uuid, f.title]));
  return Object.entries(answer).map(([row, picked]) => `${rows.get(row) ?? row}: ${(Array.isArray(picked) ? picked : [picked]).map(v => columns.get(v) ?? v).join(', ')}`).join('; ');
}

// One webhook-style field per question of the form, with that submission's answer.
export function fieldsFor(questions, submission) {
  const answers = new Map((submission.responses ?? []).map(r => [r.questionId, r.answer]));
  const fields = [];
  for (const q of questions) {
    if (q.isDeleted || !q.id) continue;
    const type = String(q.type ?? ''), label = String(q.title ?? q.label ?? '').trim() || null, raw = answers.get(q.id) ?? null;
    const field = { key: `question_${q.id}`, label, type, value: null };
    if (CHOICE.has(type)) {
      field.options = optionFields(q).map(f => ({ id: f.uuid, text: String(f.title) }));
      const picked = raw == null ? [] : (Array.isArray(raw) ? raw : [raw]).map(String);
      // Without option definitions, learn the options from the answers themselves.
      for (const text of picked) if (!field.options.some(o => o.id === text || o.text === text)) field.options.push({ id: text, text });
      field.value = picked.length ? picked : null;
    } else if (type === 'MATRIX' && raw && typeof raw === 'object') field.value = matrixText(q, raw);
    else if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) field.value = JSON.stringify(raw);
    else if (Array.isArray(raw)) field.value = raw.map(String).join('; ') || null;
    else field.value = raw === '' ? null : raw;
    fields.push(field);
  }
  return fields;
}

export function payloadFor({ formId, formName, questions, submission }) {
  return { eventType: 'FORM_RESPONSE', createdAt: submission.submittedAt, data: { responseId: submission.id, submissionId: submission.id, formId, formName, createdAt: submission.submittedAt, fields: fieldsFor(questions, submission) } };
}
