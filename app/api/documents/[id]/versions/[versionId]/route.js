import { ownerId, apiError, json } from '../../../../../../lib/api.js';
import { documentIO as io } from '../../../../../../lib/document-io.js';
import { documentId } from '../../../../../../lib/document-review.js';
import { paths, DOCX_MIME } from '../../../../../../lib/document-service.js';
import { renderDocumentWatermark } from '../../../../../../lib/document-watermark.js';
import { addFooterWatermark } from '../../../../../../lib/docx-package.js';
import { downloadName } from '../../../../../../lib/download.js';
export const dynamic='force-dynamic';
export const runtime='nodejs';
// Owner download of any version. ?shared=1 adds the sharing watermark footer as the RESEARCHER role.
export async function GET(request,{params}){
  try{
    const owner=await ownerId(request),{id,versionId}=await params;documentId(id);
    const saved=await io.read(paths.record(owner,id));if(!saved)return json({error:'Document not found.'},404);
    const record=saved.document,version=record.versions.find(v=>v.id===versionId);if(!version)return json({error:'Version not found.'},404);
    let buffer=await io.readBuffer(version.blobPath);if(!buffer)return json({error:'The stored Word file could not be found.'},404);
    const shared=new URL(request.url).searchParams.get('shared')==='1',number=record.versions.findIndex(v=>v.id===versionId)+1;
    if(shared){const text=renderDocumentWatermark(record.watermark,{role:'RESEARCHER',documentTitle:record.filename});if(text)buffer=addFooterWatermark(buffer,text);}
    return new Response(buffer,{headers:{'Content-Type':DOCX_MIME,'Content-Disposition':downloadName(record.filename,'v'+number+(shared?'-shared':'')),'Cache-Control':'private, no-store'}});
  }catch(error){return apiError(error);}
}
