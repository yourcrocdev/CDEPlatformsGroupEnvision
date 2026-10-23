import { launchInterview } from './interview.js';
import { initialStudy, flattenQuestions, createEmptyQuestion, routingDescription } from './questionnaire.js';
import { wordingFields, wording, responseOptions, studyProblems, importStudy, loadDraft, codebookCSV } from './study-tools.js';

export function mountWorkspace(app) {
const restored = loadDraft(localStorage);
const state = { study: restored.study, tab: 'questions', selected: 0, history: [], future: [], message: restored.warning ?? (restored.savedAt ? 'Draft restored from this device' : 'New draft'), filter: '' };
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const qs = () => flattenQuestions(state.study);
const selected = () => qs()[state.selected];
const field = (label, key, value, long = false) => `<label>${esc(label)}${long ? `<textarea rows="3" data-field="${key}">${esc(value)}</textarea>` : `<input data-field="${key}" value="${esc(value)}">`}</label>`;
function checkpoint() { state.history.push(JSON.stringify(state.study)); if (state.history.length > 50) state.history.shift(); state.future = []; }
function persist() {
  try { localStorage.setItem('cde-survey-draft', JSON.stringify({study:state.study, savedAt: new Date().toISOString()})); state.message = 'Draft saved on this device'; }
  catch { state.message = 'Could not save on this device. Download a JSON backup.'; }
  const status = document.querySelector('#save-status'); if (status) status.textContent = state.message;
}
function change(fn) { checkpoint(); fn(); persist(); render(); }
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content],{type}));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const button = (action, text, extra = '') => `<button class="button" type="button" data-action="${action}" ${extra}>${text}</button>`;
function render() {
  state.selected = Math.max(0, Math.min(state.selected, qs().length - 1));
  app.innerHTML = `<header class="brand-banner"><img src="./assets/cde-brand.png" alt="CDE Platforms Group — Publishing what counts"><span id="save-status" role="status">${esc(state.message)}</span></header><div class="app-shell"><aside class="sidebar"><div class="brand">Survey workspace</div><div class="study-name">${esc(state.study.title)}</div><nav class="nav" aria-label="Workspace">${[['questions','Questions'],['study','Study details'],['wording','Screen wording'],['codebook','Codebook'],['checks','Check questionnaire']].map(([id,label])=>`<button data-tab="${id}" class="${state.tab===id?'active':''}">${label}</button>`).join('')}</nav><div class="sidebar-bottom"><button class="button primary" data-action="run">Try interview</button>${button('sign-out','Sign out')}<p class="muted small">Questionnaires save on this device. Interview answers are discarded when the session ends.</p></div></aside><main class="content"><div class="workspace-toolbar"><div>${button('undo','Undo',state.history.length?'':'disabled')} ${button('redo','Redo',state.future.length?'':'disabled')}</div><div>${button('json','Download JSON')} ${button('import','Import JSON')} ${button('csv','Export codebook')}</div></div><input type="file" id="import-file" accept=".json,application/json" hidden>${current()}</main></div>`;
  bind();
}
function current() {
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
  document.querySelectorAll('[data-tab]').forEach(el=>el.onclick=()=>{state.tab=el.dataset.tab;render();});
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
  if(kind==='sign-out')return window.dispatchEvent(new Event('workspace-sign-out'));
  if(kind==='json')return download('questionnaire.json',JSON.stringify(state.study,null,2),'application/json');
  if(kind==='csv')return download('codebook.csv',codebookCSV(state.study),'text/csv;charset=utf-8');
  if(kind==='import')return document.querySelector('#import-file').click();
  if(kind==='run'){ const errors=studyProblems(state.study);if(errors.length){state.tab='checks';render();return;}return launchInterview(app,state.study,render); }
  if(kind==='add-question')return change(()=>{const n=createEmptyQuestion(uniqueCode());n.privateMode=q?.privateMode??false;const s=state.study.sections.find(s=>s.questions.includes(q))??state.study.sections[0];s.questions.splice(q?s.questions.indexOf(q)+1:s.questions.length,0,n);state.selected=qs().indexOf(n);});
  if(kind==='duplicate')return change(()=>{const n=structuredClone(q);n.code=`Q${String(uniqueCode()).padStart(2,'0')}`;const s=state.study.sections.find(s=>s.questions.includes(q));s.questions.splice(s.questions.indexOf(q)+1,0,n);state.selected=qs().indexOf(n);});
  if(kind==='delete'){if(!confirm(`Delete ${q.code}? You can undo this.`))return;return change(()=>{const s=state.study.sections.find(s=>s.questions.includes(q));s.questions.splice(s.questions.indexOf(q),1);});}
  if(kind==='up'||kind==='down')return change(()=>{const other=qs()[state.selected+(kind==='up'?-1:1)];if(!other)return;const s=state.study.sections.find(s=>s.questions.includes(other));let position=s.questions.indexOf(other);if(kind==='down'&&!s.questions.includes(q))position++;moveQuestion(q,s,position);});
  if(kind==='add-option')return change(()=>{let code=1;while(q.options.some(o=>String(o.code)===String(code))||[96,97,98,99].includes(code))code++;q.options.push({code,label:''});});
  if(kind==='remove-option')return change(()=>q.options.splice(Number(arg),1));
  if(kind==='add-section')return change(()=>state.study.sections.push({id:crypto.randomUUID(),title:'New section',questions:[]}));
  if(kind==='delete-section')return change(()=>{if(!state.study.sections[Number(arg)].questions.length&&state.study.sections.length>1)state.study.sections.splice(Number(arg),1);});
}
render();

}
