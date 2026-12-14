import { ownerId, json, apiError, readJSON } from '../../../../lib/api.js';
import { documentIO as io } from '../../../../lib/document-io.js';
import { documentId } from '../../../../lib/document-review.js';
import { validateWatermarkConfig, documentWatermarkFooter, DEFAULT_DOCUMENT_WATERMARK } from '../../../../lib/document-watermark.js';
import { revokeDocumentInvitation, resendDocumentInvitation, invitationView } from '../../../../lib/document-review-invitations.js';
import { updateRecord, paths, currentVersion, acceptProposal, rejectProposal, decideAnnotation, replyToAnnotation, publishSuggestions, compareVersions, compareProposal, addActivity, syncIndex } from '../../../../lib/document-service.js';
import { Resend } from 'resend';
import { senderAddress } from '../../../../lib/mail-config.js';
import { readEmailBranding } from '../../../../lib/email-branding.js';
import { readResearcherProfile } from '../../../../lib/researcher-profile.js';
import { identityLabel } from '../../../../epq-survey-studio/src/researcher-profile.js';
import { renderDocxToHtml } from '../../../../lib/docx-render.js';
import { limited } from '../../../../lib/rate-limit.js';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const summary=record=>{
  const version=currentVersion(record),base=new Map(version.paragraphs.map(p=>[p.id,p.text]));
  return {
    id:record.id,title:record.filename,filename:record.filename,createdAt:record.createdAt,updatedAt:record.updatedAt,currentVersion:record.currentVersion,
    versions:record.versions.map(({paragraphs,blobPath,renderPath,...v})=>({...v,paragraphCount:paragraphs.length,hasFormatted:Boolean(renderPath)})),
    paragraphs:version.paragraphs,comments:record.comments??[],
    proposals:(record.proposals??[]).map(({paragraphs,...p})=>({...p,status:p.status??'pending',stale:p.baseVersion!==record.currentVersion,changedParagraphs:paragraphs.filter(x=>base.has(x.id)&&base.get(x.id)!==x.text).length})),
    watermark:record.watermark??{enabled:true,template:DEFAULT_DOCUMENT_WATERMARK},watermarkPreview:documentWatermarkFooter(record.watermark,{role:'RESEARCHER',documentTitle:record.filename}),
    invitations:(record.invitations??[]).map(i=>invitationView(i)),activity:(record.activity??[]).slice(-100).reverse()
  };
};
async function formatted(owner,record,versionId){
  const version=versionId&&versionId!=='current'?record.versions.find(v=>v.id===versionId):currentVersion(record);
  if(!version)return null;
  if(version.renderPath){const saved=await io.read(version.renderPath);if(saved)return {version:version.id,...saved.document};}
  const buffer=await io.readBuffer(version.blobPath);if(!buffer)return null;
  const result=await renderDocxToHtml(buffer),path=paths.render(owner,record.id,version.id);
  await io.write(path,result);
  try{await updateRecord(io,paths.record(owner,record.id),r=>{const v=r.versions.find(x=>x.id===version.id);if(v)v.renderPath=path;});}catch{/* it is rendered again next time */}
  return {version:version.id,...result};
}
export async function GET(request,{params}){
  try{
    const owner=await ownerId(request),{id}=await params;documentId(id);
    const saved=await io.read(paths.record(owner,id));if(!saved)return json({error:'Document not found.'},404);
    const query=new URL(request.url).searchParams,record=saved.document;
    if(query.get('part')==='formatted'){const view=await formatted(owner,record,query.get('version'));return view?json(view):json({error:'The formatted view is unavailable for this version.'},404);}
    if(query.get('compare')==='proposal')return json(compareProposal(record,query.get('proposalId')));
    if(query.get('compare')==='versions')return json(compareVersions(record,query.get('from'),query.get('to')));
    return json({document:summary(record)});
  }catch(error){return apiError(error);}
}
export async function PATCH(request,{params}){
  try{
    const owner=await ownerId(request,true),{id}=await params;documentId(id);
    limited(request,'document-update',{limit:300,windowMs:600000},owner);
    const body=await readJSON(request),actor=owner,args={owner,documentID:id,actor};
    switch(body.action){
      case 'revoke-invitation':return json(await revokeDocumentInvitation({io,owner,documentID:id,invitationID:body.invitationId,actor}));
      case 'resend-invitation':{
        limited(request,'invitation-send',{limit:30,windowMs:3600000},owner);
        const {branding}=await readEmailBranding(io.read,owner),{profile}=await readResearcherProfile(io.read,owner);
        return json(await resendDocumentInvitation({io,mail:new Resend(process.env.RESEND_API_KEY),owner,documentID:id,invitationID:body.invitationId,body,origin:new URL(request.url).origin,from:senderAddress(),branding,identity:identityLabel(profile),actor}));
      }
      case 'annotation-decision':return json(await decideAnnotation(io,{...args,annotationId:body.annotationId,action:body.decision}));
      case 'comment-status':{const decision={resolved:'resolve',open:'reopen',rejected:'reject'}[body.status];if(!decision)return json({error:'Invalid comment status.'},400);return json(await decideAnnotation(io,{...args,annotationId:body.commentId,action:decision}));}
      case 'reply':return json({reply:(await replyToAnnotation(io,{...args,annotationId:body.annotationId,body:body.body})).reply});
      case 'proposal-accept':return json(await acceptProposal(io,{...args,proposalId:body.proposalId}));
      case 'proposal-reject':return json(await rejectProposal(io,{...args,proposalId:body.proposalId}));
      case 'proposal-status':if(body.status==='rejected')return json(await rejectProposal(io,{...args,proposalId:body.proposalId}));return json({error:'Use proposal-accept to publish a proposal.'},400);
      case 'publish-suggestions':return json(await publishSuggestions(io,args));
      case 'watermark':{
        const watermark=validateWatermarkConfig(body.watermark);
        const {record}=await updateRecord(io,paths.record(owner,id),r=>{r.watermark=watermark;r.updatedAt=new Date().toISOString();addActivity(r,actor,'watermark.updated',{enabled:watermark.enabled});});
        await syncIndex(io,owner,record);
        return json({watermark,preview:documentWatermarkFooter(watermark,{role:'RESEARCHER',documentTitle:record.filename})});
      }
      default:return json({error:'Unsupported document update.'},400);
    }
  }catch(error){return apiError(error);}
}
