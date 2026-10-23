import { validateDraft, validateInterview, validSessionId } from './cloud-schema.js';
import { storageRevision } from './revision.js';
const failure=(message,status)=>Object.assign(new Error(message),{status});
export function validateSession(session){
  if(!session||!validSessionId(session.id)||!['interviewer','participant','handover'].includes(session.phase)||!Number.isInteger(session.index)||session.index<0||session.index>10000)throw failure('Invalid interview draft.',400);
  validateDraft(session.study);
  validateInterview({id:session.id,status:'partial',completedAt:session.updatedAt,study:session.study,answers:session.answers,isTest:session.isTest});
  if(session.input!=null){const input=session.input;if(typeof input!=='object'||Array.isArray(input)||typeof input.questionCode!=='string'||typeof input.code!=='string'||typeof input.text!=='string'||typeof input.refusal!=='boolean'||!Array.isArray(input.selected)||input.selected.some(v=>typeof v!=='string'))throw failure('Invalid unfinished answer.',400);}
  return session;
}
export async function saveSession(read,write,owner,body){
  try{validateSession(body?.session);}catch(error){throw failure(error.message,400);}
  const session=body.session,path=`owners/${owner}/drafts/${session.id}.json`;
  if(await read(`owners/${owner}/interviews/${session.id}.json`))throw failure('This interview has already been submitted.',410);
  const existing=await read(path),revision=storageRevision(body.revision??null);
  if(existing&&JSON.stringify(existing.document.session)===JSON.stringify(session))return {revision:existing.revision,savedAt:existing.document.savedAt};
  if((existing?.revision??null)!==revision)throw failure('This interview was edited on another device. Reload the cloud draft before continuing; your device copy is kept.',409);
  const savedAt=new Date().toISOString();
  try{return {revision:await write(path,{session,savedAt},revision),savedAt};}
  catch(error){if(error.name==='BlobPreconditionFailedError'||/already exists|ETag mismatch|precondition failed/i.test(error.message))throw failure('This interview was edited on another device. Your device copy is kept.',409);throw error;}
}
