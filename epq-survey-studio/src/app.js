import {profileDashboard} from './profile-dashboard.js';
import {QUESTION_TYPES,TYPE_NAMES,isFreeEntry} from './question-types.js';
import {TEMPLATES,studyFromTemplate,studyFromCSV,newVersionOf} from './survey-templates.js';
import {brandingDashboard} from './branding-dashboard.js';
import {identityLabel,studyWithIdentity} from './researcher-profile.js';
import { reviewDashboard } from './questionnaire-review-dashboard.js';
import { mountQuestionnaireReview } from './questionnaire-review-view.js';
import {reviseSectionScripts} from './section-scripts.js';
import { createEPQStudy } from './epq-study.js';
import { SessionDrafts } from './session-drafts.js';
import { sectionForQuestion } from './interviewer-script.js';
import { InterviewOutbox, submitted } from './sync.js';
import { uiFieldGroups, themeFields, interfaceText, interfaceTheme, buttonTextKeys, uiDefaults } from './appearance.js';
import { CloudDraft, responseCSV } from './cloud-client.js';
import { launchInterview } from './interview.js';
import { initialStudy, flattenQuestions, createEmptyQuestion, routingDescription } from './questionnaire.js';
import { wordingFields, wording, responseOptions, studyProblems, importStudy, loadDraft, codebookCSV } from './study-tools.js';
import { documentDashboard } from './document-dashboard.js';
import { codingDashboard } from './coding-dashboard.js';
import { tallyPanel } from './tally-panel.js';
import { headerMarkup, sidebarMarkup, studyTabsMarkup, interviewTabsMarkup, inStudy } from './shell.js';
import { homeDashboard } from './home-dashboard.js';
import { statsCSV, spssSyntax, rScript, dictionaryCSV } from './stats-export.js';

export function mountWorkspace(app,{owner="owner"}={}) {
const restored = loadDraft(localStorage);
const state = { library:restored.library??[], study: restored.study, tab: location.hash === '#review-feedback' ? 'test' : 'home', interviewTab:'list', selected: 0, history: [], future: [], message: restored.warning ?? (restored.savedAt ? 'Draft restored from this device' : 'New draft'), filter: '', cloudReady:false, cloudPending:restored.cloudPending??false, conflict:false, offline:false, interviews:[], archiveCursor:null, archiveLoaded:false, baseRevision:restored.cloudRevision??null, running:false };
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const text=key=>interfaceText(state.study)[key];
const t=key=>esc(text(key));
const labelText=label=>{const key=Object.keys(uiDefaults).find(key=>key.endsWith('Label')&&uiDefaults[key]===label);return key?text(key):label;};
function applyTheme(){for(const [key,value]of Object.entries(interfaceTheme(state.study)))document.body.style.setProperty('--workspace-'+key,value);}
const qs = () => flattenQuestions(state.study);
const selected = () => qs()[state.selected];
const field = (label, key, value, long = false) => `<label>${esc(labelText(label))}${long ? `<textarea rows="3" data-field="${key}">${esc(value)}</textarea>` : `<input data-field="${key}" value="${esc(value)}">`}</label>`;
function checkpoint() { state.history.push(JSON.stringify(state.study)); if (state.history.length > 50) state.history.shift(); state.future = []; }
const cloud=new CloudDraft();
const outbox=new InterviewOutbox(localStorage,owner,sendInterview);
const sessions=new SessionDrafts(localStorage,owner);
state.drafts=[];state.draftCursor=null;state.draftError="";
let stopInterview;
let saveTimer, disposed=false;
const profileTools=profileDashboard({getStudy:()=>state.study,render:()=>{if(!disposed&&!state.running)render();}});
const brandingTools=brandingDashboard({render:()=>{if(!disposed&&!state.running)render();}});
const tallyTools = tallyPanel({ render:()=>{if(!disposed&&!state.running)render();}, getStudy:()=>state.study });
const codingTools = codingDashboard({ render:()=>{if(!disposed&&!state.running)render();}, status, getStudy:()=>state.study });
const homeTools = homeDashboard({ getStudy:()=>state.study, getDraftCount:()=>Object.keys(sessions.entries()).length||state.drafts.length, getPendingCount:()=>outbox.pending().length, go:target=>goHome(target) });
const documentTools = documentDashboard({ render:()=>{if(!disposed&&!state.running)render();}, status });
const reviewTools = reviewDashboard({ getStudy:()=>state.study, saveCloud, getRevision:()=>state.baseRevision,getProfile:()=>profileTools.get(),getBranding:()=>brandingTools.get(),
  ready:()=>state.cloudReady&&!state.conflict, status, render:()=>{if(!disposed&&!state.running)render();},
  preview:()=>{state.running=true;stopInterview=mountQuestionnaireReview(app,studyWithIdentity(structuredClone(state.study),profileTools.get()),{onBack:()=>{state.running=false;render();}});}
});

function status(text) {if(disposed)return;state.message=text;const el=app.querySelector('#save-status');if(el)el.textContent=text;}
function localSave() {
  try {localStorage.setItem('cde-survey-draft',JSON.stringify({study:state.study,library:state.library,savedAt:new Date().toISOString(),cloudRevision:state.baseRevision,cloudPending:state.cloudPending}));}
  catch {status('Device backup unavailable — keep a JSON copy.');}
}
async function saveCloud() {
  clearTimeout(saveTimer);
  if(!state.cloudReady||state.conflict)throw new Error('Choose which draft to keep before saving.');
  status('Saving to cloud…');
  try {
    const result=await cloud.save(state.study,state.library);
    if(disposed)return;
    state.offline=false;state.baseRevision=result.revision;
    if(JSON.stringify(result.study)===JSON.stringify(state.study))state.cloudPending=false;
    localSave();status(state.cloudPending?'More changes waiting to save…':'Questionnaire saved to CDESync - '+new Date(result.savedAt).toLocaleString('en-GB'));
  }catch(error){state.offline=true;state.conflict=cloud.conflict;status(error.message+' Local copy kept.');if(!disposed)render();throw error;}
}
function persist() {
  state.cloudPending=true;localSave();status('Saved on this device · waiting for cloud');
  if(state.cloudReady&&!state.conflict){clearTimeout(saveTimer);saveTimer=setTimeout(()=>saveCloud().catch(()=>{}),4000);}
}
async function hydrate() {
  state.cloudReady=false;render();
  try {
    const remote=await cloud.load();
    if(!state.cloudPending)state.library=remote.library??[];
    if(disposed)return;
    const device=loadDraft(localStorage);
    const localExists=Boolean(device.savedAt);
    const localDiffers=JSON.stringify(state.study)!==JSON.stringify(remote.study);
    if(remote.study && localExists && localDiffers && (device.cloudPending || !Object.hasOwn(device,'cloudRevision')) && device.cloudRevision!==remote.revision) {
      state.conflict=true;cloud.conflict=true;status('Two drafts found. Choose which one to keep.');
    } else if(remote.study && !device.cloudPending) {state.baseRevision=remote.revision;state.study=remote.study;state.cloudPending=false;localSave();status('Cloud draft loaded');}
    else if(remote.study && device.cloudPending && device.cloudRevision===remote.revision){state.cloudPending=true;status('Local edits ready to sync');}
    else if(!remote.study){status('No cloud draft yet · edit or choose Save to CDESync');}
    state.offline=false;
  }catch(error){if(disposed)return;state.offline=true;status(error.message+' Working from the device copy.');}
  state.cloudReady=true;render();
  if(state.tab==='test')reviewTools.load();
  if(state.cloudPending&&!state.conflict&&!state.offline)saveCloud().catch(()=>{});
}
async function archive(more=false) {
  try {
    const response=await fetch('/api/interviews'+(more&&state.archiveCursor?'?cursor='+encodeURIComponent(state.archiveCursor):''),{cache:'no-store'});
    const body=await response.json();if(!response.ok)throw new Error(body.error);
    state.interviews=more?[...state.interviews,...body.interviews]:body.interviews;state.archiveCursor=body.cursor;state.archiveLoaded=true;if(!state.running&&!disposed)render();
  }catch(error){status(error.message??'Could not load interviews.');}
}
function change(fn) { checkpoint(); fn(); persist(); render(); }
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content],{type}));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const button = (action, label, extra = '') => `<button class="button" type="button" data-action="${action}" ${extra}>${esc(buttonTextKeys[action.split(':')[0]]?text(buttonTextKeys[action.split(':')[0]]):label)}</button>`;
function render() {
  applyTheme();
  state.selected = Math.max(0, Math.min(state.selected, qs().length - 1));
  app.innerHTML = `${headerMarkup({productName:t('appName'),person:identityLabel(profileTools.get()),signOut:button('sign-out','Sign out')})}<div class="shell">${sidebarMarkup({tab:state.tab,t})}<div class="shell-main"><div class="study-bar"><div><div class="eyebrow">${t('workspaceLabel')}</div><strong>${esc(state.study.title||'Untitled study')}</strong><span id="save-status" role="status">${esc(state.message)}</span></div><div class="study-actions">${button('save-cloud','Save to CDESync',!state.cloudReady||state.conflict?'disabled':'')}<button class="button primary" data-action="run" ${!state.cloudReady?'disabled':''}>${t('start')}</button></div></div><main class="content workspace-content">${state.conflict?`<div class="cloud-notice" role="alert"><strong>There’s another version in the cloud.</strong><p>Your device copy is safe. Download a backup before choosing which version to use.</p>${button('json','Download device copy')} ${button('use-cloud','Use cloud version')} ${button('keep-local','Keep this device version')}</div>`:''}${state.offline?`<div class="cloud-notice">Cloud connection needs attention. Your edits remain on this device. ${button('reconnect','Reconnect')}</div>`:''}${inStudy(state.tab)?`${studyTabsMarkup({tab:state.tab,t})}<div class="editor-toolbar" ${!state.cloudReady?'inert':''}><div></div><div class="editor-tools">${button('undo','Undo',state.history.length?'':'disabled')}${button('redo','Redo',state.future.length?'':'disabled')}<details class="file-menu"><summary>${t('fileMenu')} <span>⌄</span></summary><div>${button('json','Download questionnaire')}${button('import','Import questionnaire')}${button('csv','Export codebook')}</div></details></div></div>`:''}<input type="file" id="import-file" accept=".json,application/json" hidden><section class="workspace-page" ${!state.cloudReady?'inert':''}>${current()}</section></main></div></div>`;
  bind();
}
function current(){return (state.tab==='interviews'&&state.interviewTab==='list'?draftPanel():'')+currentPage();}
function draftPanel(){const pending=new Set(outbox.pending().map(r=>r.id)),merged=new Map(state.drafts.map(r=>[r.id,r]));for(const [id,entry]of Object.entries(sessions.entries())){const s=entry.session;merged.set(id,{id,title:s.study.title,version:s.study.version,phase:s.phase,index:s.index,isTest:s.isTest,savedAt:entry.savedAt,deviceAt:s.updatedAt,dirty:entry.dirty});}const rows=[...merged.values()].filter(r=>!pending.has(r.id));return `<section class="panel dashboard-drafts"><div class="section-heading"><h2>Interviews in progress</h2>${button('refresh-drafts','Refresh drafts')}</div><p class="muted small">Drafts are not submitted. Continue from the last saved question.</p>${state.draftError?`<p role="alert">${esc(state.draftError)}</p>`:''}${rows.length?rows.map(r=>`<article class="draft-row"><div><strong>${esc(r.title)}</strong><p class="muted small">${r.isTest?'Practice · ':''}${esc(r.id.slice(0,8))} · ${esc(r.phase==='participant'?'Participant answers':r.phase==='handover'?'At handover':'Researcher interview')} · Question ${r.index+1}</p><p class="muted small">${r.dirty?'Newer device copy — waiting for CDESync':r.savedAt?'Draft saved to CDESync - '+esc(new Date(r.savedAt).toLocaleString('en-GB')):'Saved on this device'}</p></div><div>${button('resume-interview:'+r.id,'Continue interview')}${button('draft-recovery:'+r.id,'Device recovery JSON')}${button('resume-cloud:'+r.id,'Continue cloud version')}${button('delete-draft:'+r.id,'Delete draft')}</div></article>`).join(''):'<p class="muted">No interviews in progress.</p>'}${state.draftCursor?button('more-drafts','Load more drafts'):''}</section>`;}
async function loadSessions(more=false){try{const response=await fetch('/api/interview-drafts'+(more&&state.draftCursor?'?cursor='+encodeURIComponent(state.draftCursor):''),{cache:'no-store'});const body=await response.json();if(!response.ok)throw new Error(body.error);for(const id of body.submittedIds??[])if(!sessions.entries()[id]?.dirty)sessions.remove(id);state.drafts=more?[...state.drafts,...body.drafts]:body.drafts;state.draftCursor=body.cursor;state.draftError='';}catch(error){state.draftError='Cloud drafts unavailable. Device drafts can still be continued. '+error.message;}if(!disposed&&!state.running)render();}
async function startNewInterview(practice){if(state.running)return;state.running=true;try{await profileTools.ensure();if(state.conflict)throw new Error('Resolve the questionnaire conflict before starting.');if(state.cloudPending)await saveCloud();else{try{const remote=await cloud.load();
    if(!state.cloudPending)state.library=remote.library??[];if(remote.study){state.study=remote.study;state.baseRevision=remote.revision;localSave();}}catch{}}const errors=studyProblems(state.study);if(errors.length){state.running=false;state.tab='checks';render();return;}startSession(state.study,{practice});}catch(error){state.running=false;status(error.message);render();}}
function startSession(study,options={}){if(!options.resume)study={...studyWithIdentity(study,profileTools.get()),interviewerName:profileTools.get().displayName};state.running=true;stopInterview=launchInterview(app,study,()=>{state.running=false;render();loadSessions();},saveInterview,{...options,onCheckpoint:(session,remote)=>sessions.checkpoint(session,remote),onShare:id=>privateLink(id),onUseDevice:id=>privateLink(id,'revoke')});}
async function resumeSession(id,cloudOnly=false){if(state.running)return;state.running=true;try{if(outbox.pending().some(r=>r.id===id))throw new Error('This interview is waiting for final submission and cannot be resumed.');const session=await sessions.load(id,cloudOnly);startSession(session.study,{resume:session});}catch(error){state.running=false;state.draftError=error.message;render();}}
async function openStudy(id){if(state.conflict)return status('Resolve the cloud conflict first.');try{if(state.cloudPending)await saveCloud();else{const remote=await cloud.load();if(remote.study)state.study=remote.study;state.library=remote.library??[];state.baseRevision=remote.revision;}const incoming=state.library.find(s=>s.id===id);if(!incoming)return;state.library=state.library.filter(s=>s.id!==state.study.id);state.library.push(structuredClone(state.study));state.study=structuredClone(incoming);state.selected=0;state.history=[];state.future=[];state.cloudPending=true;localSave();await saveCloud();state.tab='overview';render();}catch(error){status(error.message);render();}}
async function adoptStudy(incoming,message){if(state.conflict)return status('Resolve the cloud conflict first.');if(state.library.length>=49)return status('The library is full (50 questionnaires). Remove one first.');try{if(state.cloudPending)await saveCloud();else{const remote=await cloud.load();if(remote.study)state.study=remote.study;state.library=remote.library??[];state.baseRevision=remote.revision;}state.library=state.library.filter(s=>s.id!==state.study.id);state.library.push(structuredClone(state.study));state.study=incoming;state.selected=0;state.history=[];state.future=[];state.cloudPending=true;localSave();await saveCloud();state.tab='overview';render();status(message);}catch(error){status(error.message);render();}}
async function installEPQ(){if(state.library.some(s=>s.sourceDocument))return;try{if(state.cloudPending)await saveCloud();else{const remote=await cloud.load();if(remote.study)state.study=remote.study;state.library=remote.library??[];state.baseRevision=remote.revision;}if(!state.library.some(s=>s.id===state.study.id))state.library.push(structuredClone(state.study));state.library.push(createEPQStudy());state.cloudPending=true;localSave();await saveCloud();render();}catch(error){status(error.message);render();}}
async function privateLink(id,action='create'){const response=await fetch('/api/private-links',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action})});const body=await response.json();if(!response.ok)throw new Error(body.error);return body.token?{...body,url:location.origin+'/participate#token='+body.token}:body;}
function currentPage() {
  if(state.tab==='home')return homeTools.markup();
  if(state.tab==='documents')return documentTools.markup();
  if(state.tab==='coding')return codingTools.markup();
  if(state.tab==='profile')return profileTools.markup()+brandingTools.markup();
  if(state.tab==='test')return reviewTools.markup();
  if(state.tab==='library')return `<div class="page-heading"><h1>Questionnaires</h1><p>Keep separate questionnaires here. Opening one keeps the current questionnaire in this library.</p></div><section class="panel"><h2>Provided EPQ questionnaire</h2><p>Interview sections A–G, handover, and all 18 private questions. Random variable codes retain the original question references. Complete the bracketed storage, withdrawal and support details before fieldwork.</p>${button('install-epq',state.library.some(s=>s.sourceDocument)?'Added to library':'Add provided EPQ questionnaire',state.library.some(s=>s.sourceDocument)?'disabled':'')}</section><section class="panel"><h2>Start a new questionnaire</h2><p class="muted">Begin from a template, import your own instrument from a spreadsheet, or save the current questionnaire as a new version. Your current questionnaire stays in this library.</p><div class="form-grid"><label>Template<select id="template-choice">${TEMPLATES.map(item=>`<option value="${item.id}">${esc(item.title)} — ${esc(item.description)}</option>`).join('')}</select></label></div><div class="footer-actions">${button('new-from-template','Create from template')}${button('import-instrument','Import from spreadsheet (CSV)')}${button('new-version','Save current as a new version')}</div><input id="instrument-file" type="file" accept=".csv,text/csv" hidden><details><summary>Spreadsheet format</summary><p class="muted">First row: <code>section, code, question, type, options, required, note</code>. Only <code>question</code> is needed. Types: single, multi, scale, text, number, date. Options look like <code>1=Yes; 2=No</code>; plain labels are numbered from 1.</p></details></section>${[state.study,...state.library.filter(s=>s.id!==state.study.id)].map(s=>`<article class="panel"><h2>${esc(s.title)}</h2><p>${esc(s.description)}</p><p class="muted">${s.sections.flatMap(s=>s.questions).length} fields · version ${esc(s.version)}${s.basedOn?` · based on version ${esc(s.basedOn.version)} of ${esc(s.basedOn.title)}`:''}</p>${s.id===state.study.id?'<strong>Current questionnaire</strong>':button('open-study:'+s.id,'Open questionnaire')}</article>`).join('')}`;

  if(state.tab==='appearance')return `<div class="page-heading"><h1>Appearance & workspace text</h1><p>Edit menu names, headings, buttons and colours. Interview and participant text lives in Screen wording.</p></div><section class="panel appearance-panel"><div class="section-heading"><h2>Brand colours</h2>${button('reset-appearance','Restore logo colours & default labels')}</div><p class="muted small">Font: Bricolage Grotesque. Colour changes preview as you edit and save with the questionnaire.</p><div class="theme-grid">${Object.entries(themeFields).map(([key,[label]])=>`<label>${esc(label)}<div class="colour-pair"><input type="color" data-field="theme.${key}" value="${interfaceTheme(state.study)[key]}" aria-label="${esc(label)} picker"><input data-field="theme.${key}" value="${interfaceTheme(state.study)[key]}" aria-label="${esc(label)} hex code" maxlength="7"></div></label>`).join('')}</div></section><div class="appearance-groups">${Object.entries(uiFieldGroups).map(([name,fields],i)=>`<details class="panel" ${i===0?'open':''}><summary>${esc(name)} <span class="muted small">${Object.keys(fields).length} labels</span></summary><div class="appearance-fields">${Object.entries(fields).map(([key,[label]])=>field(label,'ui.'+key,text(key),key.endsWith('Description')||key.endsWith('Text'))).join('')}</div></details>`).join('')}</div>`;

  if(state.tab==='overview')return `<div class="overview-hero"><div><div class="eyebrow">${t('studyLabel')}</div><h1>${esc(state.study.title||'Untitled study')}</h1><p>${esc(state.study.description||'Build a questionnaire, run an interview and keep the results together.')}</p><div class="overview-actions">${button('edit-questions','Edit questionnaire')}${button('open-checks','Check before interviewing')}<button class="button" data-action="open-test">${t('testTitle')}</button></div></div><div class="overview-stamp"><span>${esc(state.study.version)}</span><small>${t('versionLabel')}</small></div></div><div class="overview-metrics"><div><strong>${qs().length}</strong><span>${t('questionsMetric')}</span></div><div><strong>${qs().filter(q=>!q.privateMode).length}</strong><span>${t('researcherMetric')}</span></div><div><strong>${qs().filter(q=>q.privateMode).length}</strong><span>${t('participantMetric')}</span></div></div><div class="overview-grid"><article><div class="eyebrow">${t('prepareLabel')}</div><h2>${t('prepareTitle')}</h2><p>${t('prepareText')}</p>${button('edit-questions','Open questionnaire')}</article><article><div class="eyebrow">${t('interviewLabel')}</div><h2>${t('interviewTitle')}</h2><p>${t('interviewText')}</p>${button('run','Start interview')} ${button('practice','Practice run')}</article><article><div class="eyebrow">${t('resultsLabel')}</div><h2>${t('resultsTitle')}</h2><p>${t('resultsText')}</p>${button('open-interviews','View interviews')}</article></div>`;
  if(state.tab==='interviews')return `<div class="page-heading"><h1>${t('archiveTitle')}</h1><p>${t('archiveDescription')}</p></div>${interviewTabsMarkup(state.interviewTab)}${state.interviewTab!=='list'?'':`<div class="archive-actions"><p>${outbox.pending().length} responses waiting on this device</p>${button('sync-pending','Save to CDESync')}${button('refresh-interviews','Refresh')}</div>`}${state.interviewTab==='export'?`<section class="panel"><h2>Statistical export</h2><p class="muted">Responses to the current questionnaire (version ${esc(state.study.version)}) as a numeric data file, with SPSS syntax, an R script and a data dictionary. Practice and declined interviews are left out.</p><div class="footer-actions">${button('stats:data','Data (CSV)')}${button('stats:spss','SPSS syntax')}${button('stats:r','R script')}${button('stats:dictionary','Data dictionary (CSV)')}</div></section>`:''}${state.interviewTab==='tally'?tallyTools.markup():''}${state.interviewTab!=='list'?'':`${!state.archiveLoaded?'<div class="empty-state">Load your saved interviews using Refresh.</div>':!state.interviews.length?'<div class="empty-state"><h2>No interviews saved yet</h2><p>Finish an interview to create the first record.</p></div>':`<div class="panel table-wrap"><table><thead><tr><th>Study</th><th>Session</th><th>Saved</th><th>Download</th></tr></thead><tbody>${state.interviews.map(item=>`<tr><td>${esc(item.title)}<div class="muted small">${esc(item.version)} · ${item.isTest?'Practice · '+esc(item.status):esc(item.status)}${item.source==='tally'?' · Tally':''}</div></td><td><code>${esc(item.participantCode??item.id.slice(0,8))}</code></td><td>${esc(submitted(item.savedAt))}</td><td>${button('interview-json:'+item.id,'JSON')} ${button('interview-csv:'+item.id,'CSV')} ${button('interview-pdf:'+item.id,'PDF')} ${button('delete-interview:'+item.id,'Delete')}</td></tr>`).join('')}</tbody></table></div>${state.archiveCursor?button('more-interviews','Load more'):''}`}`}`;

  if (state.tab === 'study') return `<section class="panel"><h2>Section scripts</h2><p>Refresh the EPQ interviewer scripts and private handover to match each section. Your existing consent introduction and study details are kept. You can undo this change.</p>${button('revise-scripts','Update EPQ section scripts')}</section><div class="page-heading"><h1>${t('studyTitle')}</h1><p>${t('studyDescription')}</p></div><div class="panel editor-stack">${field('Study title','study.title',state.study.title)}${field('Description','study.description',state.study.description,true)}<div class="form-grid">${field('Study ID','study.id',state.study.id)}${field('Version','study.version',state.study.version)}<div><p>${esc(identityLabel(profileTools.get()))}</p><button class="button" data-tab="profile">${t('profileTitle')}</button></div></div></div><div class="section-heading"><h2>${t('sectionsTitle')}</h2>${button('add-section','Add section')}</div>${state.study.sections.map((s,i)=>`<div class="panel section-row">${field('Section name',`section.${i}`,s.title)}${field('Interviewer script',`section-script.${i}`,s.interviewerScript??'',true)}${field('Participant section introduction',`participant-intro.${i}`,s.participantIntro??'',true)}<span class="muted">${s.questions.length} questions</span>${button(`delete-section:${i}`,'Remove',s.questions.length?'disabled title="Move or delete the questions first"':'')}</div>`).join('')}`;
  if (state.tab === 'wording') return `<div class="page-heading"><h1>${t('wordingTitle')}</h1><p>${t('wordingDescription')}</p></div><div class="panel editor-stack">${Object.entries(wordingFields).map(([key,[label]])=>field(label,`wording.${key}`,wording(state.study)[key], /handover|Message|Note|Fallback|Help|Declined/.test(key))).join('')}</div>`;
  if (state.tab === 'checks') { const errors = studyProblems(state.study); return `<div class="page-heading"><h1>${t('checksTitle')}</h1><p>${t('checksDescription')}</p></div><div class="panel"><h2>${errors.length ? `${errors.length} things to check` : 'Ready to try'}</h2>${errors.length?`<ul>${errors.map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`:'<p>All codes and routing references pass the checks. Run through the interview to check the wording.</p>'}${button('run','Try interview')}</div>`; }
  if (state.tab === 'codebook') return `<div class="page-heading"><h1>${t('codebookTitle')}</h1><p>${esc(state.study.title)} · Version ${esc(state.study.version)}</p></div><div class="panel table-wrap"><table><thead><tr><th>Variable</th><th>Question and instructions</th><th>Answer codes</th><th>Mode and routing</th></tr></thead><tbody>${qs().map(q=>`<tr><td><code>${esc(q.code)}</code><div>${esc(q.sourceRef??'')}</div></td><td>${esc(q.text)}<p class="muted">${esc(q.instruction)}</p></td><td>${responseOptions(state.study,q).map(o=>`<div><code>${esc(o.code)}</code> ${esc(o.label)}</div>`).join('')||'Free text'}</td><td>${q.privateMode?'Self-completion':'Interview'}<p>${esc(routingDescription(q))}</p>${q.endsInterviewUnless!=null?`Continue only on ${esc(q.endsInterviewUnless)}`:''}</td></tr>`).join('')}</tbody></table></div>`;
  return builder();
}
function builder() {
  const q = selected();
  return `<div class="page-heading"><h1>${t('questionsTitle')}</h1><p>${t('questionsDescription')}</p></div><div class="builder-grid"><aside class="panel question-navigation"><label>${t('searchLabel')}<input id="question-search" type="search" value="${esc(state.filter)}" placeholder="${t('searchPlaceholder')}"></label><p class="muted small">Sections run in the order shown. Choose a question to edit it.</p><div class="question-list">${state.study.sections.map((section,sectionIndex)=>`<section class="builder-section"><div class="section-heading"><h2>${esc(section.title)}</h2><span>${section.questions.length}</span></div>${field('Section name','section.'+sectionIndex,section.title)}<div class="section-order">${button('section-up:'+sectionIndex,'Earlier',sectionIndex?'':'disabled')}${button('section-down:'+sectionIndex,'Later',sectionIndex<state.study.sections.length-1?'':'disabled')}</div>${section.questions.map(item=>{const i=qs().indexOf(item);return `<button class="question-item ${i===state.selected?'active':''}" data-select="${i}" ${`${item.code} ${item.text}`.toLowerCase().includes(state.filter.toLowerCase())?'':'hidden'}><span class="code">${esc(item.sourceRef?item.sourceRef+' · ':'')}${esc(item.code)} · ${item.privateMode?'Participant':'Researcher'}</span><span class="label">${esc(item.text||'Untitled question')}</span></button>`;}).join('')}${!section.questions.length?'<p class="muted small">No questions in this section.</p>':''}${button('add-in-section:'+sectionIndex,'Add question')}</section>`).join('')}</div>${button('add-section','Add section')}</aside>${q?`<section class="panel editor-stack"><details class="section-script-editor" open><summary>Interviewer script · ${esc(sectionForQuestion(state.study,q)?.title)}</summary><p class="muted small">Write the words you want to follow or read aloud for this section. Shown to the researcher during this section, or at handover for participant sections. Individual question prompts go in Interviewer note below.</p>${field('Your script for this section','section-script.'+state.study.sections.indexOf(sectionForQuestion(state.study,q)),sectionForQuestion(state.study,q)?.interviewerScript??'',true)}</details><div class="question-actions"><span class="muted">Question ${state.selected+1} of ${qs().length}</span><div>${button('up','Move up',state.selected?'':'disabled')}${button('down','Move down',state.selected<qs().length-1?'':'disabled')}${button('duplicate','Duplicate')}${button('delete','Delete')}</div></div><div class="form-grid">${field('Original question reference','question.sourceRef',q.sourceRef??'')}${field('Variable code','question.code',q.code)}<label>${t('typeLabel')}<select data-field="question.type">${TYPE_NAMES.map(t=>`<option value="${t}" ${q.type===t?'selected':''}>${QUESTION_TYPES[t]}</option>`).join('')}</select></label><label>${t('modeLabel')}<select data-field="question.privateMode"><option value="false" ${!q.privateMode?'selected':''}>${t('researcherMode')}</option><option value="true" ${q.privateMode?'selected':''}>${t('participantMode')}</option></select></label><label>${t('sectionLabel')}<select data-field="question.section">${state.study.sections.map((s,i)=>`<option value="${i}" ${s.questions.includes(q)?'selected':''}>${esc(s.title)}</option>`).join('')}</select></label></div>${field('Question wording','question.text',q.text,true)}${field('Interviewer note','question.instruction',q.instruction,true)}${field('Read aloud before this question','question.beforeScript',q.beforeScript??'',true)}${field('Participant note','question.participantNote',q.participantNote??'',true)}${q.type==='multi'?field('Maximum choices (blank means no limit)','question.maxSelections',q.maxSelections??'')+field('Codes that must be selected alone (comma-separated)','question.exclusiveCodes',(q.exclusiveCodes??[]).join(',')):''}<div class="check-grid">${[['required','Answer required'],['allowRefusal','Allow refusal (97)'],['sensitive','Sensitive topic']].map(([key,label])=>`<label class="check-card"><input type="checkbox" data-field="question.${key}" ${q[key]?'checked':''}>${esc(labelText(label))}</label>`).join('')}</div>${q.type==='number'||q.type==='date'?field(q.type==='date'?'Earliest allowed date (year-month-day, optional)':'Smallest allowed number (optional)','question.min',q.min??'')+field(q.type==='date'?'Latest allowed date (year-month-day, optional)':'Largest allowed number (optional)','question.max',q.max??''):''}${isFreeEntry(q.type)?'':`<div><div class="section-heading"><h2>${t('codesTitle')}</h2>${button('add-option','Add answer')}</div><div class="option-head"><span>Code</span><span>Answer shown to participant</span></div>${q.options.map((o,i)=>`<div class="option-row"><input data-field="option.${i}.code" value="${esc(o.code)}" aria-label="Answer ${i+1} code"><input data-field="option.${i}.label" value="${esc(o.label)}" aria-label="Answer ${i+1} wording">${button(`remove-option:${i}`,'×',`aria-label="Remove answer ${i+1}"`)}</div>`).join('')}</div>`}<div class="routing"><h2>${t('routingTitle')}</h2><div class="routing-grid"><label>${t('earlierLabel')}<select data-field="routing.source"><option value="">Always ask</option>${qs().slice(0,state.selected).map(x=>`<option value="${esc(x.code)}" ${q.routing?.source===x.code?'selected':''}>${esc(x.code)}</option>`).join('')}</select></label><label>${t('conditionLabel')}<select data-field="routing.operator">${[['equals','equals'],['not-equals','does not equal'],['greater','is greater than'],['includes-any','includes any of these comma-separated codes']].map(([v,l])=>`<option value="${v}" ${q.routing?.operator===v?'selected':''}>${l}</option>`).join('')}</select></label>${field('Answer code','routing.value',q.routing?.value??'')}</div></div><details ${q.endsInterviewUnless!=null?'open':''}><summary>End interview based on this answer</summary><p class="muted">For consent or eligibility: only this code lets the interview continue. Leave blank to continue on any answer.</p>${field('Continue only on code','question.endsInterviewUnless',q.endsInterviewUnless??'')}</details><p class="muted small">Edits save as you type. Use “Check questionnaire” before starting.</p></section>`:'<div class="panel"><h2>No questions yet</h2><p>Add a question to get started.</p></div>'}</div>`;
}
function moveQuestion(q, targetSection, position) {
  const old = state.study.sections.find(s=>s.questions.includes(q)); old.questions.splice(old.questions.indexOf(q),1);
  targetSection.questions.splice(position,0,q); state.selected=qs().indexOf(q);
}
function uniqueCode(){let value;do{value=crypto.randomUUID().replaceAll('-','').slice(0,10).toUpperCase();}while(qs().some(q=>q.code==='Q'+value));return value;}
function edit(el) {
  const parts=el.dataset.field.split('.'), value=el.type==='checkbox'?el.checked:el.value, q=selected();
  if(parts[0]==='ui'){state.study.ui??={};state.study.ui[parts[1]]=value;}
  if(parts[0]==='theme'){if(!/^#[a-f0-9]{6}$/i.test(value)){status('Use a six-digit colour code, such as #008638.');return;}state.study.theme??={};state.study.theme[parts[1]]=value;applyTheme();}
  if(parts[0]==='study') state.study[parts[1]]=value;
  if(parts[0]==='wording') { state.study.wording ??= {}; state.study.wording[parts[1]]=value; }
  if(parts[0]==='section') state.study.sections[Number(parts[1])].title=value;
  if(parts[0]==='participant-intro')state.study.sections[Number(parts[1])].participantIntro=value;
  if(parts[0]==='section-script')state.study.sections[Number(parts[1])].interviewerScript=value;
  if(parts[0]==='option') q.options[Number(parts[1])][parts[2]]=value;
  if(parts[0]==='routing') {
    if(parts[1]==='source' && !value) q.routing=null;
    else { q.routing ??= {source:'',operator:'equals',value:''}; q.routing[parts[1]]=value; }
  }
  if(parts[0]==='question') {
    const key=parts[1];
    if(key==='section') { const s=state.study.sections[Number(value)]; moveQuestion(q,s,s.questions.length); }
    else if(key==='code') { const old=q.code; q.code=value.trim().toUpperCase(); qs().forEach(item=>{if(item.routing?.source===old)item.routing.source=q.code;}); }
    else if(key==='endsInterviewUnless') { if(value==='') delete q.endsInterviewUnless; else q.endsInterviewUnless=value; }
    else q[key]=key==='privateMode'?value==='true':value;
  }
  if(parts[0]==='question'&&parts[1]==='maxSelections'){if(value.trim())q.maxSelections=Number(value);else delete q.maxSelections;}
  if(parts[0]==='question'&&parts[1]==='exclusiveCodes')q.exclusiveCodes=value.split(',').map(v=>v.trim()).filter(Boolean);
  persist();
}
function bind() {
  documentTools.bind(app);
  codingTools.bind(app);
  tallyTools.bind(app);
  homeTools.bind(app);
  document.querySelectorAll('[data-interview-tab]').forEach(el=>el.onclick=()=>{state.interviewTab=el.dataset.interviewTab;render();});
  profileTools.bind(app);
  brandingTools.bind(app);
  reviewTools.bind(app);
  document.querySelectorAll('[data-tab]').forEach(el=>el.onclick=()=>{state.tab=el.dataset.tab;render();if(state.tab==='documents')documentTools.load();if(state.tab==='coding')codingTools.load();if(state.tab==='home')homeTools.load(render);if(state.tab==='interviews')tallyTools.load();if(state.tab==='interviews')archive();if(state.tab==='test')reviewTools.load();if(state.tab==='profile'){profileTools.load();brandingTools.load();}});
  document.querySelectorAll('[data-select]').forEach(el=>el.onclick=()=>{state.selected=Number(el.dataset.select);render();});
  document.querySelectorAll('[data-field]').forEach(el=>{
    el.onfocus=checkpoint;
    el.oninput=()=>edit(el);
    el.onchange=()=>{ if(el.tagName==='SELECT') {edit(el);render();} };
  });
  document.querySelector('#question-search')?.addEventListener('input',event=>{
    state.filter=event.target.value;
    document.querySelectorAll('[data-select]').forEach(el=>{ const q=qs()[Number(el.dataset.select)];el.hidden=!`${q.code} ${q.text}`.toLowerCase().includes(state.filter.toLowerCase()); });
  });
  document.querySelectorAll('[data-action]').forEach(el=>el.onclick=()=>action(el.dataset.action));
  const instrumentFile=document.querySelector('#instrument-file');if(instrumentFile)instrumentFile.onchange=async event=>{const file=event.target.files[0];if(!file)return;if(file.size>2_000_000)return status('That file is too large to import.');try{adoptStudy(studyFromCSV(await file.text(),file.name.replace(/\.[^.]+$/,'').slice(0,120)||'Imported questionnaire'),'Imported. Check the questions, then use “Check questionnaire”.');}catch(error){status('Import failed: '+error.message);}};
  document.querySelector('#import-file').onchange=async event=>{
    const file=event.target.files[0]; if(!file)return;
    try {const incoming=importStudy(await file.text());if(!confirm(`Replace the current draft with “${incoming.title}”? You can undo this.`))return;change(()=>{state.study=incoming;state.selected=0;});}
    catch(error){state.message=`Import failed: ${error.message}`;render();}
  };
}
function goHome(target){
  if(target==='start'){if(state.cloudReady)startNewInterview(false);return;}
  const tab={ 'new-questionnaire':'library', 'interviews-tally':'interviews' }[target]??target;
  state.tab=tab;if(target==='interviews-tally')state.interviewTab='tally';else if(tab==='interviews')state.interviewTab='list';
  render();if(tab==='documents')documentTools.load();if(tab==='coding')codingTools.load();if(tab==='interviews'){tallyTools.load();archive();}
}
function action(name) {
  const [kind,arg]=name.split(':'), q=selected();
  if(kind==='revise-scripts'){try{return change(()=>{state.study=reviseSectionScripts(state.study);});}catch(error){status(error.message);return;}}
  if(kind==='install-epq')return installEPQ();
  if(kind==='stats')return exportStats(arg);
  if(kind==='new-from-template'){try{return adoptStudy(studyFromTemplate(document.querySelector('#template-choice').value),'New questionnaire created from a template.');}catch(error){return status(error.message);}}
  if(kind==='new-version')return adoptStudy(newVersionOf(state.study),'Saved as a new version. The earlier version is in the library.');
  if(kind==='import-instrument')return document.querySelector('#instrument-file').click();
  if(kind==='open-study')return openStudy(arg);
  if(kind==='undo'||kind==='redo') {const from=kind==='undo'?state.history:state.future,to=kind==='undo'?state.future:state.history;if(!from.length)return;to.push(JSON.stringify(state.study));state.study=JSON.parse(from.pop());persist();render();return;}
  if(kind==='reset-appearance')return change(()=>{state.study.theme={};state.study.ui={};});
  if(kind==='edit-questions'){state.tab='questions';render();return;}
  if(kind==='open-test'){state.tab='test';render();reviewTools.load();return;}
  if(kind==='open-checks'){state.tab='checks';render();return;}
  if(kind==='open-interviews'){state.tab='interviews';render();archive();return;}
  if(kind==='save-cloud')return saveCloud().catch(()=>{});
  if(kind==='reconnect')return hydrate();
  if(kind==='use-cloud'||kind==='keep-local')return resolveConflict(kind);
  if(kind==='delete-interview'||kind==='delete-draft'){
    const draft=kind==='delete-draft';
    if(!confirm(draft?'Delete this unfinished interview, including its saved answers? This cannot be undone.':'Delete this saved interview and its answers permanently? Download it first if you need a copy. This cannot be undone.'))return;
    return (async()=>{
      try{
        const response=await fetch((draft?'/api/interview-drafts/':'/api/interviews/')+encodeURIComponent(arg),{method:'DELETE'}),body=await response.json().catch(()=>({}));
        if(!response.ok&&!(draft&&response.status===404))throw new Error(body.error??'Could not delete.');
        sessions.remove(arg);state.drafts=state.drafts.filter(d=>d.id!==arg);if(!draft)state.interviews=state.interviews.filter(i=>i.id!==arg);
        render();status(draft?'Draft deleted.':'Interview deleted.');
      }catch(error){status('Delete failed: '+error.message);}
    })();
  }
  if(kind==='refresh-drafts')return loadSessions();
  if(kind==='more-drafts')return loadSessions(true);
  if(kind==='resume-interview'||kind==='resume-cloud')return resumeSession(arg,kind==='resume-cloud');
  if(kind==='draft-recovery'){const entry=sessions.entries()[arg];if(entry)download('interview-draft-'+arg+'.json',JSON.stringify(entry,null,2),'application/json');return;}
  if(kind==='refresh-interviews')return archive();
  if(kind==='more-interviews')return archive(true);
  if(kind==='interview-pdf')return exportPDF(arg);
  if(kind==='sync-pending')return syncPending();
  if(kind==='interview-json'||kind==='interview-csv')return exportInterview(arg,kind==='interview-csv');
  if(kind==='sign-out'){if(state.cloudPending&&!state.conflict)return saveCloud().then(()=>window.dispatchEvent(new Event('workspace-sign-out'))).catch(()=>{});return window.dispatchEvent(new Event('workspace-sign-out'));}
  if(kind==='json')return download('questionnaire.json',JSON.stringify(studyWithIdentity(state.study,profileTools.get()),null,2),'application/json');
  if(kind==='csv')return download('codebook.csv',codebookCSV(studyWithIdentity(state.study,profileTools.get())),'text/csv;charset=utf-8');
  if(kind==='import')return document.querySelector('#import-file').click();
  if(kind==='run'||kind==='practice')return startNewInterview(kind==='practice');
  if(kind==='section-up'||kind==='section-down')return change(()=>{const from=Number(arg),to=from+(kind==='section-up'?-1:1);if(to<0||to>=state.study.sections.length)return;const [section]=state.study.sections.splice(from,1);state.study.sections.splice(to,0,section);if(q)state.selected=qs().indexOf(q);});
  if(kind==='add-in-section')return change(()=>{const section=state.study.sections[Number(arg)];const n=createEmptyQuestion(uniqueCode());n.privateMode=section.questions.at(-1)?.privateMode??false;section.questions.push(n);state.selected=qs().indexOf(n);});
  if(kind==='add-question')return change(()=>{const n=createEmptyQuestion(uniqueCode());n.privateMode=q?.privateMode??false;const s=state.study.sections.find(s=>s.questions.includes(q))??state.study.sections[0];s.questions.splice(q?s.questions.indexOf(q)+1:s.questions.length,0,n);state.selected=qs().indexOf(n);});
  if(kind==='duplicate')return change(()=>{const n=structuredClone(q);n.code=`Q${String(uniqueCode()).padStart(2,'0')}`;const s=state.study.sections.find(s=>s.questions.includes(q));s.questions.splice(s.questions.indexOf(q)+1,0,n);state.selected=qs().indexOf(n);});
  if(kind==='delete'){if(!confirm(`Delete ${q.code}? You can undo this.`))return;return change(()=>{const s=state.study.sections.find(s=>s.questions.includes(q));s.questions.splice(s.questions.indexOf(q),1);});}
  if(kind==='up'||kind==='down')return change(()=>{const other=qs()[state.selected+(kind==='up'?-1:1)];if(!other)return;const s=state.study.sections.find(s=>s.questions.includes(other));let position=s.questions.indexOf(other);if(kind==='down'&&!s.questions.includes(q))position++;moveQuestion(q,s,position);});
  if(kind==='add-option')return change(()=>{let code=1;while(q.options.some(o=>String(o.code)===String(code))||[96,97,98,99].includes(code))code++;q.options.push({code,label:''});});
  if(kind==='remove-option')return change(()=>q.options.splice(Number(arg),1));
  if(kind==='add-section')return change(()=>state.study.sections.push({id:crypto.randomUUID(),title:'New section',questions:[]}));
  if(kind==='delete-section')return change(()=>{if(!state.study.sections[Number(arg)].questions.length&&state.study.sections.length>1)state.study.sections.splice(Number(arg),1);});
}
async function resolveConflict(kind) {
  if(!confirm(kind==='use-cloud'?'Replace this device draft with the cloud version? A recovery copy will be kept locally.':'Replace the cloud draft with this device version? Download a backup first if needed.'))return;
  try {
    const remote=await cloud.load();
    if(!state.cloudPending)state.library=remote.library??[];
    if(kind==='use-cloud'){localStorage.setItem('cde-survey-recovery',JSON.stringify(state.study));if(remote.study)state.study=remote.study;state.cloudPending=false;}
    state.baseRevision=remote.revision;cloud.conflict=false;state.conflict=false;state.offline=false;localSave();
    if(kind==='keep-local')await saveCloud();else status('Cloud version restored');render();
  }catch(error){status(error.message);render();}
}
async function saveInterview(record) {const result=await sessions.sync(record.id);if(result.conflict)throw new Error('Another device edited this interview. Your draft is kept; resolve it from the dashboard before submitting.');return outbox.save(record);}
async function syncPending(){try{await sessions.flush();const result=await outbox.flush();if(result.savedAt)status(submitted(result.savedAt));await loadSessions();await archive();}catch(error){status("Device responses kept — CDESync unavailable. "+error.message);}}
async function sendInterview(record) {
  const response=await fetch('/api/interviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({record,draftRevision:sessions.entries()[record.id]?.revision??null})});
  const body=await response.json();if(!response.ok)throw new Error(body.error??'Could not save interview.');sessions.remove(record.id);state.drafts=state.drafts.filter(d=>d.id!==record.id);return body;
}
async function exportPDF(id){try{const response=await fetch('/api/interviews/'+encodeURIComponent(id),{cache:'no-store'});const record=await response.json();if(!response.ok)throw new Error(record.error);const {responsePDF}=await import('./response-pdf.js');(await responsePDF(record)).save('interview-'+id+'.pdf');}catch(error){status(error.message);}}
async function exportStats(kind){
  try{
    status('Preparing the export…');
    const list=(await (await fetch('/api/interviews',{cache:'no-store'})).json()).interviews??[],records=[];
    for(const item of list.filter(i=>!i.isTest&&i.status!=='declined').slice(0,1000)){const response=await fetch('/api/interviews/'+encodeURIComponent(item.id),{cache:'no-store'});if(response.ok)records.push(await response.json());}
    const study=state.study,base=(study.title.replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'study')+'-v'+study.version,dataName=base+'-data.csv',out=statsCSV(study,records);
    if(kind==='data')download(dataName,out.csv,'text/csv;charset=utf-8');
    else if(kind==='spss')download(base+'.sps',spssSyntax(study,dataName),'text/plain;charset=utf-8');
    else if(kind==='r')download(base+'.R',rScript(study,dataName),'text/plain;charset=utf-8');
    else download(base+'-dictionary.csv',dictionaryCSV(study),'text/csv;charset=utf-8');
    const skipped=out.excluded.otherVersion;status(out.rows+' interview'+(out.rows===1?'':'s')+' exported'+(skipped?'; '+skipped+' from other versions of this questionnaire left out':'')+'.');
  }catch(error){status('Export failed: '+error.message);}
}
async function exportInterview(id,csv) {
  try {const response=await fetch('/api/interviews/'+encodeURIComponent(id),{cache:'no-store'});const record=await response.json();if(!response.ok)throw new Error(record.error);download('interview-'+id+(csv?'.csv':'.json'),csv?responseCSV(record):JSON.stringify(record,null,2),csv?'text/csv;charset=utf-8':'application/json');}
  catch(error){status(error.message);}
}
const reconnect=()=>{syncPending();if(!state.running)hydrate();};
window.addEventListener('online',reconnect);
render();
profileTools.load();
brandingTools.load();
hydrate();
syncPending();
return ()=>{disposed=true;stopInterview?.();window.removeEventListener('online',reconnect);clearTimeout(saveTimer);for(const key of Object.keys(themeFields))document.body.style.removeProperty('--workspace-'+key);};


}
