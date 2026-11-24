import { createHash, randomBytes } from 'node:crypto';
import { verifySignature, recordFromPayload } from './tally-import.js';
import { saveInterview } from './workspace-store.js';
import { validateDraft } from './cloud-schema.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const hash = value => createHash('sha256').update(value).digest('hex');
const paths = { list: owner => `owners/${owner}/tally/connections.json`, token: digest => `tally/tokens/${digest}.json` };
const MAX_CONNECTIONS = 20;
const isConflict = error => /precondition|etag|already exists/i.test(`${error?.name} ${error?.message}`);
const pub = c => ({ id: c.id, name: c.name, studyTitle: c.study.title, studyVersion: c.study.version, formId: c.formId, formName: c.formName ?? null, createdAt: c.createdAt, received: c.received, lastReceivedAt: c.lastReceivedAt, lastWarnings: c.lastWarnings, lastError: c.lastError });

async function change(io, owner, work) {
  for (let i = 0; i < 6; i++) {
    const saved = await io.read(paths.list(owner)), list = structuredClone(saved?.document.connections ?? []), result = await work(list);
    try { await io.write(paths.list(owner), { connections: list }, saved?.revision); return result; } catch (error) { if (!isConflict(error)) throw error; }
  }
  throw fail('Another change was saved at the same time. Please try again.', 409);
}

export async function listConnections(io, owner) { return ((await io.read(paths.list(owner)))?.document.connections ?? []).map(pub); }

// The URL token and signing secret are returned once; only a hash of the token is kept for lookup.
export async function createConnection(io, { owner, name, study }) {
  const label = String(name ?? '').trim().slice(0, 100);
  if (!label) throw fail('Give the connection a name.');
  try { validateDraft(study); } catch { throw fail('The current questionnaire is not valid. Fix it before connecting Tally.'); }
  const token = randomBytes(24).toString('base64url'), secret = randomBytes(32).toString('base64url'), id = randomBytes(8).toString('hex');
  const connection = { id, name: label, study: structuredClone(study), tokenHash: hash(token), secret, formId: null, formName: null, createdAt: new Date().toISOString(), received: 0, lastReceivedAt: null, lastWarnings: 0, lastError: null };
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
  try { record = recordFromPayload(connection, payload); } catch (error) { if (error.status !== 202) await note(() => ({ lastError: error.message })); throw error; }
  if (connection.formId && connection.formId !== record.tally.formId) { await note(() => ({ lastError: 'A submission from a different Tally form was refused.' })); throw fail('This connection belongs to a different Tally form.', 403); }
  const result = await saveInterview(io.read, io.write, `owners/${pointer.owner}/interviews/${record.id}.json`, record);
  await note(c => ({ formId: c.formId ?? record.tally.formId, formName: record.tally.formName || c.formName, received: c.received + 1, lastReceivedAt: new Date().toISOString(), lastWarnings: record.tally.warnings.length, lastError: null }));
  return { id: result.id, warnings: record.tally.warnings.length };
}
