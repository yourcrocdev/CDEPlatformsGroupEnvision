import { ownerId, json, apiError } from '../../../lib/api.js';
import { readPrivate, writePrivate } from '../../../lib/cloud-storage.js';
import { put } from '@vercel/blob';
import { randomUUID, createHash } from 'node:crypto';
import { parseWordDocument } from '../../../lib/document-review.js';
import { DEFAULT_DOCUMENT_WATERMARK, validateWatermarkConfig } from '../../../lib/document-watermark.js';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request){
  try{const owner=await ownerId(request);const saved=await readPrivate(`owners/${owner}/documents/index.json`);return json({documents:saved?.document.documents??[]});}catch(error){return apiError(error);}
}
export async function POST(request){
  try{
    const owner=await ownerId(request,true),length=Number(request.headers.get('content-length')||0);
    if(length>13*1024*1024)return json({error:'Upload a Word document smaller than 12 MB.'},413);
    const form=await request.formData(),file=form.get('file');
    if(!file||typeof file.arrayBuffer!=='function'||!file.name?.toLowerCase().endsWith('.docx'))return json({error:'Choose a .docx Word document.'},400);
    const bytes=Buffer.from(await file.arrayBuffer());if(bytes.length>12*1024*1024)return json({error:'Upload a Word document smaller than 12 MB.'},413);
    const paragraphs=parseWordDocument(bytes),id=randomUUID(),versionId=randomUUID(),now=new Date().toISOString(),filename=String(file.name).split('/').join(' ').split(String.fromCharCode(92)).join(' ').replace(/[\u0000-\u001f]/g,' ').slice(0,180);
    const mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const stored=await put(`owners/${owner}/documents/${id}/versions/${versionId}.docx`,bytes,{access:'private',contentType:mime,addRandomSuffix:false});
    const record={id,owner,filename,mime,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),createdAt:now,updatedAt:now,currentVersion:versionId,watermark:validateWatermarkConfig({template:DEFAULT_DOCUMENT_WATERMARK}),versions:[{id:versionId,createdAt:now,filename,size:bytes.length,blobPath:stored.pathname,paragraphs}],comments:[],invitations:[],activity:[]};
    const indexPath=`owners/${owner}/documents/index.json`,saved=await readPrivate(indexPath),documents=saved?.document.documents??[];
    await writePrivate(`owners/${owner}/documents/${id}/record.json`,record);
    documents.unshift({id,title:filename.toLowerCase().endsWith('.docx')?filename.slice(0,-5):filename,filename,size:bytes.length,createdAt:now,updatedAt:now,currentVersion:versionId,paragraphCount:paragraphs.length,reviewStatus:'Not shared'});
    await writePrivate(indexPath,{documents},saved?.revision);
    return json({document:documents[0]},201);
  }catch(error){return apiError(error);}
}
