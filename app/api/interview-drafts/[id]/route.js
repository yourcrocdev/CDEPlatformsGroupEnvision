import { ownerId,json,apiError,readJSON } from '../../../../lib/api.js';
import { readPrivate,writePrivate } from '../../../../lib/cloud-storage.js';
import { validSessionId } from '../../../../lib/cloud-schema.js';
import { saveSession } from '../../../../lib/interview-drafts.js';
import { documentIO } from '../../../../lib/document-io.js';
import { deleteDraft } from '../../../../lib/interview-admin.js';
export const dynamic='force-dynamic';
export async function GET(request,{params}){try{const owner=await ownerId(request),{id}=await params;if(!validSessionId(id))return json({error:'Invalid session ID.'},400);if(await readPrivate(`owners/${owner}/interviews/${id}.json`))return json({error:'This interview has already been submitted.'},410);const saved=await readPrivate(`owners/${owner}/drafts/${id}.json`);if(!saved)return json({error:'Draft not found.'},404);return json({...saved.document,revision:saved.revision});}catch(error){return apiError(error);}}
export async function PUT(request,{params}){try{const owner=await ownerId(request,true),{id}=await params;const body=await readJSON(request);if(!validSessionId(id)||body?.session?.id!==id)return json({error:'Invalid session ID.'},400);return json(await saveSession(readPrivate,writePrivate,owner,body));}catch(error){return apiError(error);}}
export async function DELETE(request,{params}){try{const owner=await ownerId(request,true),{id}=await params;return json(await deleteDraft(documentIO,owner,id));}catch(error){return apiError(error);}}
