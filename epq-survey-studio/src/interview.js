import {identityLabel} from './researcher-profile.js';
import { responseRecord } from './engine.js';
import { wording, responseOptions, studyProblems } from './study-tools.js';
import { participantCode as makeParticipantCode } from './survey-codes.js';
import { sectionForQuestion } from './interviewer-script.js';
import { parseResponseCodes, validateSelection } from './response-codes.js';
import { visibleQuestions } from './engine.js';
import { submitted } from './sync.js';
import { isFreeEntry, cleanFreeAnswer } from './question-types.js';
import { sectionScript } from './interviewer-script.js';

const escape = value => String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function launchInterview(container, definition, onExit, onComplete, {practice=false,resume=null,onCheckpoint,onShare,onUseDevice,remoteParticipant=false}={}) {
  const study = structuredClone(resume?.study??definition);
  practice=resume?.isTest??practice;
  const sessionId=resume?.id??crypto.randomUUID(),startedAt=resume?.startedAt??new Date().toISOString();
  const participantCode=resume?.participantCode??makeParticipantCode(sessionId);
  const copy = wording(study);
  if(remoteParticipant){copy.returnDevice='Keep your participant code if you may wish to withdraw your responses.';copy.exit='Close questionnaire';}
  let answers = structuredClone(resume?.answers??{}), phase = resume?.phase??(remoteParticipant?'participant':'interviewer'), index = resume?.index??0;
  let captureCurrent=()=>null,saveTimer,closed=false,lastSignature,lastSnapshot,saveSequence=0;
  let restoredInput=resume?.input,sharedLink=false;
  const showDraftStatus=message=>{const el=container.querySelector('#session-draft-status');if(el)el.textContent=message;};
  async function checkpoint(remote=true){if(closed||phase==='complete')return {};const input=captureCurrent();const payload={id:sessionId,participantCode,interviewer:resume?.interviewer??study.interviewerName??'',startedAt,study,answers,phase,index,isTest:practice,input};const signature=JSON.stringify(payload);if(signature!==lastSignature){lastSignature=signature;lastSnapshot={...structuredClone(payload),updatedAt:new Date().toISOString()};}const sequence=++saveSequence;try{if(!onCheckpoint)throw new Error('Interview draft saving is not connected.');const result=await onCheckpoint(lastSnapshot,remote);if(sequence===saveSequence&&!closed)showDraftStatus(result.queued?(result.conflict?'Another device changed this draft. Your device copy is kept.':remote?'Saved on this device — waiting for CDESync.':'Saved on this device — draft sync pending.'):'Draft saved to CDESync - '+new Date(result.savedAt).toLocaleString('en-GB'));return result;}catch(error){showDraftStatus(error.message);throw error;}}
  function schedule(){checkpoint(false).catch(()=>{});clearTimeout(saveTimer);saveTimer=setTimeout(()=>checkpoint().catch(()=>{}),2000);}
  const onOnline=()=>checkpoint().catch(()=>{}),onPageHide=()=>checkpoint(false).catch(()=>{});
  const interval=setInterval(()=>checkpoint().catch(()=>{}),15000);
  window.addEventListener('online',onOnline);window.addEventListener('pagehide',onPageHide);
  function stop(){closed=true;clearTimeout(saveTimer);clearInterval(interval);window.removeEventListener('online',onOnline);window.removeEventListener('pagehide',onPageHide);}
  function exit(){stop();onExit();}
  const list = () => visibleQuestions(study, answers).filter(q => Boolean(q.privateMode) === (phase === 'participant'));
  const brand = '<header class="session-brand"><img src="/assets/cde-brand.png" alt="CDE Platforms Group — Publishing what counts"></header>';
  const draw = (heading, body) => {
    container.innerHTML = `${brand}<main class="session-wrap"><div class="session-label">${practice?'Practice · ':''}${escape(phase === 'interviewer' ? copy.interviewerPart : phase === 'participant' ? copy.participantPart : copy.questionnaire)}</div><p class="muted small">Participant code: <strong>${escape(participantCode)}</strong> · ${escape(new Date(startedAt).toLocaleDateString('en-GB'))}</p><p class="researcher-identity">${escape(study.researcher?identityLabel(study.researcher):study.interviewerName??'')}</p><h1>${heading}</h1>${body}</main>`;
    if(phase!=='complete'){const status=document.createElement('p');status.id='session-draft-status';status.className='muted small';status.setAttribute('role','status');status.textContent='Interview in progress · not submitted';container.querySelector('.session-wrap').append(status);}
    container.querySelector('h1')?.setAttribute('tabindex', '-1');
    container.querySelector('h1')?.focus();
  };
  const finish = (message = copy.completionMessage, status='completed') => {
    stop();phase='complete';
    const record={id:sessionId,participantCode,interviewer:resume?.interviewer??study.interviewerName??'',startedAt,completedAt:new Date().toISOString(),status,isTest:practice,study:structuredClone(study),answers:status==='declined'?{}:responseRecord(study,answers)};
    draw(escape(copy.completionTitle),`<div class="panel"><p class="preserve-lines">${escape(message)}</p><p id="session-save-state" role="status">Saving this interview… Keep this page open.</p><p>${escape(copy.returnDevice)}</p><div class="footer-actions"><button class="button" id="session-retry" hidden>Retry save</button><button class="button primary" id="session-exit" disabled>${escape(copy.exit)}</button></div></div>`);
    const submit=async()=>{
      container.querySelector('#session-retry').hidden=true;
      container.querySelector('#session-save-state').textContent='Saving this interview… Keep this page open.';
      try {
        if(!onComplete)throw new Error('Cloud saving is not connected.');
        const result=await onComplete(record,{answers:structuredClone(answers)});answers={};
        container.querySelector('#session-save-state').textContent=result.queued?(remoteParticipant?'Saved on this device — waiting for CDESync. Reopen this private link when online.':'Saved on this device — waiting for CDESync. Reconnect and open this workspace to submit.'):submitted(result.savedAt??new Date());
        container.querySelector('#session-exit').disabled=false;
      }catch(error){container.querySelector('#session-save-state').textContent='The interview could not be kept on this device. Keep this page open and retry. '+error.message;container.querySelector('#session-retry').hidden=false;}
    };
    container.querySelector('#session-retry').onclick=submit;
    container.querySelector('#session-exit').onclick=exit;
    submit();
  };
  const handover = () => {
    phase = 'handover';captureCurrent=()=>null;
    draw(escape(copy.handoverTitle), `<div class="panel"><h2>${escape(copy.readAloud)}</h2><p class="preserve-lines">${escape(copy.handoverIntro)}</p><p class="preserve-lines">${escape(copy.handoverPrivacy)}</p><div class="researcher-note preserve-lines">${escape(copy.handoverNote)}</div><div class="footer-actions"><button class="button" id="session-decline">${escape(copy.handoverDecline)}</button><button class="button primary" id="session-ready">${escape(copy.handoverReady)}</button></div></div>`);
    const visible=new Set(visibleQuestions(study,answers));
    for(const section of study.sections){if(!section.interviewerScript?.trim()||!section.questions.some(q=>q.privateMode&&visible.has(q)))continue;const panel=document.createElement('section');panel.className='panel interviewer-script';const title=document.createElement('h2');title.textContent='Interviewer script · '+section.title;const body=document.createElement('p');body.className='preserve-lines';body.textContent=section.interviewerScript;panel.append(title,body);container.querySelector('#session-ready').closest('.panel').before(panel);}
    container.querySelector('#session-decline').textContent='Save and return to dashboard';
    container.querySelector('#session-decline').onclick = async () => {try{await checkpoint();exit();}catch{}};
    container.querySelector('#session-ready').textContent='Complete privately on this device';
    container.querySelector('#session-ready').onclick = async () => {try{if(onUseDevice){try{await onUseDevice(sessionId);}catch(error){if(sharedLink)throw error;}}phase = 'participant'; index = 0; render();}catch(error){showDraftStatus(error.message);}};
    if(onShare){const panel=document.createElement('section');panel.className='panel';panel.innerHTML='<h2>Send a private questionnaire link</h2><p>The participant can complete the private section on their own device. Their answers will use the same participant code.</p><button class="button" id="create-private-link">Create private link</button><div id="private-link-result"></div>';container.querySelector('#session-decline').closest('.panel').after(panel);panel.querySelector('button').onclick=async()=>{try{const saved=await checkpoint();if(saved.queued)throw new Error('Connect to the internet and save this draft before creating a link.');const link=await onShare(sessionId);sharedLink=true;const result=panel.querySelector('#private-link-result');result.innerHTML=`<label>Private link<input readonly id="private-link-url" value="${escape(link.url)}"></label><p>Expires ${escape(new Date(link.expiresAt).toLocaleString('en-GB'))}. Anyone with this link can access this private section; share it only with this participant.</p><button class="button" id="copy-private-link">Copy link</button> <a class="button" id="email-private-link">Share by email</a><button class="button" id="revoke-private-link">Withdraw link</button><p id="link-feedback" role="status"></p>`;const mail=result.querySelector('#email-private-link');mail.href='mailto:?subject='+encodeURIComponent('Your private questionnaire · '+participantCode)+'&body='+encodeURIComponent('Participant code: '+participantCode+'\n\nComplete your optional private questionnaire here:\n'+link.url);result.querySelector('#copy-private-link').onclick=async()=>{try{await navigator.clipboard.writeText(link.url);result.querySelector('#link-feedback').textContent='Link copied.';}catch{result.querySelector('#link-feedback').textContent='Select and copy the link from the field above.';}};result.querySelector('#revoke-private-link').onclick=async()=>{try{await onUseDevice?.(sessionId);result.textContent='Link withdrawn. You can create a new link or complete on this device.';}catch(error){showDraftStatus(error.message);}};}catch(error){showDraftStatus(error.message);}};}

    schedule();
  };
  function render() {
    const questions = list();
    if (index >= questions.length) { if (phase === 'interviewer' && visibleQuestions(study, answers).some(q => q.privateMode)) handover(); else finish(); return; }
    const q = questions[index];
    const script=phase==='interviewer'?sectionScript(study,q):'';
    captureCurrent=()=>null;
    const saved = answers[q.code];
    const options = responseOptions(study, q);
    const codeValue = Array.isArray(saved) ? saved.join(', ') : isFreeEntry(q.type) ? saved === 97 ? '97' : '' : saved ?? '';
    const codeEntry = `<label>${escape(copy.responseCode)}<input id="session-code" autocomplete="off" value="${escape(codeValue)}" aria-describedby="code-help"></label><p id="code-help" class="muted">${escape(q.type === 'multi' ? copy.multiCodeHelp : isFreeEntry(q.type) ? copy.textCodeHelp : copy.codeHelp)}</p>`;
    const controls = phase === 'interviewer' && !isFreeEntry(q.type)
      ? `${codeEntry}<table class="response-code-table"><thead><tr><th>${escape(copy.codeColumn)}</th><th>${escape(copy.answerColumn)}</th></tr></thead><tbody>${options.map(o => `<tr><td><code>${escape(o.code)}</code></td><td>${escape(o.label)}</td></tr>`).join('')}</tbody></table>`
      : isFreeEntry(q.type)
      ? `${phase === 'interviewer' ? codeEntry : ''}<label>${escape(phase === 'interviewer' ? copy.recordedAnswer : copy.yourAnswer)}${q.type === 'text' ? `<textarea id="session-text" rows="4">${escape(saved === 97 ? '' : saved)}</textarea>` : `<input id="session-text" type="${q.type === 'date' ? 'date' : 'text'}" ${q.type === 'number' ? 'inputmode="decimal"' : ''} value="${escape(saved === 97 || saved == null ? '' : saved)}" ${q.min != null && q.min !== '' ? `${q.type === 'date' ? 'min' : 'data-min'}="${escape(q.min)}"` : ''}>`}</label>${q.allowRefusal && phase !== 'interviewer' ? `<label class="answer"><input type="checkbox" id="session-refusal" ${saved === 97 ? 'checked' : ''}>${escape(options.find(o=>String(o.code)==='97')?.label ?? copy.refusal)}</label>` : ''}`
      : options.map(o => `<label class="answer"><input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="session-answer" value="${escape(o.code)}" ${(Array.isArray(saved) ? saved.map(String).includes(String(o.code)) : String(saved) === String(o.code)) ? 'checked' : ''}><span>${escape(o.label)}</span></label>`).join('');
    draw(escape(q.text), `<p class="muted">${escape(copy.questionCount.replaceAll('{number}', String(index + 1)))} · ${escape(q.required ? copy.required : copy.optional)}</p>${phase === 'interviewer' ? `<div class="researcher-note"><strong>${escape(copy.instruction)} · ${escape(q.sourceRef??q.code)}</strong><p>${escape(q.instruction || copy.instructionFallback)}</p></div>` : ''}<form class="panel" id="session-form"><div class="answer-list">${controls}</div><p id="session-error" role="alert"></p><div class="footer-actions"><button class="button" type="button" id="session-back" ${index === 0 ? 'disabled' : ''}>${escape(copy.back)}</button><button class="button primary" type="submit">${escape(copy.continue)}</button></div></form>${phase === 'interviewer' ? `<button class="button session-cancel" id="session-cancel">${escape(copy.cancel)}</button>` : ''}`);
    if (phase === 'interviewer') container.querySelector('#session-code')?.focus();
    if(phase==='interviewer'&&q.beforeScript){const panel=document.createElement('section');panel.className='panel interviewer-script';const title=document.createElement('h2');title.textContent='Read aloud before this question';const body=document.createElement('p');body.className='preserve-lines';body.textContent=q.beforeScript;panel.append(title,body);container.querySelector('#session-form').before(panel);}
    if(phase==='participant'){const section=sectionForQuestion(study,q),intro=section?.participantIntro;if(intro&&questions.find(item=>section.questions.includes(item))===q){const panel=document.createElement('p');panel.className='preserve-lines';panel.textContent=intro;container.querySelector('h1').after(panel);}if(q.participantNote){const note=document.createElement('p');note.textContent=q.participantNote;container.querySelector('#session-form').before(note);}}
    if(phase==='interviewer'&&study.interviewerInstructions){const details=document.createElement('details');const title=document.createElement('summary');title.textContent='Interviewer instructions — do not read aloud';const body=document.createElement('p');body.className='preserve-lines';body.textContent=study.interviewerInstructions;details.append(title,body);container.querySelector('h1').after(details);}
    if(script){const section=sectionForQuestion(study,q),panel=document.createElement('details');panel.open=questions.find(item=>section.questions.includes(item))===q;panel.className='panel interviewer-script';const title=document.createElement('summary');title.textContent='Interviewer script · '+section.title;const body=document.createElement('p');body.className='preserve-lines';body.textContent=script;panel.append(title,body);container.querySelector('h1').after(panel);}
    const read = () => {
      if (phase === 'interviewer') {
        const code = parseResponseCodes(q, container.querySelector('#session-code').value);
        return isFreeEntry(q.type) ? code ?? cleanFreeAnswer(q, container.querySelector('#session-text').value) : code;
      }
      if (isFreeEntry(q.type)) return container.querySelector('#session-refusal')?.checked ? 97 : cleanFreeAnswer(q, container.querySelector('#session-text').value);
      const values = [...container.querySelectorAll('[name="session-answer"]:checked')].map(el => el.value);
      validateSelection(q,values);
      return q.type === 'multi' ? values.length ? values : undefined : values[0];
    };
    container.querySelector('#session-form').onsubmit = event => {
      event.preventDefault();
      let answer;
      try { answer = read(); } catch (error) { container.querySelector('#session-error').textContent = error.message; return; }
      if (q.required && answer == null) { container.querySelector('#session-error').textContent = copy.requiredError; return; }
      answers[q.code] = answer;
      if (q.endsInterviewUnless != null && String(answer) !== String(q.endsInterviewUnless)) { finish(copy.consentDeclined,'declined'); return; }
      const allowed = new Set(visibleQuestions(study, answers).map(item => item.code));
      Object.keys(answers).forEach(code => { if (!allowed.has(code)) delete answers[code]; });
      index++; render();
    };
    container.querySelector('#session-back').onclick = () => { try { answers[q.code] = read(); } catch (error) { container.querySelector('#session-error').textContent = error.message; return; } index--; render(); };
    if(restoredInput?.questionCode===q.code){const input=restoredInput;const code=container.querySelector('#session-code'),text=container.querySelector('#session-text'),refusal=container.querySelector('#session-refusal');if(code)code.value=input.code;if(text)text.value=input.text;if(refusal)refusal.checked=input.refusal;container.querySelectorAll('[name="session-answer"]').forEach(el=>el.checked=input.selected.includes(el.value));}restoredInput=null;
    captureCurrent=()=>{try{answers[q.code]=read();}catch{}return {questionCode:q.code,code:container.querySelector('#session-code')?.value??'',text:container.querySelector('#session-text')?.value??'',refusal:container.querySelector('#session-refusal')?.checked??false,selected:[...container.querySelectorAll('[name="session-answer"]:checked')].map(el=>el.value)};};
    const save=document.createElement('button');save.className='button session-cancel';save.textContent='Save to CDESync';save.onclick=()=>checkpoint().catch(()=>{});container.querySelector('#session-form').after(save);
    if(phase==='participant'){const cancel=document.createElement('button');cancel.className='button session-cancel';cancel.id='session-cancel';save.after(cancel);}
    const pause=container.querySelector('#session-cancel');pause.textContent=remoteParticipant?'Save and close for now':'Save and return to dashboard';pause.onclick=async()=>{try{await checkpoint();exit();}catch{}};
    container.querySelector('#session-form').addEventListener('input',schedule);
    container.querySelectorAll('[name="session-answer"]').forEach(input => input.onchange = () => {
      if (q.type !== 'multi' || !input.checked) {schedule();return;}
      container.querySelectorAll('[name="session-answer"]').forEach(other => { if (other !== input && ([97,...(q.exclusiveCodes??[])].map(String).includes(input.value)||[97,...(q.exclusiveCodes??[])].map(String).includes(other.value))) other.checked = false; });
      schedule();
    });
    schedule();
  }
  const errors = studyProblems(study);
  if (errors.length) { alert(errors.join('\n')); exit(); return; }
  if(phase==='handover')handover();else render();
  return stop;
}
