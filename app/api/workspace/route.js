import { ownerId, json, apiError, readJSON } from '../../../lib/api.js';
import { readPrivate, writePrivate } from '../../../lib/cloud-storage.js';
import { saveWorkspace } from '../../../lib/workspace-store.js';
export const dynamic='force-dynamic';
export async function GET(request) {
  try { const id=await ownerId(request);const saved=await readPrivate(`owners/${id}/workspace.json`);return json(saved?{...saved.document,revision:saved.revision}:{study:null,revision:null}); } catch(error){return apiError(error);}
}
export async function PUT(request) {
  try {const id=await ownerId(request,true);return json(await saveWorkspace(readPrivate,writePrivate,`owners/${id}/workspace.json`,await readJSON(request)));}catch(error){return apiError(error);}
}
