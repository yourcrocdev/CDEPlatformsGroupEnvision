import { ownerId, json, apiError } from '../../../../lib/api.js';
import { documentIO } from '../../../../lib/document-io.js';
import { deleteInterview } from '../../../../lib/interview-admin.js';
import { readPrivate } from '../../../../lib/cloud-storage.js';
import { validSessionId } from '../../../../lib/cloud-schema.js';
export const dynamic='force-dynamic';
export async function GET(request,{params}) {
  try {const userId=await ownerId(request);const {id}=await params;if(!validSessionId(id))return json({error:'Invalid session ID.'},400);const saved=await readPrivate(`owners/${userId}/interviews/${id}.json`);if(!saved)return json({error:'Interview not found.'},404);const {payloadHash,...record}=saved.document;return json(record);}catch(error){return apiError(error);}
}
export async function DELETE(request,{params}) {
  try {const userId=await ownerId(request,true);const {id}=await params;return json(await deleteInterview(documentIO,userId,id));}catch(error){return apiError(error);}
}
