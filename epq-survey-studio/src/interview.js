import { responseRecord } from './engine.js';
import { wording, responseOptions, studyProblems } from './study-tools.js';
import { parseResponseCodes } from './response-codes.js';
import { visibleQuestions } from './engine.js';
import { submitted } from './sync.js';
import { sectionScript } from './interviewer-script.js';

const escape = value => String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function launchInterview(container, definition, onExit, onComplete, {practice=false}={}) {
  const study = structuredClone(definition);
  const copy = wording(study);
  let answers = {}, phase = 'interviewer', index = 0;
  const list = () => visibleQuestions(study, answers).filter(q => Boolean(q.privateMode) === (phase === 'participant'));
  const brand = '<header class="session-brand"><img src="./assets/cde-brand.png" alt="CDE Platforms Group — Publishing what counts"></header>';
  const draw = (heading, body) => {
    container.innerHTML = `${brand}<main class="session-wrap"><div class="session-label">${practice?'Practice · ':''}${escape(phase === 'interviewer' ? copy.interviewerPart : phase === 'participant' ? copy.participantPart : copy.questionnaire)}</div><h1>${heading}</h1>${body}</main>`;
    container.querySelector('h1')?.setAttribute('tabindex', '-1');
    container.querySelector('h1')?.focus();
  };
  const finish = (message = copy.completionMessage, status='completed') => {
    phase='complete';
    const record={id:crypto.randomUUID(),completedAt:new Date().toISOString(),status,isTest:practice,study:structuredClone(study),answers:status==='declined'?{}:responseRecord(study,answers)};
    draw(escape(copy.completionTitle),`<div class="panel"><p>${escape(message)}</p><p id="session-save-state" role="status">Saving this interview… Keep this page open.</p><p>${escape(copy.returnDevice)}</p><div class="footer-actions"><button class="button" id="session-retry" hidden>Retry save</button><button class="button primary" id="session-exit" disabled>${escape(copy.exit)}</button></div></div>`);
    const submit=async()=>{
      container.querySelector('#session-retry').hidden=true;
      container.querySelector('#session-save-state').textContent='Saving this interview… Keep this page open.';
      try {
        if(!onComplete)throw new Error('Cloud saving is not connected.');
        const result=await onComplete(record);answers={};
        container.querySelector('#session-save-state').textContent=result.queued?'Saved on this device — waiting for CDESync. Reconnect and open this workspace to submit.':submitted(result.savedAt??new Date());
        container.querySelector('#session-exit').disabled=false;
      }catch(error){container.querySelector('#session-save-state').textContent='The interview could not be kept on this device. Keep this page open and retry. '+error.message;container.querySelector('#session-retry').hidden=false;}
    };
    container.querySelector('#session-retry').onclick=submit;
    container.querySelector('#session-exit').onclick=onExit;
    submit();
  };
  const handover = () => {
    phase = 'handover';
    draw(escape(copy.handoverTitle), `<div class="panel"><h2>${escape(copy.readAloud)}</h2><p class="preserve-lines">${escape(copy.handoverIntro)}</p><p class="preserve-lines">${escape(copy.handoverPrivacy)}</p><div class="researcher-note preserve-lines">${escape(copy.handoverNote)}</div><div class="footer-actions"><button class="button" id="session-decline">${escape(copy.handoverDecline)}</button><button class="button primary" id="session-ready">${escape(copy.handoverReady)}</button></div></div>`);
    const visible=new Set(visibleQuestions(study,answers));
    for(const section of study.sections){if(!section.interviewerScript?.trim()||!section.questions.some(q=>q.privateMode&&visible.has(q)))continue;const panel=document.createElement('section');panel.className='panel interviewer-script';const title=document.createElement('h2');title.textContent='Interviewer script · '+section.title;const body=document.createElement('p');body.className='preserve-lines';body.textContent=section.interviewerScript;panel.append(title,body);container.querySelector('#session-ready').closest('.panel').before(panel);}
    container.querySelector('#session-decline').onclick = () => finish(copy.declined,'partial');
    container.querySelector('#session-ready').onclick = () => { phase = 'participant'; index = 0; render(); };
  };
  function render() {
    const questions = list();
    if (index >= questions.length) { if (phase === 'interviewer' && visibleQuestions(study, answers).some(q => q.privateMode)) handover(); else finish(); return; }
    const q = questions[index];
    const script=phase==='interviewer'?sectionScript(study,q):'';
    const saved = answers[q.code];
    const options = responseOptions(study, q);
    const codeValue = Array.isArray(saved) ? saved.join(', ') : q.type === 'text' ? saved === 97 ? '97' : '' : saved ?? '';
    const codeEntry = `<label>${escape(copy.responseCode)}<input id="session-code" autocomplete="off" value="${escape(codeValue)}" aria-describedby="code-help"></label><p id="code-help" class="muted">${escape(q.type === 'multi' ? copy.multiCodeHelp : q.type === 'text' ? copy.textCodeHelp : copy.codeHelp)}</p>`;
    const controls = phase === 'interviewer' && q.type !== 'text'
      ? `${codeEntry}<table class="response-code-table"><thead><tr><th>${escape(copy.codeColumn)}</th><th>${escape(copy.answerColumn)}</th></tr></thead><tbody>${options.map(o => `<tr><td><code>${escape(o.code)}</code></td><td>${escape(o.label)}</td></tr>`).join('')}</tbody></table>`
      : q.type === 'text'
      ? `${phase === 'interviewer' ? codeEntry : ''}<label>${escape(phase === 'interviewer' ? copy.recordedAnswer : copy.yourAnswer)}<textarea id="session-text" rows="4">${escape(saved === 97 ? '' : saved)}</textarea></label>${q.allowRefusal && phase !== 'interviewer' ? `<label class="answer"><input type="checkbox" id="session-refusal" ${saved === 97 ? 'checked' : ''}>${escape(options.find(o=>String(o.code)==='97')?.label ?? copy.refusal)}</label>` : ''}`
      : options.map(o => `<label class="answer"><input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="session-answer" value="${escape(o.code)}" ${(Array.isArray(saved) ? saved.map(String).includes(String(o.code)) : String(saved) === String(o.code)) ? 'checked' : ''}><span>${escape(o.label)}</span></label>`).join('');
    draw(escape(q.text), `<p class="muted">${escape(copy.questionCount.replaceAll('{number}', String(index + 1)))} · ${escape(q.required ? copy.required : copy.optional)}</p>${phase === 'interviewer' ? `<div class="researcher-note"><strong>${escape(copy.instruction)} · ${escape(q.code)}</strong><p>${escape(q.instruction || copy.instructionFallback)}</p></div>` : ''}<form class="panel" id="session-form"><div class="answer-list">${controls}</div><p id="session-error" role="alert"></p><div class="footer-actions"><button class="button" type="button" id="session-back" ${index === 0 ? 'disabled' : ''}>${escape(copy.back)}</button><button class="button primary" type="submit">${escape(copy.continue)}</button></div></form>${phase === 'interviewer' ? `<button class="button session-cancel" id="session-cancel">${escape(copy.cancel)}</button>` : ''}`);
    if (phase === 'interviewer') container.querySelector('#session-code')?.focus();
    if(script){const panel=document.createElement('section');panel.className='panel interviewer-script';const title=document.createElement('h2');title.textContent='Interviewer script';const body=document.createElement('p');body.className='preserve-lines';body.textContent=script;panel.append(title,body);container.querySelector('h1').after(panel);}
    const read = () => {
      if (phase === 'interviewer') {
        const code = parseResponseCodes(q, container.querySelector('#session-code').value);
        return q.type === 'text' ? code ?? (container.querySelector('#session-text').value.trim() || undefined) : code;
      }
      if (q.type === 'text') return container.querySelector('#session-refusal')?.checked ? 97 : container.querySelector('#session-text').value.trim() || undefined;
      const values = [...container.querySelectorAll('[name="session-answer"]:checked')].map(el => el.value);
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
    const partial = document.createElement('button');partial.className='button session-cancel';partial.textContent='Save to CDESync';
    partial.onclick=()=>{try{answers[q.code]=read();finish('This interview ended before all questions were answered.','partial');}catch(error){container.querySelector('#session-error').textContent=error.message;}};
    container.querySelector('#session-form').after(partial);
    if(phase==='participant'){const cancel=document.createElement('button');cancel.className='button session-cancel';cancel.id='session-cancel';cancel.textContent=copy.cancel;partial.after(cancel);}
    container.querySelector('#session-cancel')?.addEventListener('click', () => {if(confirm('End this interview and save the responses entered so far as a partial response?'))partial.click();});
    container.querySelectorAll('[name="session-answer"]').forEach(input => input.onchange = () => {
      if (q.type !== 'multi' || !input.checked) return;
      container.querySelectorAll('[name="session-answer"]').forEach(other => { if (other !== input && (input.value === '97' || other.value === '97')) other.checked = false; });
    });
  }
  const errors = studyProblems(study);
  if (errors.length) { alert(errors.join('\n')); onExit(); return; }
  render();
}
