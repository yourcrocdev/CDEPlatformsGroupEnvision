import { json, apiError } from '../../../../lib/api.js';
import { documentIO as io } from '../../../../lib/document-io.js';
import { readInvitation, watermarkFor } from '../../../../lib/document-review-invitations.js';
import { paths, currentVersion, DOCX_MIME } from '../../../../lib/document-service.js';
import { addFooterWatermark } from '../../../../lib/docx-package.js';
import { downloadName } from '../../../../lib/download.js';
import { limited } from '../../../../lib/rate-limit.js';
export const dynamic='force-dynamic';
export const runtime='nodejs';
// A reviewer copy always carries the watermark for the role on the invitation, never a client-supplied role.
export async function GET(request){
  try{
    const token=request.headers.get('x-review-token')||'';
    limited(request,'review-export',{limit:20,windowMs:600000},token.slice(0,16));
    const invite=await readInvitation(io,token),saved=await io.read(paths.record(invite.owner,invite.documentId));
    if(!saved)return json({error:'Document not found.'},404);
    const record=saved.document,version=currentVersion(record);
    let buffer=await io.readBuffer(version.blobPath);if(!buffer)return json({error:'The stored Word file could not be found.'},404);
    const mark=watermarkFor(record,invite);if(mark)buffer=addFooterWatermark(buffer,mark.text);
    return new Response(buffer,{headers:{'Content-Type':DOCX_MIME,'Content-Disposition':downloadName(record.filename,'review'),'Cache-Control':'private, no-store'}});
  }catch(error){return apiError(error);}
}
