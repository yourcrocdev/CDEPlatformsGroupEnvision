import { validSessionId } from './cloud-schema.js';
const fail = (message, status) => Object.assign(new Error(message), { status });
export const interviewPath = (owner, id) => `owners/${owner}/interviews/${id}.json`;
export const draftPath = (owner, id) => `owners/${owner}/drafts/${id}.json`;

// Removes a saved interview and any unfinished cloud draft that shares its ID.
export async function deleteInterview(io, owner, id) {
  if (!validSessionId(id)) throw fail('Invalid session ID.', 400);
  if (!await io.read(interviewPath(owner, id))) throw fail('Interview not found.', 404);
  await io.remove(interviewPath(owner, id));
  if (await io.read(draftPath(owner, id))) await io.remove(draftPath(owner, id));
  return { deleted: true };
}
// Removes an unfinished interview draft from cloud storage. Saved interviews are not touched.
export async function deleteDraft(io, owner, id) {
  if (!validSessionId(id)) throw fail('Invalid session ID.', 400);
  if (await io.read(interviewPath(owner, id))) throw fail('This interview was already submitted. Delete it from the saved interviews instead.', 409);
  if (await io.read(draftPath(owner, id))) await io.remove(draftPath(owner, id));
  return { deleted: true };
}
