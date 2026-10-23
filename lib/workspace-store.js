import { storageRevision } from './revision.js';
import { createHash } from 'node:crypto';
import { validateDraft, validateInterview } from './cloud-schema.js';
const conflict=()=>Object.assign(new Error('This record changed on another device. Choose which draft to keep.'),{status:409});
export async function saveWorkspace(read,write,path,body) {
  try {validateDraft(body?.study);if(body.revision!=null&&typeof body.revision!=='string')throw new Error('Invalid revision.');}catch(error){throw Object.assign(error,{status:400});}
  body={...body,revision:storageRevision(body.revision)};
  const existing=await read(path);
  if((existing?.revision??null)!==(body.revision??null))throw conflict();
  const document={study:body.study,savedAt:new Date().toISOString()};
  try {const revision=await write(path,document,body.revision);return {revision,savedAt:document.savedAt};}
  catch(error){if(error.name==='BlobPreconditionFailedError'||/already exists|ETag mismatch|precondition failed/i.test(error.message))throw conflict();throw error;}
}
export async function saveInterview(read,write,path,body) {
  try{validateInterview(body);}catch(error){throw Object.assign(error,{status:400});}
  const payloadHash=createHash('sha256').update(JSON.stringify(body)).digest('hex');
  const existing=await read(path);
  if(existing){if(existing.document.payloadHash===payloadHash)return {saved:true,id:body.id,savedAt:existing.document.savedAt};throw conflict();}
  const savedAt=new Date().toISOString();
  try {await write(path,{...body,payloadHash,savedAt});}
  catch(error){const retry=await read(path);if(!retry||retry.document.payloadHash!==payloadHash)throw error;}
  return {saved:true,id:body.id,savedAt};
}
