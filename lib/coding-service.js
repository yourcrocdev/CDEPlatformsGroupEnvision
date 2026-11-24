// Storage and conflict-safe updates for qualitative coding projects.
import * as core from './coding-core.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const isConflict = error => error?.status === 409 || /precondition|etag|conflict|already exists/i.test(`${error?.name} ${error?.message}`);
export const codingPaths = { record: (owner, id) => `owners/${owner}/coding/${id}.json`, index: owner => `owners/${owner}/coding/index.json` };
const idOk = id => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id);
const MAX_PROJECTS = 50;

async function retry(attempts, work) {
  for (let i = 0; i < attempts; i++) {
    try { return await work(); } catch (error) { if (!isConflict(error) || error.status === 400 || error.status === 404) throw error; }
  }
  throw fail('Another change was saved at the same time. Please try again.', 409);
}
const summary = project => ({ id: project.id, title: project.title, updatedAt: project.updatedAt, sources: project.sources.length, codes: project.codes.length, segments: project.codings.length, coders: project.coders.length });

async function syncIndex(io, owner, project, remove = false) {
  await retry(6, async () => {
    const saved = await io.read(codingPaths.index(owner)), list = (saved?.document.projects ?? []).filter(p => p.id !== project.id);
    if (!remove) list.unshift(summary(project));
    await io.write(codingPaths.index(owner), { projects: list.slice(0, MAX_PROJECTS) }, saved?.revision);
  });
}

export async function listProjects(io, owner) { return (await io.read(codingPaths.index(owner)))?.document.projects ?? []; }

export async function createProject(io, { owner, title }) {
  const existing = await listProjects(io, owner);
  if (existing.length >= MAX_PROJECTS) throw fail(`You can have at most ${MAX_PROJECTS} coding projects.`);
  const project = core.newProject({ title, owner });
  await io.write(codingPaths.record(owner, project.id), project);
  await syncIndex(io, owner, project);
  return project;
}

export async function getProject(io, owner, id) {
  if (!idOk(id)) throw fail('Coding project not found.', 404);
  const saved = await io.read(codingPaths.record(owner, id));
  if (!saved) throw fail('Coding project not found.', 404);
  return saved.document;
}

export async function deleteProject(io, owner, id) {
  const project = await getProject(io, owner, id);
  await io.write(codingPaths.record(owner, id), { ...project, deleted: true, title: project.title, sources: [], codes: [], codings: [], coders: [], updatedAt: new Date().toISOString() }, (await io.read(codingPaths.record(owner, id))).revision);
  await syncIndex(io, owner, project, true);
}

const ACTIONS = {
  'add-code': (p, b) => core.addCode(p, b),
  'update-code': (p, b) => core.updateCode(p, b.id, b),
  'delete-code': (p, b) => core.deleteCode(p, b.id),
  'merge-codes': (p, b) => core.mergeCodes(p, b.fromId, b.intoId),
  'add-coder': (p, b) => core.addCoder(p, b.name),
  'add-sources': (p, b) => core.addSources(p, b.items).map(s => ({ id: s.id, label: s.label })),
  'remove-source': (p, b) => core.removeSource(p, b.id),
  'add-segment': (p, b) => core.addSegment(p, b),
  'remove-segment': (p, b) => core.removeSegment(p, b.id),
  'rename': (p, b) => { const title = String(b.title ?? '').trim().slice(0, 200); if (!title) throw fail('Give the coding project a name.'); p.title = title; }
};
export const ACTION_NAMES = Object.keys(ACTIONS);

export async function applyAction(io, owner, id, action, body) {
  if (!ACTIONS[action]) throw fail('Unknown action.');
  if (!idOk(id)) throw fail('Coding project not found.', 404);
  const path = codingPaths.record(owner, id);
  const { project, result } = await retry(6, async () => {
    const saved = await io.read(path);
    if (!saved || saved.document.deleted) throw fail('Coding project not found.', 404);
    const draft = structuredClone(saved.document), result = ACTIONS[action](draft, body ?? {});
    draft.updatedAt = new Date().toISOString();
    await io.write(path, draft, saved.revision);
    return { project: draft, result };
  });
  await syncIndex(io, owner, project);
  return { project, result };
}

export function exportProject(project, kind) {
  if (kind === 'codebook') return core.codebookExport(project);
  if (kind === 'segments') return core.segmentsExport(project);
  if (kind === 'matrix') return core.matrixExport(project);
  throw fail('Unknown export.');
}
