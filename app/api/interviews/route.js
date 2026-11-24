import { ownerId, json, apiError, readJSON } from '../../../lib/api.js';
import { readPrivate, writePrivate, listInterviews } from '../../../lib/cloud-storage.js';
import { validSessionId } from '../../../lib/cloud-schema.js';
import { saveInterview } from '../../../lib/workspace-store.js';
import { storageRevision } from '../../../lib/revision.js';
export const dynamic='force-dynamic';
export async function GET(request) {
  try {
    const id=await ownerId(request);const cursor=new URL(request.url).searchParams.get('cursor');const result=await listInterviews(id,cursor);
    const interviews=(await Promise.all(result.blobs.map(async blob=>{
      const saved=await readPrivate(blob.pathname);if(!saved)return null;const r=saved.document;
      return {id:r.id,participantCode:r.participantCode,savedAt:r.savedAt,title:r.study.title,version:r.study.version,status:r.status,isTest:Boolean(r.isTest),source:r.source??null};
    }))).filter(Boolean).sort((a,b)=>new Date(b.savedAt)-new Date(a.savedAt));
    return json({interviews,cursor:result.hasMore?result.cursor:null});
  }catch(error){return apiError(error);}
}
export async function POST(request) {
  try {const id=await ownerId(request,true);const input=await readJSON(request),body=input.record??input;if(!validSessionId(body?.id))return json({error:'Invalid interview ID.'},400);const path=`owners/${id}/interviews/${body.id}.json`;if(!await readPrivate(path)){const draft=await readPrivate(`owners/${id}/drafts/${body.id}.json`);if(draft&&draft.revision!==storageRevision(input.draftRevision??null))return json({error:'The interview draft changed before submission. Your device responses are kept for recovery.'},409);}return json(await saveInterview(readPrivate,writePrivate,path,body));}catch(error){return apiError(error);}
}
