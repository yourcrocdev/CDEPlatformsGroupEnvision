import test from 'node:test';
import assert from 'node:assert/strict';
import {readResearcherProfile,saveResearcherProfile,validateResearcherProfile,deploymentDefaults} from '../lib/researcher-profile.js';
import {publicIdentity,identityLabel,studyWithIdentity} from '../epq-survey-studio/src/researcher-profile.js';
import {initialStudy} from '../epq-survey-studio/src/questionnaire.js';
import {saveWorkspace} from '../lib/workspace-store.js';
import {isOwner} from '../lib/owner.js';
import {invitationEmail} from '../epq-survey-studio/src/invitation-email.js';
import {reviewDecisionEmail} from '../epq-survey-studio/src/review-decision-email.js';
import {manageReview,reviewerRequest} from '../lib/questionnaire-reviews.js';
import {notifyReviewDecision,decisionEventKey} from '../lib/review-decision-notifications.js';

const OWNER_EMAIL='owner@example.com';
process.env.ENVISION_OWNER_EMAIL=OWNER_EMAIL;
delete process.env.ENVISION_RESEARCHER_NAME;

function memory(){const data=new Map();let count=0;return {data,read:async path=>data.has(path)?structuredClone(data.get(path)):null,write:async(path,document,revision)=>{if((data.get(path)?.revision??null)!==(revision??null))throw new Error('ETag mismatch');const next=String(++count);data.set(path,{document:structuredClone(document),revision:next});return next;}};}
const profile={displayName:'Dr A Example',role:'Researcher Access Role',notificationEmail:'research-notifications@example.com'};

test('missing profile uses defaults without writing or changing existing data',async()=>{const db=memory();const result=await readResearcherProfile(db.read,'owner');assert.equal(result.profile.notificationEmail,OWNER_EMAIL);assert.equal(identityLabel(result.profile),'Researcher (Researcher Access Role)');assert.equal(db.data.size,0);});
test('profile saves globally and cannot be overwritten by a stale device',async()=>{const db=memory();const first=await saveResearcherProfile(db.read,db.write,'owner',{profile,revision:null});const updated=await saveResearcherProfile(db.read,db.write,'owner',{profile:{...profile,displayName:'Dr Example',role:'Lead researcher'},revision:first.revision});await assert.rejects(saveResearcherProfile(db.read,db.write,'owner',{profile,revision:first.revision}),error=>error.status===409);assert.equal((await readResearcherProfile(db.read,'owner')).profile.displayName,'Dr Example');assert.notEqual(first.revision,updated.revision);assert.equal((await readResearcherProfile(db.read,'another-owner')).profile.notificationEmail,OWNER_EMAIL);});
test('invalid profile values and email-header injection are rejected',()=>{for(const changes of [{displayName:''},{displayName:'Name\r\nBcc: x'},{role:'x'.repeat(121)},{notificationEmail:'bad'},{notificationEmail:'x@example.com\nBcc: y@example.com'}])assert.throws(()=>validateResearcherProfile({...profile,...changes}));assert.equal(validateResearcherProfile({...profile,notificationEmail:' Research@Example.com '}).notificationEmail,'research@example.com');});
test('saving or switching questionnaires leaves global profile and written text intact',async()=>{const db=memory();await saveResearcherProfile(db.read,db.write,'owner',{profile,revision:null});const before=await readResearcherProfile(db.read,'owner');const study=structuredClone(initialStudy);study.ui={inviteBody:'Keep this message exactly.'};await saveWorkspace(db.read,db.write,'owners/owner/workspace.json',{study,library:[],revision:null});assert.deepEqual(await readResearcherProfile(db.read,'owner'),before);assert.equal(db.data.get('owners/owner/workspace.json').document.study.ui.inviteBody,'Keep this message exactly.');});
test('identity includes only name and role and never grants access',()=>{assert.deepEqual(publicIdentity(profile),{displayName:profile.displayName,role:profile.role});const study=studyWithIdentity(initialStudy,profile);assert.equal(study.researcher.notificationEmail,undefined);assert.equal(initialStudy.researcher,undefined);assert.equal(isOwner({id:'outsider',role:profile.role,emailAddresses:[{emailAddress:profile.notificationEmail,verification:{status:'verified'}}]}),false);});
test('both email templates display the configured identity without replacing edited messages',()=>{const study=studyWithIdentity({...structuredClone(initialStudy),ui:{inviteBody:'My own invitation for {researcher}.',decisionBody:'My own reply from {identity}.'}},profile);const invitation=invitationEmail(study,{origin:'https://example.com',token:'a'.repeat(64),expiresAt:1900000000000});const decision=reviewDecisionEmail(study,{origin:'https://example.com',review:{name:'Reviewer',decision:'approved',comment:'OK',questions:{},submittedAt:'2026-11-13T10:00:00Z'}});assert.ok(invitation.html.includes('My own invitation for Dr A Example.'));assert.ok(decision.html.includes('My own reply from Dr A Example (Researcher Access Role).'));assert.ok(invitation.text.includes(identityLabel(profile)));assert.ok(!invitation.html.includes(profile.notificationEmail));});
test('public review identity is current but notification email remains private',async()=>{const db=memory();await saveWorkspace(db.read,db.write,'owners/owner/workspace.json',{study:structuredClone(initialStudy),revision:null});const saved=await db.read('owners/owner/workspace.json');const {link}=await manageReview(db.read,db.write,'owner',{action:'create',studyId:initialStudy.id,revision:saved.revision,access:'link',days:7});await saveResearcherProfile(db.read,db.write,'owner',{profile,revision:null});const loaded=await reviewerRequest(db.read,db.write,{action:'load',token:link.token});assert.deepEqual(loaded.study.researcher,publicIdentity(profile));assert.ok(!JSON.stringify(loaded).includes(profile.notificationEmail));assert.equal(loaded.study.sections[0].questions[0].text,initialStudy.sections[0].questions[0].text);});
test('decision mail recipient comes from owner settings, never the public review request',async()=>{const db=memory();const workspace=await saveWorkspace(db.read,db.write,'owners/owner/workspace.json',{study:structuredClone(initialStudy),revision:null});await saveResearcherProfile(db.read,db.write,'owner',{profile,revision:null});const {link}=await manageReview(db.read,db.write,'owner',{action:'create',studyId:initialStudy.id,revision:workspace.revision,access:'link',days:7});const review={id:'c1a9a628-4f96-4e82-a776-123456789abc',name:'Reviewer',decision:'approved',comment:'OK',questions:{},submittedAt:'2026-11-13T10:00:00Z'};const calls=[];const client={domains:{list:async()=>({data:{data:[{name:'example.com',status:'verified'}]}})},emails:{send:async payload=>{calls.push(payload);return {data:{id:'fake'}};}}};await notifyReviewDecision(db.read,db.write,client,{owner:'owner',study:initialStudy,review,eventKey:decisionEventKey(link.token,review.id),origin:'https://example.com'},{RESEND_API_KEY:'fixture',RESEND_EMAIL_DOMAIN:'example.com'});assert.deepEqual(calls[0].to,[profile.notificationEmail]);assert.ok(calls[0].html.includes(identityLabel(profile)));});

test('a delayed profile load cannot replace a newer loaded identity',async t=>{
  const {profileDashboard}=await import('../epq-survey-studio/src/profile-dashboard.js');
  const pending=[];t.mock.method(globalThis,'fetch',()=>new Promise(resolve=>pending.push(resolve)));
  const dashboard=profileDashboard({getStudy:()=>initialStudy,render:()=>{}});
  const earlier=dashboard.load(),later=dashboard.load();
  pending[1](Response.json({profile:{...profile,displayName:'Newer saved name'},revision:'new'}));await later;
  pending[0](Response.json({profile:{...profile,displayName:'Older saved name'},revision:'old'}));await earlier;
  assert.equal(dashboard.get().displayName,'Newer saved name');
});
test('deployment defaults come from configuration, not the repository',()=>{
  assert.deepEqual(deploymentDefaults({}),{displayName:'Researcher',role:'Researcher Access Role',notificationEmail:''});
  assert.deepEqual(deploymentDefaults({ENVISION_OWNER_EMAIL:' Owner@Example.com ',ENVISION_RESEARCHER_NAME:' Dr A Example '}),{displayName:'Dr A Example',role:'Researcher Access Role',notificationEmail:'owner@example.com'});
  assert.equal(deploymentDefaults({ENVISION_RESEARCHER_NAME:'Name\r\nBcc: x'}).displayName,'Researcher');
});
