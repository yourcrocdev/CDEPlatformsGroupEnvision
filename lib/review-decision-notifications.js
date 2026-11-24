import { createHash } from 'node:crypto';
import {readResearcherProfile} from './researcher-profile.js';
import {readEmailBranding} from './email-branding.js';
import {studyWithBranding} from '../epq-survey-studio/src/email-branding.js';
import {studyWithIdentity} from '../epq-survey-studio/src/researcher-profile.js';
import { senderAddress, invitationStatus } from './mail-config.js';
import { reviewDecisionEmail } from '../epq-survey-studio/src/review-decision-email.js';
import { interfaceText } from '../epq-survey-studio/src/appearance.js';

const fail = (code, status=503) => Object.assign(new Error(code),{code,status});
export const decisionEventKey = (token,reviewId) => createHash('sha256').update(token + ':' + reviewId).digest('hex');
const eventPath = (owner,key) => `owners/${owner}/review-decision-emails/${key}.json`;
export async function decisionDeliveryStatus(read,owner,key) {
  try {
    const saved=await read(eventPath(owner,key));
    if (!saved) return {status:'pending'};
    if (saved.document.status==='sent') return {status:'sent',sentAt:saved.document.sentAt};
    return {status:Date.now()-saved.document.createdAt>23*60*60*1000?'expired':'pending'};
  } catch { return {status:'unavailable'}; }
}
export async function notifyReviewDecision(read,write,client,{owner,study,review,eventKey,origin},env=process.env) {
  const path=eventPath(owner,eventKey);
  let saved=await read(path);
  if (saved?.document.status==='sent') return {status:'sent',sentAt:saved.document.sentAt};
  // Read only this review's owner's workspace. Never enumerate private owners.
  const workspace=await read(`owners/${owner}/workspace.json`);
  const current=[workspace?.document.study,...(workspace?.document.library??[])].find(item=>item?.id===study.id);
  const template={...study,ui:current?.ui??study.ui};
  if (interfaceText(template).decisionNotificationsEnabled==='false') return {status:'disabled'};
  if (!saved) {
    const {profile}=await readResearcherProfile(read,owner),{branding}=await readEmailBranding(read,owner);
    const email=reviewDecisionEmail(studyWithBranding(studyWithIdentity(template,profile),branding),{origin,review});
    const payload={from:senderAddress(env),to:[profile.notificationEmail],...email};
    try {await write(path,{status:'pending',payload,createdAt:Date.now()});} catch { /* Concurrent retry may have claimed this event. */ }
    saved=await read(path);
  }
  if (!saved) throw fail('decisionEmailFailed');
  if (saved.document.status==='sent') return {status:'sent',sentAt:saved.document.sentAt};
  if (Date.now()-saved.document.createdAt>23*60*60*1000) throw fail('decisionEmailExpired',409);
  if (!(await invitationStatus(client,env)).ready) throw fail('inviteSetup');
  const result=await client.emails.send(saved.document.payload,{idempotencyKey:'envision-review-decision-'+eventKey});
  if (result.error||!result.data?.id) throw fail('decisionEmailFailed');
  const sentAt=new Date().toISOString();
  try {await write(path,{...saved.document,status:'sent',providerId:result.data.id,sentAt},saved.revision);}
  catch {
    const existing=await read(path);
    if (existing?.document.status!=='sent') throw fail('decisionEmailFailed');
    return {status:'sent',sentAt:existing.document.sentAt};
  }
  return {status:'sent',sentAt};
}
