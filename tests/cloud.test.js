import test from 'node:test';
import assert from 'node:assert/strict';
import { initialStudy } from '../epq-survey-studio/src/questionnaire.js';
import { saveWorkspace,saveInterview } from '../lib/workspace-store.js';
import { validateDraft,validateInterview,validSessionId } from '../lib/cloud-schema.js';
import { CloudDraft,responseCSV } from '../epq-survey-studio/src/cloud-client.js';
const study=structuredClone(initialStudy);
test('workspace library preserves additional questionnaires for older clients',async()=>{
  const db=memory(),other={...structuredClone(study),id:'additional',title:'Additional questionnaire'};
  const first=await saveWorkspace(db.read,db.write,'path',{study,library:[other],revision:null});
  await saveWorkspace(db.read,db.write,'path',{study:{...study,title:'Edited current'},revision:first.revision});
  assert.equal(db.get().document.library[0].id,'additional');assert.equal(db.get().document.study.title,'Edited current');
});
const record={id:'f05a93c3-5367-443b-a064-a16a2f55d252',completedAt:'2026-10-23T12:00:00Z',status:'completed',study,answers:{CONSENT01:'1',ATT01:'97',ATT02:99}};
function memory() {let value=null,revision=0;return {read:async()=>value,write:async(path,document,expected)=>{if((value?.revision??null)!==(expected??null))throw Object.assign(new Error('changed'),{name:'BlobPreconditionFailedError'});value={document,revision:String(++revision)};return value.revision;},get:()=>value};}
test('drafts may be incomplete, but cannot have malformed structures',()=>{
  const draft=structuredClone(study);draft.title='';draft.sections[0].questions[0].text='';assert.equal(validateDraft(draft),draft);
  assert.throws(()=>validateDraft({}));draft.sections[0].questions[0].options=null;assert.throws(()=>validateDraft(draft));
});
test('stale device edits cannot overwrite another device',async()=>{
  const db=memory();const a=await saveWorkspace(db.read,db.write,'path',{study,revision:null});
  await saveWorkspace(db.read,db.write,'path',{study:{...study,title:'new'},revision:a.revision});
  await assert.rejects(saveWorkspace(db.read,db.write,'path',{study,revision:a.revision}),e=>e.status===409);
  assert.equal(db.get().document.study.title,'new');
});
test('concurrent first saves do not silently overwrite',async()=>{
  const db=memory();const results=await Promise.allSettled([saveWorkspace(db.read,db.write,'path',{study,revision:null}),saveWorkspace(db.read,db.write,'path',{study,revision:null})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
});
test('an interview retry is idempotent and keeps the original questionnaire',async()=>{
  const db=memory();await saveInterview(db.read,db.write,'path',record);await saveInterview(db.read,db.write,'path',record);
  assert.equal(db.get().revision,'1');assert.equal(db.get().document.study.version,study.version);
  await assert.rejects(saveInterview(db.read,db.write,'path',{...record,answers:{CONSENT01:'2'}}),e=>e.status===409);
});
test('declined sessions cannot store answers; IDs cannot escape the owner path',()=>{
  assert.throws(()=>validateInterview({...record,status:'declined'}));assert.doesNotThrow(()=>validateInterview({...record,status:'declined',answers:{}}));
  assert.equal(validSessionId('../../another-owner'),false);
});
test('client serializes saves and advances revisions',async()=>{
  const calls=[];const client=new CloudDraft(async(url,options)=>{calls.push(JSON.parse(options.body));return Response.json({revision:String(calls.length),savedAt:'2026-10-23T12:00:00Z'});});
  await Promise.all([client.save(study),client.save({...study,title:'new'})]);assert.equal(calls[0].revision,null);assert.equal(calls[1].revision,'1');assert.equal(client.revision,'2');
});
test('a conflict blocks queued client saves instead of discarding remote edits',async()=>{
  let calls=0;const client=new CloudDraft(async()=>{calls++;return Response.json({error:'changed'},{status:409});});
  await assert.rejects(client.save(study));await assert.rejects(client.save(study));assert.equal(calls,1);assert.equal(client.conflict,true);
});
test('failed cloud writes never advance the saved revision',async()=>{
  const client=new CloudDraft(async()=>Response.json({error:'offline'},{status:503}));client.revision='old';await assert.rejects(client.save(study));assert.equal(client.revision,'old');
});
test('response CSV preserves refusal codes and neutralises formulas',()=>{
  const csv=responseCSV({...record,answers:{ATT01:97,ATT02:'=1+1'}});assert.ok(csv.includes('"97"'));assert.ok(csv.includes('"\'=1+1"'));
});
test('the default browser transport keeps the native fetch receiver',async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=function(){assert.equal(this,globalThis);return Promise.resolve(Response.json({study:null,revision:null}));};
  try {const client=new CloudDraft();assert.equal((await client.load()).revision,null);}finally{globalThis.fetch=original;}
});
import {storageRevision} from '../lib/revision.js';
import {interfaceTheme,interfaceText} from '../epq-survey-studio/src/appearance.js';
test('compressed download ETags use the same revision as conditional storage writes',()=>{
  assert.equal(storageRevision('W/"abc123"'),'"abc123"');assert.equal(storageRevision('"abc123"'),'"abc123"');
});
test('workspace text and colour settings validate and round trip',()=>{
  const customised={...study,ui:{menuOverview:'Home',appName:'Research'},theme:{primary:'#008638'}};
  validateDraft(customised);assert.equal(interfaceText(customised).menuOverview,'Home');assert.equal(interfaceTheme(customised).primary,'#008638');
  assert.throws(()=>validateDraft({...study,theme:{primary:'url(evil)'}}));assert.equal(interfaceTheme({theme:{primary:'invalid'}}).primary,'#008638');
});
