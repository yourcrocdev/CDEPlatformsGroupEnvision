import test from 'node:test';
import assert from 'node:assert/strict';
import { InterviewOutbox, submitted } from '../epq-survey-studio/src/sync.js';
const storage=()=>{const data=new Map();return {getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};};
test('offline partial survives a new outbox and only leaves device after receipt',async()=>{
  const device=storage(),record={id:'partial',answers:{Q1:97},status:'partial'};
  const offline=new InterviewOutbox(device,'owner',async()=>{throw new Error('offline');});
  assert.deepEqual(await offline.save(record),{queued:true});
  const received=[];const online=new InterviewOutbox(device,'owner',async r=>{received.push(r);return {savedAt:'2026-10-23T12:00:00Z'};});
  await online.flush();assert.deepEqual(received,[record]);assert.deepEqual(online.pending(),[]);
});
test('failed resubmission retains stable ID and owner queues are isolated',async()=>{
  const device=storage(),send=async()=>{throw new Error('offline');};
  const first=new InterviewOutbox(device,'one',send),other=new InterviewOutbox(device,'two',send);
  await first.save({id:'same'});await first.save({id:'same'});assert.equal(first.pending().length,1);assert.equal(other.pending().length,0);
});
test('unavailable device storage does not claim a safe offline save',async()=>{
  const outbox=new InterviewOutbox({getItem:()=>null,setItem:()=>{throw new Error('full');}},'owner',async()=>{});
  await assert.rejects(outbox.save({id:'one'}),/full/);
});
test('submission label uses the configured sync name',()=>assert.match(submitted('2026-10-23T12:00:00Z'),/^Submitted to the cloud - /));
