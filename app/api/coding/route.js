import { ownerId, json, apiError, readJSON } from '../../../lib/api.js';
import { documentIO as io } from '../../../lib/document-io.js';
import { listProjects, createProject } from '../../../lib/coding-service.js';
export const dynamic = 'force-dynamic';
export async function GET(request) {
  try { const owner = await ownerId(request); return json({ projects: await listProjects(io, owner) }); } catch (error) { return apiError(error); }
}
export async function POST(request) {
  try {
    const owner = await ownerId(request, true), body = await readJSON(request);
    const project = await createProject(io, { owner, title: body?.title });
    return json({ project }, 201);
  } catch (error) { return apiError(error); }
}
