import { ownerId, json, apiError, readJSON } from '../../../lib/api.js';
import { readPrivate, writePrivate, listInterviews } from '../../../lib/cloud-storage.js';
import { validSessionId } from '../../../lib/cloud-schema.js';
import { saveInterview } from '../../../lib/workspace-store.js';
export const dynamic='force-dynamic';
export async function GET(request) {
  try {
    const id=await ownerId(request);const cursor=new URL(request.url).searchParams.get('cursor');const result=await listInterviews(id,cursor);
    const interviews=(await Promise.all(result.blobs.map(async blob=>{
      const saved=await readPrivate(blob.pathname);if(!saved)return null;const r=saved.document;
      return {id:r.id,savedAt:r.savedAt,title:r.study.title,version:r.study.version,status:r.status,isTest:Boolean(r.isTest)};
    }))).filter(Boolean).sort((a,b)=>new Date(b.savedAt)-new Date(a.savedAt));
    return json({interviews,cursor:result.hasMore?result.cursor:null});
  }catch(error){return apiError(error);}
}
export async function POST(request) {
  try {const id=await ownerId(request,true);const body=await readJSON(request);if(!validSessionId(body?.id))return json({error:'Invalid interview ID.'},400);return json(await saveInterview(readPrivate,writePrivate,`owners/${id}/interviews/${body.id}.json`,body));}catch(error){return apiError(error);}
}
