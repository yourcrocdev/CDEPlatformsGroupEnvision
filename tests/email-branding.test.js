import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultBranding,validateBranding,brandingOrDefault,studyWithBranding} from '../epq-survey-studio/src/email-branding.js';
import {readEmailBranding,saveEmailBranding} from '../lib/email-branding.js';
import {invitationEmail} from '../epq-survey-studio/src/invitation-email.js';
import {reviewDecisionEmail} from '../epq-survey-studio/src/review-decision-email.js';
import {initialStudy} from '../epq-survey-studio/src/questionnaire.js';
import {invitationTemplate} from '../lib/document-review-invitations.js';

const custom={brand:'Acme Research',product:'Review Desk',accent:'#112233',dark:'#223344',canvas:'#f0f0f0',card:'#ffffff',ink:'#111111',copyright:'© {year} Acme Research'};
function memory(){
  const store=new Map();
  return {
    read:async path=>store.has(path)?{document:structuredClone(store.get(path).doc),revision:store.get(path).rev}:null,
    write:async(path,doc,revision)=>{const current=store.get(path);if(current&&current.rev!==revision)throw new Error('precondition');if(!current&&revision)throw new Error('missing');const rev=String((current?+current.rev:0)+1);store.set(path,{doc:structuredClone(doc),rev});return rev;}
  };
}
const invite={origin:'https://example.com',token:'a'.repeat(64),expiresAt:1900000000000};
const review={decision:'approved',name:'R',comment:'ok',submittedAt:'2026-11-13T10:00:00Z',questions:{}};

test('branding validation trims, lowercases colours and rejects unsafe values',()=>{
  const result=validateBranding({...custom,brand:'  Acme Research ',accent:'#ABCDEF'});
  assert.equal(result.brand,'Acme Research');assert.equal(result.accent,'#abcdef');
  for(const bad of [{brand:''},{brand:'A\nB'},{brand:'x'.repeat(81)},{accent:'red'},{accent:'#12345'},{accent:'#123456;position:fixed'},{copyright:'x'.repeat(301)},{product:'x'.repeat(81)}])
    assert.throws(()=>validateBranding({...custom,...bad}),{code:'brandingInvalid'});
  assert.throws(()=>validateBranding(null),{code:'brandingInvalid'});
  assert.equal(validateBranding({...custom,product:''}).product,'');
});
test('unusable saved branding falls back to the CDE defaults field by field',()=>{
  const result=brandingOrDefault({brand:5,accent:'javascript:1',card:'#abcdef',copyright:'ok'});
  assert.equal(result.brand,defaultBranding.brand);assert.equal(result.accent,defaultBranding.accent);assert.equal(result.card,'#abcdef');assert.equal(result.copyright,'ok');
  assert.deepEqual(brandingOrDefault(null),{...defaultBranding});
});
test('saved branding is applied to invitation and decision emails; nothing saved changes nothing',()=>{
  const study={...structuredClone(initialStudy),ui:{inviteBrand:'Old brand',inviteAccent:'#ff0000',inviteFooter:'My own footer',decisionFooter:'My own decision footer'}};
  assert.equal(studyWithBranding(study,null),study);
  const branded=studyWithBranding(study,custom);
  assert.equal(study.ui.inviteBrand,'Old brand','the saved questionnaire is not modified');
  const email=invitationEmail(branded,invite);
  assert.match(email.html,/Acme Research · Review Desk/);assert.match(email.html,/#112233/);assert.doesNotMatch(email.html,/#ff0000|Old brand/);
  assert.match(email.html,/My own footer/);assert.match(email.text,/Acme Research$|© \d{4} Acme Research/m);
  const decision=reviewDecisionEmail(branded,{origin:'https://example.com',review});
  assert.match(decision.html,/Acme Research · Review Desk/);assert.match(decision.html,/#112233/);assert.match(decision.html,/My own decision footer/);
});
test('branding text is escaped in email output',()=>{
  const email=invitationEmail(studyWithBranding(structuredClone(initialStudy),{...custom,brand:'<script>x</script>',copyright:'<img src=x onerror=1>'}),invite);
  assert.doesNotMatch(email.html,/<script>x|<img src=x/);assert.match(email.html,/&lt;script&gt;/);
});
test('document invitations use saved branding and fall back safely',()=>{
  const ctx={documentTitle:'Protocol',mode:'suggest',expires:'soon',url:'https://example.test/document-review?token=t'};
  const result=invitationTemplate({},{...ctx,branding:custom,identity:'Dr A (Lead)'});
  assert.match(result.html,/Acme Research · Review Desk/);assert.match(result.html,/#112233/);assert.match(result.html,/Dr A \(Lead\)/);assert.doesNotMatch(result.html,/{year}/);
  const unsafe=invitationTemplate({},{...ctx,branding:{...custom,accent:'red;position:fixed',brand:'<b>x</b>'}});
  assert.doesNotMatch(unsafe.html,/position:fixed|<b>x/);assert.match(unsafe.html,/#008638/);
  assert.match(invitationTemplate({},ctx).html,/Envision/);assert.doesNotMatch(invitationTemplate({},ctx).html,/CDE/);
});
test('branding saves with revision checks and cannot be overwritten by a stale device',async()=>{
  const db=memory();
  assert.deepEqual(await readEmailBranding(db.read,'owner'),{branding:null,revision:null});
  const first=await saveEmailBranding(db.read,db.write,'owner',{branding:custom,revision:null});
  assert.equal(first.branding.brand,'Acme Research');
  await assert.rejects(()=>saveEmailBranding(db.read,db.write,'owner',{branding:custom,revision:null}),{code:'brandingConflict',status:409});
  const second=await saveEmailBranding(db.read,db.write,'owner',{branding:{...custom,brand:'Second'},revision:first.revision});
  assert.equal((await readEmailBranding(db.read,'owner')).branding.brand,'Second');
  await assert.rejects(()=>saveEmailBranding(db.read,db.write,'owner',{branding:custom,revision:first.revision}),{code:'brandingConflict'});
  await assert.rejects(()=>saveEmailBranding(db.read,db.write,'owner',{branding:{...custom,accent:'nope'},revision:second.revision}),{code:'brandingInvalid'});
});
test('branding is stored per owner',async()=>{
  const db=memory();await saveEmailBranding(db.read,db.write,'owner-a',{branding:custom,revision:null});
  assert.equal((await readEmailBranding(db.read,'owner-b')).branding,null);
});
