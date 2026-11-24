import { ownerId, json, apiError, readJSON } from '../../../../lib/api.js';
import { readPrivate, writePrivate } from '../../../../lib/cloud-storage.js';
import { documentId } from '../../../../lib/document-review.js';
import { validateWatermarkConfig, documentWatermarkFooter } from '../../../../lib/document-watermark.js';
export const dynamic='force-dynamic';
export async function GET(request,{params}){
  try{const owner=await ownerId(request),{id}=await params;documentId(id);const saved=await readPrivate(`owners/${owner}/documents/${id}/record.json`);if(!saved)return json({error:'Document not found.'},404);const record=saved.document,version=record.versions.find(v=>v.id===record.currentVersion);return json({document:{id:record.id,title:record.filename,filename:record.filename,createdAt:record.createdAt,updatedAt:record.updatedAt,currentVersion:record.currentVersion,paragraphs:version?.paragraphs??[],comments:record.comments??[],watermark:record.watermark??{enabled:true,template:'CDESYNC-SHARED-({DATETIME})-{ROLE}'},watermarkPreview:documentWatermarkFooter(record.watermark,{role:'RESEARCHER',documentTitle:record.filename}),invitations:(record.invitations??[]).map(({tokenHash,token,...item})=>item)}});}
  catch(error){return apiError(error);}
}
export async function PATCH(request,{params}){
  try{const owner=await ownerId(request,true),{id}=await params;documentId(id);const body=await readJSON(request),path=`owners/${owner}/documents/${id}/record.json`,saved=await readPrivate(path);if(!saved)return json({error:'Document not found.'},404);if(body.action!=='watermark')return json({error:'Unsupported document update.'},400);const record=saved.document;record.watermark=validateWatermarkConfig(body.watermark);record.updatedAt=new Date().toISOString();await writePrivate(path,record,saved.revision);return json({watermark:record.watermark,preview:documentWatermarkFooter(record.watermark,{role:'RESEARCHER',documentTitle:record.filename})});}
  catch(error){return apiError(error);}
}
