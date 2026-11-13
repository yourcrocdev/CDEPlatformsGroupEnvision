import test from 'node:test';
import assert from 'node:assert/strict';
import { initialStudy } from '../epq-survey-studio/src/questionnaire.js';
import { reviewDecisionEmail } from '../epq-survey-studio/src/review-decision-email.js';
import { manageReview, reviewerRequest } from '../lib/questionnaire-reviews.js';
import { notifyReviewDecision, decisionEventKey, decisionDeliveryStatus } from '../lib/review-decision-notifications.js';
import { OWNER_EMAIL } from '../lib/owner.js';

const env={RESEND_API_KEY:'fixture-not-used-on-network',RESEND_EMAIL_DOMAIN:'envision-prod.cdeplatformsgroup.com'};
const review={id:'c1a9a628-4f96-4e82-a776-123456789abc',name:'External reviewer',decision:'approved',comment:'Clear and ready.',questions:{CONSENT01:'Keep this wording.'}};
async function fixture(ui={}) {
  const data=new Map();let sequence=0;
  const read=async path=>data.has(path)?structuredClone(data.get(path)):null;
  const write=async(path,document,revision)=>{
    if((data.get(path)?.revision??null)!==(revision??null))throw new Error('ETag mismatch');
    const next=String(++sequence);data.set(path,{document:structuredClone(document),revision:next});return next;
  };
  const study={...structuredClone(initialStudy),ui:{inviteBody:'Keep my invitation message.',...ui}};
  data.set('owners/owner/workspace.json',{document:{study,library:[]},revision:'workspace'});
  const {link}=await manageReview(read,write,'owner',{action:'create',studyId:study.id,revision:'workspace',access:'link',days:7});
  const calls=[];
  const client={domains:{list:async()=>({data:{data:[{name:env.RESEND_EMAIL_DOMAIN,status:'verified'}]}})},emails:{send:async(payload,options)=>{calls.push({payload,options});return {data:{id:'fixture-mail-id'}};}}};
  const onDecision=event=>notifyReviewDecision(read,write,client,{...event,origin:'https://envision-prod.cdeplatformsgroup.com'},env);
  const submit=(changes={})=>reviewerRequest(read,write,{...review,...changes,action:'submit',token:link.token},async()=>null,{onDecision});
  return {data,read,write,study,link,client,calls,onDecision,submit};
}

test('decision templates use separate approved and changes-requested copy, logo and current colours',()=>{
  const study={...structuredClone(initialStudy),ui:{decisionSubjectApproved:'Ready: {study}',decisionSubjectChanges:'Revisions: {study}',decisionBody:'{reviewer}: {decision}\n{comment}',inviteAccent:'#123456'}};
  const approved=reviewDecisionEmail(study,{origin:'https://envision-prod.cdeplatformsgroup.com',review:{...review,submittedAt:'2026-11-13T10:00:00Z'}});
  const changes=reviewDecisionEmail(study,{origin:'https://envision-prod.cdeplatformsgroup.com',review:{...review,decision:'changes_requested',submittedAt:'2026-11-13T10:00:00Z'}});
  assert.ok(approved.subject.startsWith('Ready:'));assert.ok(changes.subject.startsWith('Revisions:'));
  assert.ok(approved.html.includes('/assets/cde-brand.png'));assert.ok(approved.html.includes('#123456'));
  assert.ok(approved.html.includes('#review-feedback'));assert.ok(approved.text.includes('Keep this wording.'));
});
test('decision email escapes comments and rejects unsafe origins',()=>{
  const study=structuredClone(initialStudy);study.ui={decisionSubjectApproved:'Subject\r\nBcc: x',decisionBody:'{comment}'};
  const email=reviewDecisionEmail(study,{origin:'https://example.com',review:{...review,name:'<script>name</script>',comment:'<img src=x onerror=alert(1)>',submittedAt:'2026-11-13T10:00:00Z'}});
  assert.ok(email.html.includes('&lt;img'));assert.ok(!email.html.includes('<script>'));
  assert.ok(!email.subject.includes('\n'));
  assert.throws(()=>reviewDecisionEmail(study,{origin:'javascript:alert(1)',review}));
});
test('a saved decision emails only the configured owner and preserves all questionnaire/invitation text',async()=>{
  const f=await fixture({decisionSubjectApproved:'My approved subject: {study}',decisionBody:'My reply from {reviewer}.'});
  const original=structuredClone(f.data.get('owners/owner/workspace.json'));
  const result=await f.submit({to:'attacker@example.com',owner:'other',answers:{CONSENT01:'2'}});
  assert.equal(result.notification,'sent');assert.equal(f.calls.length,1);
  assert.deepEqual(f.calls[0].payload.to,[OWNER_EMAIL]);
  assert.ok(f.calls[0].payload.subject.startsWith('My approved subject:'));
  assert.ok(f.calls[0].payload.html.includes('My reply from External reviewer.'));
  assert.deepEqual(f.data.get('owners/owner/workspace.json'),original);
  assert.equal(result.to,undefined);
  const saved=await manageReview(f.read,f.write,'owner',{action:'load',studyId:f.study.id});
  assert.equal(saved.link.reviews.length,1);assert.equal(saved.link.reviews[0].notification.status,'sent');
  assert.equal(saved.link.reviews[0].answers,undefined);
  assert.deepEqual(await f.submit(),result);assert.equal(f.calls.length,1);
});
test('changes requested selects the editable changes template',async()=>{
  const f=await fixture({decisionSubjectChanges:'Please revise {study}'});
  await f.submit({decision:'changes_requested',comment:'Please clarify this.'});
  assert.ok(f.calls[0].payload.subject.startsWith('Please revise'));
});
test('email failure never loses feedback; retry uses the same frozen message and event key',async()=>{
  const f=await fixture();let count=0;
  f.client.emails.send=async(payload,options)=>{f.calls.push({payload,options});return ++count===1?{error:{name:'fixture-error'}}:{data:{id:'mail-id'}};};
  const first=await f.submit();assert.equal(first.notification,'pending');
  const stored=await manageReview(f.read,f.write,'owner',{action:'load',studyId:f.study.id});
  assert.equal(stored.link.reviews.length,1);assert.equal(stored.link.reviews[0].notification.status,'pending');
  f.data.get('owners/owner/workspace.json').document.study.ui.decisionBody='Edited after uncertain send';
  const retry=await f.submit();assert.equal(retry.notification,'sent');
  assert.equal(f.calls.length,2);assert.deepEqual(f.calls[0],f.calls[1]);
  assert.equal((await manageReview(f.read,f.write,'owner',{action:'load',studyId:f.study.id})).link.reviews.length,1);
});
test('disabled notifications and unverified senders do not send or discard the decision',async()=>{
  const disabled=await fixture({decisionNotificationsEnabled:'false'});
  assert.equal((await disabled.submit()).notification,'disabled');assert.equal(disabled.calls.length,0);
  const unverified=await fixture();
  unverified.client.domains.list=async()=>({data:{data:[{name:env.RESEND_EMAIL_DOMAIN,status:'pending'}]}});
  assert.equal((await unverified.submit()).notification,'pending');assert.equal(unverified.calls.length,0);
  assert.equal((await manageReview(unverified.read,unverified.write,'owner',{action:'load',studyId:unverified.study.id})).link.reviews.length,1);
});
test('expired uncertain notifications stop instead of duplicating an old email',async()=>{
  const f=await fixture();f.client.emails.send=async()=>({error:{}});
  await f.submit();const key=decisionEventKey(f.link.token,review.id);
  f.data.get('owners/owner/review-decision-emails/'+key+'.json').document.createdAt=0;
  assert.equal((await decisionDeliveryStatus(f.read,'owner',key)).status,'expired');
  await assert.rejects(f.onDecision({owner:'owner',study:f.study,review,eventKey:key}),error=>error.code==='decisionEmailExpired');
});
test('invalid or revoked public links cannot trigger decision emails',async()=>{
  const f=await fixture();
  await manageReview(f.read,f.write,'owner',{action:'revoke',studyId:f.study.id,token:f.link.token});
  await assert.rejects(f.submit(),error=>error.status===410);assert.equal(f.calls.length,0);
});

test('turning notifications off also pauses retries of an existing pending email',async()=>{
  const f=await fixture();f.client.emails.send=async()=>({error:{}});
  assert.equal((await f.submit()).notification,'pending');
  f.data.get('owners/owner/workspace.json').document.study.ui.decisionNotificationsEnabled='false';
  let called=false;f.client.emails.send=async()=>{called=true;return {data:{id:'unexpected'}};};
  assert.equal((await f.submit()).notification,'disabled');assert.equal(called,false);
});

test('decision copyright and disclaimer are independently editable without changing saved wording',()=>{
  const study={...structuredClone(initialStudy),ui:{decisionBody:'My own decision text.',decisionCopyright:'© {year} Example study',decisionDisclaimer:'Do not share <feedback>.'}};
  const before=structuredClone(study);
  const email=reviewDecisionEmail(study,{origin:'https://example.com',review:{...review,submittedAt:'2026-11-13T10:00:00Z'}});
  assert.ok(email.html.includes('data-email-logo-container bgcolor="#ffffff"'));
  assert.ok(email.html.includes('My own decision text.'));assert.ok(email.html.includes('Do not share &lt;feedback&gt;.'));
  assert.match(email.text,/© \d{4} Example study/);assert.deepEqual(study,before);
});
