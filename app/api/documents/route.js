import { ownerId, json, apiError } from '../../../lib/api.js';
import { documentIO as io } from '../../../lib/document-io.js';
import { randomUUID } from 'node:crypto';
import { parseWordDocument } from '../../../lib/document-review.js';
import { assertNoDtd } from '../../../lib/docx-render.js';
import { DEFAULT_DOCUMENT_WATERMARK, validateWatermarkConfig } from '../../../lib/document-watermark.js';
import { newDocumentRecord, paths, DOCX_MIME } from '../../../lib/document-service.js';
import { limited } from '../../../lib/rate-limit.js';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request){
  try{const owner=await ownerId(request);const saved=await io.read(paths.index(owner));return json({documents:saved?.document.documents??[]});}catch(error){return apiError(error);}
}
export async function POST(request){
  try{
    const owner=await ownerId(request,true);
    limited(request,'document-upload',{limit:30,windowMs:3600000},owner);
    const length=Number(request.headers.get('content-length')||0);
    if(length>13*1024*1024)return json({error:'Upload a Word document smaller than 12 MB.'},413);
    const form=await request.formData(),file=form.get('file');
    if(!file||typeof file.arrayBuffer!=='function'||!file.name?.toLowerCase().endsWith('.docx'))return json({error:'Choose a .docx Word document.'},400);
    const bytes=Buffer.from(await file.arrayBuffer());if(bytes.length>12*1024*1024)return json({error:'Upload a Word document smaller than 12 MB.'},413);
    const paragraphs=parseWordDocument(bytes);assertNoDtd(bytes);
    const id=randomUUID(),versionId=randomUUID(),now=new Date().toISOString(),filename=String(file.name).split('/').join(' ').split(String.fromCharCode(92)).join(' ').replace(/[\u0000-\u001f]/g,' ').slice(0,180);
    const blobPath=paths.version(owner,id,versionId);
    await io.writeBuffer(blobPath,bytes,DOCX_MIME);
    const record=newDocumentRecord({owner,id,versionId,filename,bytes,paragraphs,blobPath,watermark:validateWatermarkConfig({template:DEFAULT_DOCUMENT_WATERMARK}),now});
    try{record.versions[0].renderPath=await io.render(owner,id,versionId,bytes);}catch{/* the formatted view is created on first open instead */}
    await io.write(paths.record(owner,id),record);
    const entry={id,title:filename.toLowerCase().endsWith('.docx')?filename.slice(0,-5):filename,filename,size:bytes.length,createdAt:now,updatedAt:now,currentVersion:versionId,versionCount:1,paragraphCount:paragraphs.length,reviewStatus:'Not shared'};
    for(let attempt=0;;attempt++){
      const saved=await io.read(paths.index(owner));
      try{await io.write(paths.index(owner),{documents:[entry,...(saved?.document.documents??[])]},saved?.revision);break;}
      catch(error){if(attempt>=4)throw error;}
    }
    return json({document:entry},201);
  }catch(error){return apiError(error);}
}
