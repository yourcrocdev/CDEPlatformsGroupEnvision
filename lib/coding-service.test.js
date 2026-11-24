import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryIO } from './testing/memory-io.js';
import { createProject, listProjects, getProject, applyAction, deleteProject, exportProject, ACTION_NAMES } from './coding-service.js';

test('projects are created, changed through actions, indexed and removed', async () => {
  const io = memoryIO(), owner = 'u1';
  const project = await createProject(io, { owner, title: 'Interviews' });
  assert.equal((await listProjects(io, owner)).length, 1);
  const code = (await applyAction(io, owner, project.id, 'add-code', { name: 'Stigma' })).result;
  await applyAction(io, owner, project.id, 'add-coder', { name: 'Ana' });
  const [source] = (await applyAction(io, owner, project.id, 'add-sources', { items: [{ kind: 'response', ref: 'r1', label: 'R1', text: 'hello world' }] })).result;
  await applyAction(io, owner, project.id, 'add-segment', { sourceId: source.id, start: 0, end: 5, codeId: code.id, coder: 'Ana' });
  const saved = await getProject(io, owner, project.id);
  assert.equal(saved.codings[0].quote, 'hello');
  assert.deepEqual((await listProjects(io, owner))[0], { id: project.id, title: 'Interviews', updatedAt: saved.updatedAt, sources: 1, codes: 1, segments: 1, coders: 1 });
  assert.match(exportProject(saved, 'segments'), /hello/);
  assert.throws(() => exportProject(saved, 'zip'), /Unknown export/);
  await assert.rejects(applyAction(io, owner, project.id, 'add-segment', { sourceId: source.id, start: 0, end: 99, codeId: code.id, coder: 'Ana' }), /Select some text/);
  await assert.rejects(applyAction(io, owner, project.id, 'explode', {}), /Unknown action/);
  await assert.rejects(getProject(io, owner, 'not-an-id'), /not found/);
  await assert.rejects(getProject(io, 'someone-else', project.id), /not found/);
  await deleteProject(io, owner, project.id);
  assert.deepEqual(await listProjects(io, owner), []);
  await assert.rejects(applyAction(io, owner, project.id, 'rename', { title: 'x' }), /not found/);
  assert.ok(ACTION_NAMES.includes('merge-codes'));
});
test('concurrent changes to one project are both kept', async () => {
  const io = memoryIO(), owner = 'u1', project = await createProject(io, { owner, title: 'P' });
  await Promise.all(['A', 'B', 'C', 'D'].map(name => applyAction(io, owner, project.id, 'add-code', { name })));
  assert.equal((await getProject(io, owner, project.id)).codes.length, 4);
  assert.equal((await listProjects(io, owner))[0].codes, 4);
});
