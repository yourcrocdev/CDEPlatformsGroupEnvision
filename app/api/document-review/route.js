import { json, apiError, readJSON } from '../../../lib/api.js';
import { documentIO as io } from '../../../lib/document-io.js';
import { loadDocumentReview, submitDocumentReview, readInvitation } from '../../../lib/document-review-invitations.js';
import { paths, currentVersion } from '../../../lib/document-service.js';
import { limited } from '../../../lib/rate-limit.js';
export const dynamic='force-dynamic';
export const runtime='nodejs';
// Reviewer links carry the token in the URL fragment, so it is sent in a header and never appears in a URL.
// The query-string form is still accepted for links sent before this change.
const tokenFrom=request=>request.headers.get('x-review-token')||new URL(request.url).searchParams.get('token')||'';
export async function GET(request){
  try{
    const token=tokenFrom(request);
    limited(request,'review-read',{limit:120,windowMs:600000},token.slice(0,16));
    if(new URL(request.url).searchParams.get('part')==='formatted'){
      const invite=await readInvitation(io,token),saved=await io.read(paths.record(invite.owner,invite.documentId));
      if(!saved)return json({error:'Document not found.'},404);
      const version=currentVersion(saved.document),render=version.renderPath?await io.read(version.renderPath):null;
      return render?json({version:version.id,...render.document}):json({error:'The formatted view is unavailable. Use the text view.'},404);
    }
    return json(await loadDocumentReview({io,token}));
  }catch(error){return apiError(error);}
}
export async function POST(request){
  try{
    if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Request origin is not allowed.'},403);
    const body=await readJSON(request),token=body.token||request.headers.get('x-review-token')||'';
    limited(request,'review-write',{limit:60,windowMs:600000},String(token).slice(0,16));
    return json(await submitDocumentReview({io,token,body}));
  }catch(error){return apiError(error);}
}
