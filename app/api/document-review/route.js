import { json, apiError, readJSON } from '../../../lib/api.js';
import { readPrivate, writePrivate } from '../../../lib/cloud-storage.js';
import { loadDocumentReview, submitDocumentReview } from '../../../lib/document-review-invitations.js';
export const dynamic='force-dynamic';
export async function GET(request){
 try{const token=new URL(request.url).searchParams.get('token');return json(await loadDocumentReview({read:readPrivate,token}));}
 catch(error){return apiError(error);}
}
export async function POST(request){
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Request origin is not allowed.'},403);
  const body=await readJSON(request),token=body.token;
  return json(await submitDocumentReview({read:readPrivate,write:writePrivate,token,body}));
 }catch(error){return apiError(error);}
}
