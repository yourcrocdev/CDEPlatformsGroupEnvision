import test from 'node:test';
import assert from 'node:assert/strict';
import { SessionDrafts } from '../epq-survey-studio/src/session-drafts.js';
import { saveSession,validateSession } from '../lib/interview-drafts.js';
import { initialStudy } from '../epq-survey-studio/src/questionnaire.js';
const id='c1a9a628-4f96-4e82-a776-123456789abc';
const session=()=>({id,study:structuredClone(initialStudy),phase:'interviewer',index:0,answers:{},isTest:true,startedAt:'2026-10-23T12:00:00Z',updatedAt:'2026-10-23T12:01:00Z',input:{questionCode:'CONSENT01',code:'1',text:'',refusal:false,selected:[]}});
const storage=()=>{const map=new Map();return {getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value)};};
const response=(body,status=200)=>({ok:status<400,status,json:async()=>body});
test('unfinished input survives offline saving and a fresh client',async()=>{
  const device=storage(),offline=async()=>{throw new Error('offline');};const a=new SessionDrafts(device,'owner',offline),s=session();
  assert.equal((await a.checkpoint(s)).queued,true);const b=new SessionDrafts(device,'owner',offline);
  assert.deepEqual(await b.load(id),s);assert.equal(b.entries()[id].dirty,true);assert.deepEqual(new SessionDrafts(device,'someone-else',offline).entries(),{});
});
test('draft revisions serialize and preserve newer local edits during upload',async()=>{
  const device=storage();let release;const received=[];const drafts=new SessionDrafts(device,'owner',async(url,options)=>{const body=JSON.parse(options.body);received.push(body);if(received.length===1)await new Promise(resolve=>release=resolve);return response({revision:String(received.length),savedAt:'2026-10-23T12:02:00Z'});});
  const first=drafts.checkpoint(session());await new Promise(resolve=>setTimeout(resolve,0));const next=session();next.input.code='2';next.updatedAt='2026-10-23T12:02:00Z';const second=drafts.checkpoint(next);release();await first;await second;
  assert.equal(received[1].revision,'1');assert.equal(received[1].session.input.code,'2');assert.equal(drafts.entries()[id].dirty,false);
});
test('conflicting cloud drafts cannot silently replace offline work',async()=>{
  const device=storage();const drafts=new SessionDrafts(device,'owner',async()=>response({revision:'new',session:session()}));drafts.put(id,{session:session(),revision:'old',dirty:true});
  await assert.rejects(drafts.load(id),/newer changes/);assert.equal(drafts.entries()[id].revision,'old');await drafts.load(id,true);assert.equal(drafts.entries()[id].revision,'new');assert.ok(device.getItem(drafts.key+':recovery:'+id));
});
test('submitted sessions cannot be resumed from a stale device copy',async()=>{
  const drafts=new SessionDrafts(storage(),'owner',async()=>response({error:'Already submitted'},410));drafts.capture(session());await assert.rejects(drafts.load(id),/submitted/);assert.equal(drafts.entries()[id],undefined);
});
test('cloud checkpoints are resumable and idempotent after a lost receipt',async()=>{
  let stored=null;const read=async path=>path.includes('/interviews/')?null:stored;const write=async(path,document)=>{stored={document:structuredClone(document),revision:'one'};return 'one';};const s=session();
  const saved=await saveSession(read,write,'owner',{session:s,revision:null});const retry=await saveSession(read,write,'owner',{session:s,revision:null});assert.equal(saved.revision,retry.revision);assert.deepEqual(stored.document.session,s);
  s.index=1;await assert.rejects(saveSession(read,write,'owner',{session:s,revision:'stale'}),e=>e.status===409);
});
test('submitted interviews reject further cloud checkpoints',async()=>{
  await assert.rejects(saveSession(async()=>({document:{}}),async()=>{},'owner',{session:session()}),e=>e.status===410);
});
test('draft input and navigation are validated',()=>{
  validateSession(session());assert.throws(()=>validateSession({...session(),phase:'complete'}));const s=session();s.input.selected={};assert.throws(()=>validateSession(s));
});
