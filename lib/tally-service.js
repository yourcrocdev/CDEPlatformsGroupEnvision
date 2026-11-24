import { createHash, randomBytes } from 'node:crypto';
import { fetchSubmissionPage, payloadFor, fieldsFor } from './tally-api.js';
import { verifySignature, recordFromPayload, studyFromFields, extendStudy } from './tally-import.js';
import { saveInterview } from './workspace-store.js';
import { validateDraft, validateInterview } from './cloud-schema.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const hash = value => createHash('sha256').update(value).digest('hex');
const paths = { list: owner => `owners/${owner}/tally/connections.json`, token: digest => `tally/tokens/${digest}.json` };
const MAX_CONNECTIONS = 20;
const isConflict = error => /precondition|etag|already exists/i.test(`${error?.name} ${error?.message}`);
const pub = c => ({ id: c.id, name: c.name, studyTitle: c.study?.title ?? null, studyVersion: c.study?.version ?? null, questions: c.study ? c.study.sections.flatMap(s => s.questions).length : 0, autoBuild: Boolean(c.autoBuild), formId: c.formId, formName: c.formName ?? null, createdAt: c.createdAt, received: c.received, lastReceivedAt: c.lastReceivedAt, lastWarnings: c.lastWarnings, lastError: c.lastError });

async function change(io, owner, work) {
  for (let i = 0; i < 6; i++) {
    const saved = await io.read(paths.list(owner)), list = structuredClone(saved?.document.connections ?? []), result = await work(list);
    try { await io.write(paths.list(owner), { connections: list }, saved?.revision); return result; } catch (error) { if (!isConflict(error)) throw error; }
  }
  throw fail('Another change was saved at the same time. Please try again.', 409);
}

export async function listConnections(io, owner) { return ((await io.read(paths.list(owner)))?.document.connections ?? []).map(pub); }

// The URL token and signing secret are returned once; only a hash of the token is kept for lookup.
export async function createConnection(io, { owner, name, study, build = false }) {
  const label = String(name ?? '').trim().slice(0, 100);
  if (!label) throw fail('Give the connection a name.');
  if (!build) { try { validateDraft(study); } catch { throw fail('The current questionnaire is not valid. Fix it before connecting Tally.'); } }
  const token = randomBytes(24).toString('base64url'), secret = randomBytes(32).toString('base64url'), id = randomBytes(8).toString('hex');
  const connection = { id, name: label, study: build ? null : structuredClone(study), autoBuild: Boolean(build), tokenHash: hash(token), secret, formId: null, formName: null, createdAt: new Date().toISOString(), received: 0, lastReceivedAt: null, lastWarnings: 0, lastError: null };
  await change(io, owner, async list => { if (list.length >= MAX_CONNECTIONS) throw fail(`You can have at most ${MAX_CONNECTIONS} Tally connections.`); list.push(connection); });
  await io.write(paths.token(connection.tokenHash), { owner, connectionId: id });
  return { connection: pub(connection), token, secret };
}

export async function deleteConnection(io, owner, id) {
  let removed;
  await change(io, owner, async list => { const at = list.findIndex(c => c.id === id); if (at < 0) throw fail('Connection not found.', 404); [removed] = list.splice(at, 1); });
  const saved = await io.read(paths.token(removed.tokenHash));
  await io.write(paths.token(removed.tokenHash), { revoked: true }, saved?.revision);
}

// Forget the questionnaire built from Tally so the next submission rebuilds it (for example for a different form).
export async function resetConnection(io, owner, id) {
  await change(io, owner, async list => { const c = list.find(x => x.id === id); if (!c) throw fail('Connection not found.', 404); c.study = null; c.autoBuild = true; c.formId = null; c.formName = null; c.lastError = null; });
}

// Tally resends and edited submissions replace the earlier Tally import of the same response.
async function storeRecord(io, owner, record) {
  const path = `owners/${owner}/interviews/${record.id}.json`, existing = await io.read(path);
  if (existing?.document.source === 'tally') {
    try { validateInterview(record); } catch (error) { throw fail(error.message); }
    const payloadHash = createHash('sha256').update(JSON.stringify(record)).digest('hex');
    if (existing.document.payloadHash === payloadHash) return { id: record.id, outcome: 'unchanged' };
    await io.write(path, { ...record, payloadHash, savedAt: existing.document.savedAt }, existing.revision);
    return { id: record.id, outcome: 'updated' };
  }
  await saveInterview(io.read, io.write, path, record);
  return { id: record.id, outcome: 'new' };
}

// Pulls one page of completed submissions from Tally and imports them, replacing earlier Tally imports of the same response.
export async function syncPage(io, { owner, connectionId, formId, apiKey, page = 1, fetchImpl }) {
  const saved = await io.read(paths.list(owner)), found = saved?.document.connections.find(c => c.id === connectionId);
  if (!found) throw fail('Connection not found.', 404);
  const id = String(formId || found.formId || '');
  const data = await fetchSubmissionPage({ formId: id, apiKey, page, fetchImpl });
  const payloads = data.submissions.filter(s => s.isCompleted !== false).map(submission => payloadFor({ formId: id, formName: found.formName ?? '', questions: data.questions, submission }));
  let connection;
  await change(io, owner, async list => {
    const c = list.find(x => x.id === connectionId); if (!c) throw fail('Connection not found.', 404);
    if (c.formId && c.formId !== id) throw fail('This connection belongs to a different Tally form. Use Rebuild from Tally first.', 403);
    if (!c.autoBuild && !c.study) throw fail('This connection has no questionnaire.');
    if (c.autoBuild) { let study = c.study; for (const p of payloads.length ? payloads : [{ data: { fields: fieldsOnly(data.questions), formName: found.formName } }]) { const fields = p.data.fields; study = study ? extendStudy(study, fields).study : studyFromFields(fields, p.data.formName || found.name); } c.study = study; }
    c.formId = id; connection = c;
  });
  const counts = { new: 0, updated: 0, unchanged: 0, skipped: 0 };
  for (const payload of payloads) {
    let record; try { record = recordFromPayload(connection, payload); } catch { counts.skipped++; continue; }
    counts[(await storeRecord(io, owner, record)).outcome]++;
  }
  await change(io, owner, async list => { const c = list.find(x => x.id === connectionId); if (c) { c.received = Math.max(c.received, 0) + counts.new; c.lastReceivedAt = new Date().toISOString(); c.lastError = null; } });
  return { ...counts, hasMore: data.hasMore, nextPage: data.hasMore ? page + 1 : null, questions: connection.study.sections.flatMap(s => s.questions).length };
}
const fieldsOnly = questions => fieldsFor(questions, { responses: [] });

export async function receive(io, { token, rawBody, signature }) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,80}$/.test(token)) throw fail('Not found.', 404);
  const pointer = (await io.read(paths.token(hash(token))))?.document;
  if (!pointer || pointer.revoked) throw fail('Not found.', 404);
  const saved = await io.read(paths.list(pointer.owner)), connection = saved?.document.connections.find(c => c.id === pointer.connectionId);
  if (!connection) throw fail('Not found.', 404);
  if (!verifySignature(rawBody, signature, connection.secret)) throw fail('Invalid signature.', 401);
  let payload; try { payload = JSON.parse(rawBody); } catch { throw fail('The request is not valid JSON.'); }
  const note = async patch => { try { await change(io, pointer.owner, async list => { const c = list.find(x => x.id === connection.id); if (c) Object.assign(c, patch(c)); }); } catch { /* statistics are best effort */ } };
  let record;
  try {
    if (connection.autoBuild && payload?.eventType === 'FORM_RESPONSE') {
      const fields = payload.data?.fields;
      await change(io, pointer.owner, async list => { const c = list.find(x => x.id === connection.id); if (!c) throw fail('Not found.', 404); const built = c.study ? extendStudy(c.study, fields) : { study: studyFromFields(fields, payload.data?.formName), changed: true }; c.study = built.study; connection.study = built.study; });
    }
    record = recordFromPayload(connection, payload);
  } catch (error) { if (error.status !== 202) await note(() => ({ lastError: error.message })); throw error; }
  if (connection.formId && connection.formId !== record.tally.formId) { await note(() => ({ lastError: 'A submission from a different Tally form was refused.' })); throw fail('This connection belongs to a different Tally form.', 403); }
  const result = await storeRecord(io, pointer.owner, record);
  await note(c => ({ formId: c.formId ?? record.tally.formId, formName: record.tally.formName || c.formName, received: c.received + 1, lastReceivedAt: new Date().toISOString(), lastWarnings: record.tally.warnings.length, lastError: null }));
  return { id: result.id, warnings: record.tally.warnings.length };
}
