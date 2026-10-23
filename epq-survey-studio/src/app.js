import { CloudDraft, responseCSV } from './cloud-client.js';
import { launchInterview } from './interview.js';
import { initialStudy, flattenQuestions, createEmptyQuestion, routingDescription } from './questionnaire.js';
import { wordingFields, wording, responseOptions, studyProblems, importStudy, loadDraft, codebookCSV } from './study-tools.js';

export function mountWorkspace(app) {
const restored = loadDraft(localStorage);
const state = { study: restored.study, tab: 'overview', selected: 0, history: [], future: [], message: restored.warning ?? (restored.savedAt ? 'Draft restored from this device' : 'New draft'), filter: '', cloudReady:false, cloudPending:restored.cloudPending??false, conflict:false, offline:false, interviews:[], archiveCursor:null, archiveLoaded:false, baseRevision:restored.cloudRevision??null, running:false };
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const qs = () => flattenQuestions(state.study);
const selected = () => qs()[state.selected];
const field = (label, key, value, long = false) => `<label>${esc(label)}${long ? `<textarea rows="3" data-field="${key}">${esc(value)}</textarea>` : `<input data-field="${key}" value="${esc(value)}">`}</label>`;
function checkpoint() { state.history.push(JSON.stringify(state.study)); if (state.history.length > 50) state.history.shift(); state.future = []; }
const cloud=new CloudDraft();
let saveTimer, disposed=false;
function status(text) {if(disposed)return;state.message=text;const el=app.querySelector('#save-status');if(el)el.textContent=text;}
function localSave() {
  try {localStorage.setItem('cde-survey-draft',JSON.stringify({study:state.study,savedAt:new Date().toISOString(),cloudRevision:state.baseRevision,cloudPending:state.cloudPending}));}
  catch {status('Device backup unavailable — keep a JSON copy.');}
}
async function saveCloud() {
  clearTimeout(saveTimer);
  if(!state.cloudReady||state.conflict)throw new Error('Choose which draft to keep before saving.');
  status('Saving to cloud…');
  try {
    const result=await cloud.save(state.study);
    if(disposed)return;
    state.offline=false;state.baseRevision=result.revision;
    if(JSON.stringify(result.study)===JSON.stringify(state.study))state.cloudPending=false;
    localSave();status(state.cloudPending?'More changes waiting to save…':'Saved to cloud · '+new Date(result.savedAt).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}));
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
    if(disposed)return;
    const device=loadDraft(localStorage);
    const localExists=Boolean(device.savedAt);
    const localDiffers=JSON.stringify(state.study)!==JSON.stringify(remote.study);
    if(remote.study && localExists && localDiffers && (device.cloudPending || !Object.hasOwn(device,'cloudRevision')) && device.cloudRevision!==remote.revision) {
      state.conflict=true;cloud.conflict=true;status('Two drafts found. Choose which one to keep.');
    } else if(remote.study && !device.cloudPending) {state.baseRevision=remote.revision;state.study=remote.study;state.cloudPending=false;localSave();status('Cloud draft loaded');}
    else if(remote.study && device.cloudPending && device.cloudRevision===remote.revision){state.cloudPending=true;status('Local edits ready to sync');}
    else if(!remote.study){status('No cloud draft yet · edit or choose Save to cloud');}
    state.offline=false;
  }catch(error){if(disposed)return;state.offline=true;status(error.message+' Working from the device copy.');}
  state.cloudReady=true;render();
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
const button = (action, text, extra = '') => `<button class="button" type="button" data-action="${action}" ${extra}>${text}</button>`;
function render() {
  state.selected = Math.max(0, Math.min(state.selected, qs().length - 1));
  app.innerHTML = `<header class="envision-header"><a href="/" class="identity"><img src="/assets/cde-brand.png" alt="CDE Platforms Group — Publishing what counts"></a><div class="header-right"><span class="product-name">Envision</span>${button('sign-out','Sign out')}</div></header><nav class="primary-navigation" aria-label="Main navigation">${[['overview','Overview'],['questions','Questionnaire'],['interviews','Interviews'],['codebook','Codebook']].map(([id,label])=>`<button data-tab="${id}" class="${state.tab===id||(id==='questions'&&['study','wording','checks'].includes(state.tab))?'active':''}" ${state.tab===id?'aria-current="page"':''}>${label}</button>`).join('')}</nav><div class="study-bar"><div><div class="eyebrow">WORKSPACE</div><strong>${esc(state.study.title||'Untitled study')}</strong><span id="save-status" role="status">${esc(state.message)}</span></div><div class="study-actions">${button('save-cloud','Save to cloud',!state.cloudReady||state.conflict?'disabled':'')}<button class="button primary" data-action="run" ${!state.cloudReady?'disabled':''}>Start interview</button></div></div><main class="content workspace-content">${state.conflict?`<div class="cloud-notice" role="alert"><strong>There’s another version in the cloud.</strong><p>Your device copy is safe. Download a backup before choosing which version to use.</p>${button('json','Download device copy')} ${button('use-cloud','Use cloud version')} ${button('keep-local','Keep this device version')}</div>`:''}${state.offline?`<div class="cloud-notice">Cloud connection needs attention. Your edits remain on this device. ${button('reconnect','Reconnect')}</div>`:''}<div class="editor-toolbar" ${!state.cloudReady?'inert':''}><div>${['questions','study','wording','checks'].includes(state.tab)?`<nav class="editor-navigation" aria-label="Questionnaire settings">${[['questions','Questions'],['study','Study details'],['wording','Screen wording'],['checks','Checks']].map(([id,label])=>`<button data-tab="${id}" class="${state.tab===id?'active':''}">${label}</button>`).join('')}</nav>`:''}</div><div class="editor-tools">${button('undo','Undo',state.history.length?'':'disabled')}${button('redo','Redo',state.future.length?'':'disabled')}<details class="file-menu"><summary>File <span>⌄</span></summary><div>${button('json','Download questionnaire')}${button('import','Import questionnaire')}${button('csv','Export codebook')}</div></details></div></div><input type="file" id="import-file" accept=".json,application/json" hidden><section class="workspace-page" ${!state.cloudReady?'inert':''}>${current()}</section></main>`;
  bind();
}
function current() {
  if(state.tab==='overview')return `<div class="overview-hero"><div><div class="eyebrow">YOUR STUDY</div><h1>${esc(state.study.title||'Untitled study')}</h1><p>${esc(state.study.description||'Build a questionnaire, run an interview and keep the results together.')}</p><div class="overview-actions">${button('edit-questions','Edit questionnaire')}${button('open-checks','Check before interviewing')}</div></div><div class="overview-stamp"><span>${esc(state.study.version)}</span><small>Questionnaire version</small></div></div><div class="overview-metrics"><div><strong>${qs().length}</strong><span>Questions</span></div><div><strong>${qs().filter(q=>!q.privateMode).length}</strong><span>Researcher-led</span></div><div><strong>${qs().filter(q=>q.privateMode).length}</strong><span>Self-completion</span></div></div><div class="overview-grid"><article><div class="eyebrow">01 / PREPARE</div><h2>Make it yours</h2><p>Edit the wording, response codes and handover script.</p>${button('edit-questions','Open questionnaire')}</article><article><div class="eyebrow">02 / INTERVIEW</div><h2>Ask, then hand over</h2><p>Enter the response codes, then let the participant answer their part.</p>${button('run','Start interview')} ${button('practice','Practice run')}</article><article><div class="eyebrow">03 / REVIEW</div><h2>Keep the record</h2><p>Completed interviews are saved privately with the questionnaire version used.</p>${button('open-interviews','View interviews')}</article></div>`;
  if(state.tab==='interviews')return `<div class="page-heading"><h1>Interview archive</h1><p>Private completed sessions. Each record includes its original questionnaire.</p></div><div class="archive-actions">${button('refresh-interviews','Refresh')}</div>${!state.archiveLoaded?'<div class="empty-state">Load your saved interviews using Refresh.</div>':!state.interviews.length?'<div class="empty-state"><h2>No interviews saved yet</h2><p>Finish an interview to create the first record.</p></div>':`<div class="panel table-wrap"><table><thead><tr><th>Study</th><th>Session</th><th>Saved</th><th>Download</th></tr></thead><tbody>${state.interviews.map(item=>`<tr><td>${esc(item.title)}<div class="muted small">${esc(item.version)} · ${item.isTest?'Practice':esc(item.status)}</div></td><td><code>${esc(item.id.slice(0,8))}</code></td><td>${esc(new Date(item.savedAt).toLocaleString('en-GB'))}</td><td>${button('interview-json:'+item.id,'JSON')} ${button('interview-csv:'+item.id,'CSV')}</td></tr>`).join('')}</tbody></table></div>${state.archiveCursor?button('more-interviews','Load more'):''}`}`;

  if (state.tab === 'study') return `<div class="page-heading"><h1>Study details</h1><p>Give the questionnaire a name and organise its sections.</p></div><div class="panel editor-stack">${field('Study title','study.title',state.study.title)}${field('Description','study.description',state.study.description,true)}<div class="form-grid">${field('Study ID','study.id',state.study.id)}${field('Version','study.version',state.study.version)}</div></div><div class="section-heading"><h2>Sections</h2>${button('add-section','Add section')}</div>${state.study.sections.map((s,i)=>`<div class="panel section-row">${field('Section name',`section.${i}`,s.title)}<span class="muted">${s.questions.length} questions</span>${button(`delete-section:${i}`,'Remove',s.questions.length?'disabled title="Move or delete the questions first"':'')}</div>`).join('')}`;
  if (state.tab === 'wording') return `<div class="page-heading"><h1>Screen wording</h1><p>Write the handover and interview screens in your own words. These changes appear in the interview.</p></div><div class="panel editor-stack">${Object.entries(wordingFields).map(([key,[label]])=>field(label,`wording.${key}`,wording(state.study)[key], /handover|Message|Note|Fallback|Help|Declined/.test(key))).join('')}</div>`;
  if (state.tab === 'checks') { const errors = studyProblems(state.study); return `<div class="page-heading"><h1>Check questionnaire</h1><p>Check the order, answer codes and routing before an interview.</p></div><div class="panel"><h2>${errors.length ? `${errors.length} things to check` : 'Ready to try'}</h2>${errors.length?`<ul>${errors.map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`:'<p>All codes and routing references pass the checks. Run through the interview to check the wording.</p>'}${button('run','Try interview')}</div>`; }
  if (state.tab === 'codebook') return `<div class="page-heading"><h1>Codebook</h1><p>${esc(state.study.title)} · Version ${esc(state.study.version)}</p></div><div class="panel table-wrap"><table><thead><tr><th>Variable</th><th>Question and instructions</th><th>Answer codes</th><th>Mode and routing</th></tr></thead><tbody>${qs().map(q=>`<tr><td><code>${esc(q.code)}</code></td><td>${esc(q.text)}<p class="muted">${esc(q.instruction)}</p></td><td>${responseOptions(state.study,q).map(o=>`<div><code>${esc(o.code)}</code> ${esc(o.label)}</div>`).join('')||'Free text'}</td><td>${q.privateMode?'Self-completion':'Interview'}<p>${esc(routingDescription(q))}</p>${q.endsInterviewUnless!=null?`Continue only on ${esc(q.endsInterviewUnless)}`:''}</td></tr>`).join('')}</tbody></table></div>`;
  return builder();
}
function builder() {
  const q = selected();
  return `<div class="page-heading"><h1>Questions</h1><p>Write the questions, assign codes and decide who enters each answer.</p></div><div class="builder-grid"><aside class="panel question-navigation"><label>Find a question<input id="question-search" type="search" value="${esc(state.filter)}" placeholder="Code or wording"></label><div class="question-list">${qs().map((item,i)=>`<button class="question-item ${i===state.selected?'active':''}" data-select="${i}" ${`${item.code} ${item.text}`.toLowerCase().includes(state.filter.toLowerCase())?'':'hidden'}><span class="code">${esc(item.code)} · ${item.privateMode?'Participant':'Researcher'}</span><span class="label">${esc(item.text||'Untitled question')}</span></button>`).join('')}</div>${button('add-question','Add question')}</aside>${q?`<section class="panel editor-stack"><div class="question-actions"><span class="muted">Question ${state.selected+1} of ${qs().length}</span><div>${button('up','Move up',state.selected?'':'disabled')}${button('down','Move down',state.selected<qs().length-1?'':'disabled')}${button('duplicate','Duplicate')}${button('delete','Delete')}</div></div><div class="form-grid">${field('Variable code','question.code',q.code)}<label>Answer type<select data-field="question.type">${['single','multi','scale','text'].map(t=>`<option value="${t}" ${q.type===t?'selected':''}>${{single:'Single choice',multi:'Multiple choice',scale:'Rating scale',text:'Free text'}[t]}</option>`).join('')}</select></label><label>Who enters the answer?<select data-field="question.privateMode"><option value="false" ${!q.privateMode?'selected':''}>Researcher — enter response codes</option><option value="true" ${q.privateMode?'selected':''}>Participant — self-completion</option></select></label><label>Section<select data-field="question.section">${state.study.sections.map((s,i)=>`<option value="${i}" ${s.questions.includes(q)?'selected':''}>${esc(s.title)}</option>`).join('')}</select></label></div>${field('Question wording','question.text',q.text,true)}${field('Interviewer note','question.instruction',q.instruction,true)}<div class="check-grid">${[['required','Answer required'],['allowRefusal','Allow refusal (97)'],['sensitive','Sensitive topic']].map(([key,label])=>`<label class="check-card"><input type="checkbox" data-field="question.${key}" ${q[key]?'checked':''}>${label}</label>`).join('')}</div>${q.type==='text'?'':`<div><div class="section-heading"><h2>Answer codes</h2>${button('add-option','Add answer')}</div><div class="option-head"><span>Code</span><span>Answer shown to participant</span></div>${q.options.map((o,i)=>`<div class="option-row"><input data-field="option.${i}.code" value="${esc(o.code)}" aria-label="Answer ${i+1} code"><input data-field="option.${i}.label" value="${esc(o.label)}" aria-label="Answer ${i+1} wording">${button(`remove-option:${i}`,'×',`aria-label="Remove answer ${i+1}"`)}</div>`).join('')}</div>`}<div class="routing"><h2>When to ask</h2><div class="routing-grid"><label>Earlier answer<select data-field="routing.source"><option value="">Always ask</option>${qs().slice(0,state.selected).map(x=>`<option value="${esc(x.code)}" ${q.routing?.source===x.code?'selected':''}>${esc(x.code)}</option>`).join('')}</select></label><label>Condition<select data-field="routing.operator">${[['equals','equals'],['not-equals','does not equal'],['greater','is greater than']].map(([v,l])=>`<option value="${v}" ${q.routing?.operator===v?'selected':''}>${l}</option>`).join('')}</select></label>${field('Answer code','routing.value',q.routing?.value??'')}</div></div><details ${q.endsInterviewUnless!=null?'open':''}><summary>End interview based on this answer</summary><p class="muted">For consent or eligibility: only this code lets the interview continue. Leave blank to continue on any answer.</p>${field('Continue only on code','question.endsInterviewUnless',q.endsInterviewUnless??'')}</details><p class="muted small">Edits save as you type. Use “Check questionnaire” before starting.</p></section>`:'<div class="panel"><h2>No questions yet</h2><p>Add a question to get started.</p></div>'}</div>`;
}
function moveQuestion(q, targetSection, position) {
  const old = state.study.sections.find(s=>s.questions.includes(q)); old.questions.splice(old.questions.indexOf(q),1);
  targetSection.questions.splice(position,0,q); state.selected=qs().indexOf(q);
}
function uniqueCode() { let i=1; while(qs().some(q=>q.code===`Q${String(i).padStart(2,'0')}`)) i++; return i; }
function edit(el) {
  const parts=el.dataset.field.split('.'), value=el.type==='checkbox'?el.checked:el.value, q=selected();
  if(parts[0]==='study') state.study[parts[1]]=value;
  if(parts[0]==='wording') { state.study.wording ??= {}; state.study.wording[parts[1]]=value; }
  if(parts[0]==='section') state.study.sections[Number(parts[1])].title=value;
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
  persist();
}
function bind() {
  document.querySelectorAll('[data-tab]').forEach(el=>el.onclick=()=>{state.tab=el.dataset.tab;render();if(state.tab==='interviews')archive();});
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
  document.querySelector('#import-file').onchange=async event=>{
    const file=event.target.files[0]; if(!file)return;
    try {const incoming=importStudy(await file.text());if(!confirm(`Replace the current draft with “${incoming.title}”? You can undo this.`))return;change(()=>{state.study=incoming;state.selected=0;});}
    catch(error){state.message=`Import failed: ${error.message}`;render();}
  };
}
function action(name) {
  const [kind,arg]=name.split(':'), q=selected();
  if(kind==='undo'||kind==='redo') {const from=kind==='undo'?state.history:state.future,to=kind==='undo'?state.future:state.history;if(!from.length)return;to.push(JSON.stringify(state.study));state.study=JSON.parse(from.pop());persist();render();return;}
  if(kind==='edit-questions'){state.tab='questions';render();return;}
  if(kind==='open-checks'){state.tab='checks';render();return;}
  if(kind==='open-interviews'){state.tab='interviews';render();archive();return;}
  if(kind==='save-cloud')return saveCloud().catch(()=>{});
  if(kind==='reconnect')return hydrate();
  if(kind==='use-cloud'||kind==='keep-local')return resolveConflict(kind);
  if(kind==='refresh-interviews')return archive();
  if(kind==='more-interviews')return archive(true);
  if(kind==='interview-json'||kind==='interview-csv')return exportInterview(arg,kind==='interview-csv');
  if(kind==='sign-out'){if(state.cloudPending&&!state.conflict)return saveCloud().then(()=>window.dispatchEvent(new Event('workspace-sign-out'))).catch(()=>{});return window.dispatchEvent(new Event('workspace-sign-out'));}
  if(kind==='json')return download('questionnaire.json',JSON.stringify(state.study,null,2),'application/json');
  if(kind==='csv')return download('codebook.csv',codebookCSV(state.study),'text/csv;charset=utf-8');
  if(kind==='import')return document.querySelector('#import-file').click();
  if(kind==='run'||kind==='practice'){ if(state.running)return; const errors=studyProblems(state.study);if(errors.length){state.tab='checks';render();return;}state.running=true;return saveCloud().then(()=>launchInterview(app,state.study,()=>{state.running=false;render();},saveInterview,{practice:kind==='practice'})).catch(()=>{state.running=false;render();}); }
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
    if(kind==='use-cloud'){localStorage.setItem('cde-survey-recovery',JSON.stringify(state.study));if(remote.study)state.study=remote.study;state.cloudPending=false;}
    state.baseRevision=remote.revision;cloud.conflict=false;state.conflict=false;state.offline=false;localSave();
    if(kind==='keep-local')await saveCloud();else status('Cloud version restored');render();
  }catch(error){status(error.message);render();}
}
async function saveInterview(record) {
  const response=await fetch('/api/interviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(record)});
  const body=await response.json();if(!response.ok)throw new Error(body.error??'Could not save interview.');return body;
}
async function exportInterview(id,csv) {
  try {const response=await fetch('/api/interviews/'+encodeURIComponent(id),{cache:'no-store'});const record=await response.json();if(!response.ok)throw new Error(record.error);download('interview-'+id+(csv?'.csv':'.json'),csv?responseCSV(record):JSON.stringify(record,null,2),csv?'text/csv;charset=utf-8':'application/json');}
  catch(error){status(error.message);}
}
render();
hydrate();
return ()=>{disposed=true;clearTimeout(saveTimer);};


}
