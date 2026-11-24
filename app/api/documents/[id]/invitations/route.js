import { Resend } from 'resend';
import { ownerId, json, apiError, readJSON } from '../../../../../lib/api.js';
import { documentIO as io } from '../../../../../lib/document-io.js';
import { senderAddress } from '../../../../../lib/mail-config.js';
import { createDocumentInvitation } from '../../../../../lib/document-review-invitations.js';
import { readEmailBranding } from '../../../../../lib/email-branding.js';
import { readResearcherProfile } from '../../../../../lib/researcher-profile.js';
import { identityLabel } from '../../../../../epq-survey-studio/src/researcher-profile.js';
import { limited } from '../../../../../lib/rate-limit.js';
export const dynamic='force-dynamic';
export async function POST(request,{params}){
 try{
  const owner=await ownerId(request,true),{id}=await params,body=await readJSON(request);
  if(body.preview!==true)limited(request,'invitation-send',{limit:30,windowMs:3600000},owner);
  const {branding}=await readEmailBranding(io.read,owner),{profile}=await readResearcherProfile(io.read,owner);
  return json(await createDocumentInvitation({io,mail:body.preview===true?null:new Resend(process.env.RESEND_API_KEY),owner,documentID:id,body,from:body.preview===true?'':senderAddress(),branding,identity:identityLabel(profile),origin:new URL(request.url).origin}));
 }catch(error){return apiError(error);}
}
