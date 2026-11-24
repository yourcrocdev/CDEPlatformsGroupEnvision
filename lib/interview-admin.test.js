import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryIO } from './testing/memory-io.js';
import { deleteInterview, deleteDraft, interviewPath, draftPath } from './interview-admin.js';
const id = '3f2b8c1e-9d4a-4b7e-8a11-0c5d6e7f8091';
test('saved interviews and their drafts are removed, only for the owner', async () => {
  const io = memoryIO();
  await io.write(interviewPath('u1', id), { id }); await io.write(draftPath('u1', id), { session: {} }); await io.write(interviewPath('u2', id), { id });
  await assert.rejects(deleteInterview(io, 'u1', 'bad'), { status: 400 });
  await assert.rejects(deleteInterview(io, 'u3', id), { status: 404 });
  assert.deepEqual(await deleteInterview(io, 'u1', id), { deleted: true });
  assert.equal(await io.read(interviewPath('u1', id)), null); assert.equal(await io.read(draftPath('u1', id)), null);
  assert.ok(await io.read(interviewPath('u2', id)), "another owner's interview is untouched");
  await assert.rejects(deleteInterview(io, 'u1', id), { status: 404 });
});
test('drafts can be removed but a submitted interview is not deleted through the draft route', async () => {
  const io = memoryIO();
  await io.write(draftPath('u1', id), { session: {} });
  assert.deepEqual(await deleteDraft(io, 'u1', id), { deleted: true }); assert.equal(await io.read(draftPath('u1', id)), null);
  assert.deepEqual(await deleteDraft(io, 'u1', id), { deleted: true }, 'already gone is fine');
  await io.write(interviewPath('u1', id), { id });
  await assert.rejects(deleteDraft(io, 'u1', id), { status: 409 }); assert.ok(await io.read(interviewPath('u1', id)));
  await assert.rejects(deleteDraft(io, 'u1', 'nope'), { status: 400 });
});
