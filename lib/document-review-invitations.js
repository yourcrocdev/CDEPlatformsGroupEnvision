import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { validateReviewComment, documentId } from './document-review.js';
import { documentWatermarkFooter } from './document-watermark.js';
const hash=value=>createHash('sha256').update(value).digest('hex');
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=(value,max)=>String(value??'').replace(/[\r\n\0-\x1f]/g,' ').trim().slice(0,max);
const tokenPath=token=>'document-review-tokens/'+hash(token)+'.json';
export function invitationTemplate(input={},context={}){
 const subject=clean(input.subject||'Document review requested: {DOCUMENT}',180);
 const heading=clean(input.heading||'You have been invited to review a document',180);
 const message=clean(input.message||'Please review the document using the secure link below.',3000);
 const button=clean(input.button||'Open document review',80);
 const footer=clean(input.footer||'This link is private and intended only for the invited reviewer.',500);
 const values={DOCUMENT:clean(context.documentTitle,160),REVIEWER:clean(context.reviewer,120),ROLE:context.mode==='edit'?'Editor':'Reviewer',EXPIRES:context.expires||''};
 const expand=value=>value.replace(/\{([A-Z]+)\}/g,(_m,k)=>values[k]??'');
 const url=String(context.url||'');
 const html='<!doctype html><html><body style="margin:0;background:#f4f7f4;font-family:Arial,sans-serif;color:#24342a"><div style="max-width:620px;margin:32px auto;background:#fff;border:1px solid #dce5dc"><div style="padding:24px;border-bottom:3px solid #008638"><strong style="color:#008638">CDE Platforms Group · Envision</strong></div><main style="padding:28px"><h1 style="font-size:23px">'+escape(expand(heading))+'</h1><p>'+escape(expand(message)).replaceAll('\n','<br>')+'</p><p><strong>Document:</strong> '+escape(values.DOCUMENT)+'</p><p><strong>Permission:</strong> '+escape(values.ROLE)+'</p><p><strong>Expires:</strong> '+escape(values.EXPIRES)+'</p><p style="margin:28px 0"><a href="'+escape(url)+'" style="display:inline-block;background:#008638;color:white;text-decoration:none;padding:13px 20px">'+escape(expand(button))+'</a></p><p style="font-size:12px;color:#66756b">'+escape(expand(footer))+'</p></main></div></body></html>';
 return {subject:expand(subject),html,text:[expand(heading),expand(message),'Document: '+values.DOCUMENT,'Permission: '+values.ROLE,'Expires: '+values.EXPIRES,url,expand(footer)].join('\n\n')};
}
export async function createDocumentInvitation({read,write,mail,owner,documentID,body,origin,from,env=process.env}){
 documentId(documentID);
 const path='owners/'+owner+'/documents/'+documentID+'/record.json',saved=await read(path);if(!saved)throw fail('Document not found.',404);
 const email=clean(body?.email,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw fail('Enter a valid reviewer email.');
 const mode=body.mode;if(!['suggest','edit'].includes(mode))throw fail('Choose suggest changes or direct editing.');
 const days=Number(body.days??14);if(!Number.isInteger(days)||days<1||days>30)throw fail('Invitation expiry must be between 1 and 30 days.');
 const token=randomBytes(32).toString('hex'),id=randomUUID(),expiresAt=Date.now()+days*86400000,expires=new Date(expiresAt).toISOString();
 const title=saved.document.filename,url=origin+'/document-review?token='+token;
 const template=invitationTemplate(body.emailTemplate,{documentTitle:title,reviewer:body.reviewerName,mode,expires,url});
 const tokenRecord={owner,documentId:documentID,invitationId:id,email,mode,expiresAt,createdAt:new Date().toISOString(),revoked:false,comments:[],submissions:[]};
 await write(tokenPath(token),tokenRecord);
 const invitation={id,email,mode,tokenHash:hash(token),expiresAt,createdAt:tokenRecord.createdAt,status:'pending',template:body.emailTemplate??{}};
 const record=saved.document;record.invitations=[...(record.invitations??[]),invitation];record.updatedAt=new Date().toISOString();
 await write(path,record,saved.revision);
 const payload={from:from,to:[email],subject:template.subject,html:template.html,text:template.text};
 const sent=await mail.emails.send(payload,{idempotencyKey:'envision-document-review-'+id});
 if(sent.error||!sent.data?.id){const latest=await read(path);if(latest){const item=latest.document.invitations.find(x=>x.id===id);if(item){item.status='send_failed';await write(path,latest.document,latest.revision);}}throw fail('The invitation could not be sent. Revoke it and try again.',503);}
 const latest=await read(path);if(latest){const item=latest.document.invitations.find(x=>x.id===id);if(item){item.status='sent';item.sentAt=new Date().toISOString();item.providerId=sent.data.id;await write(path,latest.document,latest.revision);}}
 return {sent:true,invitation:{id,email,mode,expiresAt,status:'sent'}};
}
export async function loadDocumentReview({read,token}){
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail('Review link not found.',404);
 const saved=await read(tokenPath(token));if(!saved)throw fail('Review link not found.',404);
 const invite=saved.document;if(invite.revoked||invite.expiresAt<=Date.now())throw fail('This review link has expired or been revoked.',410);
 const doc=await read('owners/'+invite.owner+'/documents/'+invite.documentId+'/record.json');if(!doc)throw fail('Document not found.',404);
 const version=doc.document.versions.find(v=>v.id===doc.document.currentVersion);if(!version)throw fail('Document version not found.',404);
 const role=invite.mode==='edit'?'EDITOR':'REVIEWER';
 return {document:{id:doc.document.id,title:doc.document.filename,versionId:version.id,paragraphs:version.paragraphs,comments:invite.comments??[],mode:invite.mode,watermark:documentWatermarkFooter(doc.document.watermark,{role,documentTitle:doc.document.filename,reviewer:invite.email})}};
}
export async function submitDocumentReview({read,write,token,body}){
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail('Review link not found.',404);
 const tpath=tokenPath(token),saved=await read(tpath);if(!saved)throw fail('Review link not found.',404);
 const invite=saved.document;if(invite.revoked||invite.expiresAt<=Date.now())throw fail('Review link expired or revoked.',410);
 const path='owners/'+invite.owner+'/documents/'+invite.documentId+'/record.json',doc=await read(path);if(!doc)throw fail('Document not found.',404);
 const version=doc.document.versions.find(v=>v.id===doc.document.currentVersion);if(!version||body.versionId!==version.id)throw fail('The document has changed. Reload before submitting.',409);
 if(invite.mode==='suggest'){
  const comment=validateReviewComment(body,version.paragraphs);
  invite.comments=[...(invite.comments??[]),{...comment,author:invite.email,role:'reviewer'}];
  doc.document.comments=[...(doc.document.comments??[]),{...comment,author:invite.email,role:'reviewer',invitationId:invite.invitationId}];
  await write(path,doc.document,doc.revision);await write(tpath,invite,saved.revision);
  const ownerDoc=await read(path);if(ownerDoc){const item=ownerDoc.document.invitations.find(x=>x.id===invite.invitationId);if(item){item.status='submitted';item.submittedAt=new Date().toISOString();await write(path,ownerDoc.document,ownerDoc.revision);}}
  return {submitted:true,comment};
 }
 if(!Array.isArray(body.paragraphs)||body.paragraphs.length!==version.paragraphs.length||body.paragraphs.some((p,i)=>!p||p.id!==version.paragraphs[i].id||typeof p.text!=='string'||p.text.length>20000))throw fail('The proposed document revision is invalid.');
 const proposal={id:randomUUID(),invitationId:invite.invitationId,reviewer:invite.email,createdAt:new Date().toISOString(),baseVersion:version.id,paragraphs:body.paragraphs.map(p=>({id:p.id,text:p.text}))};
 invite.submissions=[...(invite.submissions??[]),proposal];doc.document.proposals=[...(doc.document.proposals??[]),proposal];doc.document.updatedAt=new Date().toISOString();
 await write(path,doc.document,doc.revision);await write(tpath,invite,saved.revision);
 const latest=await read(path);if(latest){const item=latest.document.invitations.find(x=>x.id===invite.invitationId);if(item){item.status='submitted';item.submittedAt=new Date().toISOString();await write(path,latest.document,latest.revision);}}
 return {submitted:true,proposalId:proposal.id};
}

export async function revokeDocumentInvitation({read,write,owner,documentID,invitationID}){
 const path='owners/'+owner+'/documents/'+documentID+'/record.json',saved=await read(path);
 if(!saved)throw fail('Document not found.',404);
 const item=saved.document.invitations?.find(x=>x.id===invitationID);
 if(!item)throw fail('Invitation not found.',404);
 if(item.tokenHash){const tokenRecord=await read('document-review-tokens/'+item.tokenHash+'.json');if(tokenRecord){tokenRecord.document.revoked=true;await write('document-review-tokens/'+item.tokenHash+'.json',tokenRecord.document,tokenRecord.revision);}}
 item.status='revoked';item.revokedAt=new Date().toISOString();
 await write(path,saved.document,saved.revision);
 return {revoked:true};
}
