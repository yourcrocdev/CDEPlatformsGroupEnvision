import { ownerId,json,apiError } from '../../../lib/api.js';
import { readPrivate,listDrafts } from '../../../lib/cloud-storage.js';
export const dynamic='force-dynamic';
export async function GET(request){try{const owner=await ownerId(request),cursor=new URL(request.url).searchParams.get('cursor');const result=await listDrafts(owner,cursor);
  const submittedIds=[];const drafts=(await Promise.all(result.blobs.map(async blob=>{const saved=await readPrivate(blob.pathname);if(!saved)return null;const s=saved.document.session;if(await readPrivate(`owners/${owner}/interviews/${s.id}.json`)){submittedIds.push(s.id);return null;}return {id:s.id,title:s.study.title,version:s.study.version,isTest:s.isTest,phase:s.phase,index:s.index,savedAt:saved.document.savedAt};}))).filter(Boolean).sort((a,b)=>new Date(b.savedAt)-new Date(a.savedAt));
  return json({drafts,submittedIds,cursor:result.hasMore?result.cursor:null});}catch(error){return apiError(error);}}
