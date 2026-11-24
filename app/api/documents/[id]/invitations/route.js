import { Resend } from 'resend';
import { ownerId, json, apiError, readJSON } from '../../../../../lib/api.js';
import { readPrivate, writePrivate } from '../../../../../lib/cloud-storage.js';
import { senderAddress } from '../../../../../lib/mail-config.js';
import { createDocumentInvitation } from '../../../../../lib/document-review-invitations.js';
import { readEmailBranding } from '../../../../../lib/email-branding.js';
import { readResearcherProfile } from '../../../../../lib/researcher-profile.js';
import { identityLabel } from '../../../../../epq-survey-studio/src/researcher-profile.js';
export const dynamic='force-dynamic';
export async function POST(request,{params}){
 try{
  const owner=await ownerId(request,true),{id}=await params,body=await readJSON(request);
  const from=senderAddress(),{branding}=await readEmailBranding(readPrivate,owner),{profile}=await readResearcherProfile(readPrivate,owner);
  return json(await createDocumentInvitation({read:readPrivate,write:writePrivate,mail:new Resend(process.env.RESEND_API_KEY),owner,documentID:id,body,from,branding,identity:identityLabel(profile),origin:new URL(request.url).origin}));
 }catch(error){return apiError(error);}
}
