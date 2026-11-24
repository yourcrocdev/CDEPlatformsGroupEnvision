import {publicIdentity} from '../epq-survey-studio/src/researcher-profile.js';
import { createHash,randomBytes } from 'node:crypto';
import { validateSession } from './interview-drafts.js';
import { visibleQuestions,responseRecord,shouldShow } from '../epq-survey-studio/src/engine.js';
import { validateSelection } from '../epq-survey-studio/src/response-codes.js';
import { participantCode } from '../epq-survey-studio/src/survey-codes.js';
import { isFreeEntry,cleanFreeAnswer } from '../epq-survey-studio/src/question-types.js';
import { saveInterview } from './workspace-store.js';
const fail=(text,status=400)=>Object.assign(new Error(text),{status});
export const tokenHash=token=>createHash('sha256').update(token).digest('hex');
const fingerprint=session=>tokenHash(JSON.stringify({study:session.study,answers:session.answers}));
const indexPath=(owner,id)=>`owners/${owner}/private-links/${id}.json`;
export function privateStudy(session){
  const source=session.study,privateCodes=new Set(source.sections.flatMap(s=>s.questions.filter(q=>q.privateMode).map(q=>q.code)));
  let sections=source.sections.map(s=>({id:s.id,title:s.title,participantIntro:s.participantIntro??'',questions:s.questions.filter(q=>q.privateMode&&(!q.routing||privateCodes.has(q.routing.source)||shouldShow(q,session.answers))).map(q=>({...q,instruction:'',beforeScript:'',routing:q.routing&&privateCodes.has(q.routing.source)?q.routing:null}))})).filter(s=>s.questions.length);
  for(let i=0;i<privateCodes.size;i++){const included=new Set(sections.flatMap(s=>s.questions.map(q=>q.code)));const next=sections.map(s=>({...s,questions:s.questions.filter(q=>!q.routing||included.has(q.routing.source))})).filter(s=>s.questions.length);if(next.reduce((n,s)=>n+s.questions.length,0)===included.size)break;sections=next;}
  const wording=Object.fromEntries(Object.entries(source.wording??{}).filter(([key])=>['participantPart','questionnaire','completionTitle','completionMessage','back','continue','required','optional','questionCount','yourAnswer','refusal','requiredError'].includes(key)));
  return {id:source.id,title:source.title,...(source.researcher?{researcher:publicIdentity(source.researcher)}:{}),description:'Private questionnaire',version:source.version,sections,wording:{...wording,returnDevice:'Keep your participant code if you may wish to withdraw your responses.',exit:'Close questionnaire'}};
}
export async function manageLink(read,write,owner,id,action='create'){
  const path=indexPath(owner,id),index=await read(path);
  if(action==='revoke'){if(index)await write(path,{...index.document,revoked:true},index.revision);return {revoked:true};}
  const saved=await read(`owners/${owner}/drafts/${id}.json`);if(!saved)throw fail('Save the interview draft first.',404);
  const session=saved.document.session;validateSession(session);
  if(session.phase!=='handover')throw fail('Complete the researcher questions and reach the handover before creating a link.');
  if(await read(`owners/${owner}/interviews/${id}.json`))throw fail('This interview has already been submitted.',410);
  for(const q of visibleQuestions(session.study,session.answers).filter(q=>!q.privateMode)){const answer=session.answers[q.code];if(q.required&&(answer==null||answer===99))throw fail('Complete the required interviewer questions first.');if(q.endsInterviewUnless!=null&&String(answer)!==String(q.endsInterviewUnless))throw fail('The required consent checks have not been passed.');}
  if(!privateStudy(session).sections.length)throw fail('This questionnaire has no private questions.');
  const signature=fingerprint(session);
  if(index&&!index.document.revoked&&index.document.expiresAt>Date.now()&&index.document.signature===signature)return {token:index.document.token,expiresAt:index.document.expiresAt,participantCode:session.participantCode??participantCode(id)};
  const token=randomBytes(32).toString('hex'),hash=tokenHash(token),expiresAt=Date.now()+7*24*60*60*1000;
  await write(`private-links/${hash}.json`,{owner,id,expiresAt,signature,source:session,progress:null,submitted:false});
  await write(path,{token,hash,expiresAt,signature,revoked:false},index?.revision);
  return {token,expiresAt,participantCode:session.participantCode??participantCode(id)};
}
async function context(read,token){
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail('This private link is not valid.',404);
  const hash=tokenHash(token),path=`private-links/${hash}.json`,stored=await read(path);if(!stored)throw fail('This private link is not valid.',404);
  const link=stored.document,index=await read(indexPath(link.owner,link.id));
  if(!index||index.document.revoked||index.document.hash!==hash||link.expiresAt<Date.now())throw fail('This private link has expired or was withdrawn. Please contact the researcher.',410);
  const final=await read(`owners/${link.owner}/interviews/${link.id}.json`);
  if(final){if(final.document.privateLinkId!==hash)throw fail('This interview has already been completed.',410);return {completed:true,savedAt:final.document.savedAt};}
  const draft=await read(`owners/${link.owner}/drafts/${link.id}.json`);
  if(!draft||draft.document.session.phase!=='handover'||fingerprint(draft.document.session)!==link.signature)throw fail('The researcher has updated this interview. Please request a new link.',409);
  return {link,path,revision:stored.revision,hash};
}
export function validatePrivateAnswers(study,answers){
  if(!answers||typeof answers!=='object'||Array.isArray(answers))throw fail('Invalid private answers.');
  const questions=new Map(study.sections.flatMap(s=>s.questions).map(q=>[q.code,q]));
  for(const [key,value]of Object.entries(answers)){const q=questions.get(key);if(!q)throw fail('This answer is outside the private questionnaire.');if(value==null)continue;if(isFreeEntry(q.type)){if(Array.isArray(value))throw fail('Select one answer.');try{cleanFreeAnswer(q,value);}catch{throw fail('Invalid '+q.type+' answer.');}}else{const values=Array.isArray(value)?value:[value];if(q.type!=='multi'&&Array.isArray(value))throw fail('Select one answer.');const allowed=new Set([...q.options.map(o=>String(o.code)),...(q.allowRefusal?['97']:[])]);if(values.some(v=>!['string','number'].includes(typeof v)||!allowed.has(String(v))))throw fail('Invalid answer option.');validateSelection(q,values);}}
  return Object.fromEntries(visibleQuestions(study,answers).filter(q=>answers[q.code]!=null).map(q=>[q.code,answers[q.code]]));
}
export async function participantRequest(read,write,body){
  const ctx=await context(read,body.token);if(ctx.completed)return ctx;
  const {link,path,revision,hash}=ctx,study=privateStudy(link.source),code=link.source.participantCode??participantCode(link.id);
  if(body.action==='load')return {study,participantCode:code,sessionId:link.id,progress:link.progress,revision,expiresAt:link.expiresAt,isTest:link.source.isTest};
  if(!['save','submit'].includes(body.action))throw fail('Invalid private questionnaire action.');
  const progress=body.progress;if(!progress||!Number.isInteger(progress.index)||progress.index<0||progress.index>10000||typeof progress.updatedAt!=='string'||!Number.isFinite(Date.parse(progress.updatedAt)))throw fail('Invalid questionnaire progress.');
  let answers;try{answers=validatePrivateAnswers(study,progress.answers);}catch(error){throw fail(error.message);}
  if(progress.input!=null){const input=progress.input,codes=new Set(study.sections.flatMap(s=>s.questions.map(q=>q.code)));if(typeof input!=='object'||!codes.has(input.questionCode)||typeof input.code!=='string'||typeof input.text!=='string'||input.text.length>20000||typeof input.refusal!=='boolean'||!Array.isArray(input.selected)||input.selected.some(v=>typeof v!=='string'))throw fail('Invalid unfinished answer.');}
  const clean={answers,index:progress.index,input:progress.input??null,updatedAt:progress.updatedAt};
  if(body.action==='save'){
    if(JSON.stringify(link.progress)===JSON.stringify(clean))return {revision,savedAt:link.savedAt};
    if(body.revision!==revision)throw fail('This questionnaire was saved in another tab. Reload the link before continuing.',409);
    const savedAt=new Date().toISOString();try{return {revision:await write(path,{...link,progress:clean,savedAt},revision),savedAt};}catch(error){if(/ETag|precondition|already exists/i.test(error.message))throw fail('This questionnaire changed in another tab. Your device copy is kept.',409);throw error;}
  }
  if(body.revision!==revision)throw fail('The draft changed before submission. Reload this link; your device copy is kept.',409);
  for(const q of visibleQuestions(study,answers))if(q.required&&answers[q.code]==null)throw fail('Please complete the required question.');
  const record={id:link.id,participantCode:code,startedAt:link.source.startedAt,completedAt:progress.updatedAt,status:'completed',isTest:link.source.isTest,study:link.source.study,answers:responseRecord(link.source.study,{...Object.fromEntries(link.source.study.sections.flatMap(s=>s.questions).filter(q=>!q.privateMode&&link.source.answers[q.code]!=null).map(q=>[q.code,link.source.answers[q.code]])),...answers}),privateLinkId:hash};
  return {...await saveInterview(read,write,`owners/${link.owner}/interviews/${link.id}.json`,record),completed:true};
}
