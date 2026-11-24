import {identityLabel} from './researcher-profile.js';
import { interfaceText, interfaceTheme } from './appearance.js';
import { responseOptions, wording } from './study-tools.js';
import { validateSelection } from './response-codes.js';
import { isFreeEntry, cleanFreeAnswer } from './question-types.js';
import { escapeReview as esc, questionnaireMarkup, downloadQuestionnaire, reviewQuestions, cleanTestAnswers, testAnswersComplete, routingText } from './questionnaire-review-tools.js';

// Shared owner/external review UI. Test answers exist only in this closure.
export function mountQuestionnaireReview(root, study, { onBack, onSubmit } = {}) {
  const copy = interfaceText(study), words = wording(study), t = key => esc(copy[key]);
  let mode = 'view', answers = {}, stopped = false, sent = false, busy = false;
  const review = { id: crypto.randomUUID(), name: '', decision: 'approved', comment: '', questions: {} };
  const styles = Object.entries(interfaceTheme(study)).map(([key, value]) => `--workspace-${key}:${value}`).join(';');
  const button = (action, key) => `<button type="button" class="button" data-review-action="${action}">${t(key)}</button>`;
  function capture() {
    const form = root.querySelector('#review-feedback');
    if (!form) return;
    for (const key of ['name', 'decision', 'comment']) review[key] = form.elements[key].value;
    form.querySelectorAll('[data-question-comment]').forEach(input => { review.questions[input.dataset.questionComment] = input.value; });
  }
  function testMarkup() {
    const shown = reviewQuestions(study, answers), included = new Set(shown.map(question => question.code));
    return `<div class="review-test"><h1>${esc(study.title)}</h1><p>${esc(identityLabel(study.researcher))}</p>${study.sections.map(section => {
      const questions = section.questions.filter(question => included.has(question.code));
      if (!questions.length) return '';
      return `<section><h2>${esc(section.title)}</h2>${[section.interviewerScript, section.participantIntro].filter(Boolean).map(note => `<p class="preserve-lines">${esc(note)}</p>`).join('')}${questions.map(question => {
        const value = answers[question.code], selected = Array.isArray(value) ? value.map(String) : [String(value ?? '')];
        return `<fieldset class="panel review-question"><legend>${esc(question.code)} · ${esc(question.text)}</legend><p class="muted">${esc(question.privateMode ? copy.participantMode : copy.researcherMode)} · ${t(question.required ? 'testRequired' : 'testOptional')}</p>${[question.beforeScript, question.instruction, question.participantNote].filter(Boolean).map(note => `<p class="preserve-lines">${esc(note)}</p>`).join('')}<p class="muted small">${t('testRouting')}: ${esc(routingText(study, question))}</p>${isFreeEntry(question.type) ? `<label>${esc(words.yourAnswer)}${question.type === 'text' ? `<textarea data-test-answer="${esc(question.code)}" maxlength="20000">${typeof value === 'string' ? esc(value) : ''}</textarea>` : `<input data-test-answer="${esc(question.code)}" type="${question.type === 'date' ? 'date' : 'text'}" ${question.type === 'number' ? 'inputmode="decimal"' : ''} value="${value == null || value === 97 ? '' : esc(value)}">`}</label>${question.allowRefusal ? `<label class="check-card"><input type="checkbox" data-test-refusal="${esc(question.code)}" ${value === 97 ? 'checked' : ''}>${esc(words.refusal)}</label>` : ''}` : responseOptions(study, question).map(option => `<label class="check-card"><input type="${question.type === 'multi' ? 'checkbox' : 'radio'}" name="test-${esc(question.code)}" data-test-answer="${esc(question.code)}" value="${esc(option.code)}" ${selected.includes(String(option.code)) ? 'checked' : ''}>${esc(option.code)} — ${esc(option.label)}</label>`).join('')}</fieldset>`;
      }).join('')}</section>`;
    }).join('')}${shown.some(question => question.endsInterviewUnless != null && answers[question.code] != null && String(answers[question.code]) !== String(question.endsInterviewUnless)) ? `<p role="status">${t('testGateStopped')}</p>` : ''}<div class="review-controls">${button('check', 'testCheck')}${button('reset', 'testReset')}</div><p id="review-test-status" role="status"></p></div>`;
  }
  function render() {
    if (stopped) return;
    root.innerHTML = `<main class="content questionnaire-review" style="${styles}"><header class="review-header"><div><p class="eyebrow">${t('appName')}</p><h2>${t('testTitle')}</h2><p>${t('testNotice')}</p></div></header><nav class="review-controls" aria-label="${t('testTitle')}">${button('view', 'testView')}${button('try', 'testTry')}${button('html', 'testExport')}${button('json', 'testJSON')}${button('print', 'testPrint')}${onBack ? button('back', 'testBack') : ''}</nav><div class="review-document">${mode === 'view' ? questionnaireMarkup(study) : testMarkup()}</div>${onSubmit ? `<section class="panel review-feedback"><h2>${t('testFeedbackTitle')}</h2>${sent ? `<p role="status">${t('testSent')}</p>` : `<form id="review-feedback"><label>${t('testReviewer')}<input name="name" required maxlength="120" value="${esc(review.name)}" autocomplete="name"></label><label>${t('testDecision')}<select name="decision" aria-label="${t('testDecision')}"><option value="approved" ${review.decision === 'approved' ? 'selected' : ''}>${t('testApproved')}</option><option value="changes_requested" ${review.decision === 'changes_requested' ? 'selected' : ''}>${t('testChanges')}</option></select></label><label>${t('testComment')}<textarea name="comment" maxlength="10000">${esc(review.comment)}</textarea></label><details><summary>${t('testQuestionComment')}</summary>${study.sections.flatMap(section => section.questions).map(question => `<label>${esc(question.code)} · ${esc(question.text)}<textarea data-question-comment="${esc(question.code)}" maxlength="2000">${esc(review.questions[question.code] ?? '')}</textarea></label>`).join('')}</details><button class="button primary" type="submit" ${busy ? 'disabled' : ''}>${t('testSend')}</button><p id="review-feedback-status" role="status"></p></form>`}</section>` : ''}</main>`;
    root.querySelectorAll('[data-review-action]').forEach(element => { element.onclick = () => {
      capture();
      const action = element.dataset.reviewAction;
      if (action === 'back') { stop(); onBack(); return; }
      if (action === 'html' || action === 'json') return downloadQuestionnaire(study, action);
      if (action === 'print') { mode = 'view'; render(); window.print(); return; }
      if (action === 'view' || action === 'try') { mode = action; render(); return; }
      if (action === 'reset') { answers = {}; render(); return; }
      if (action === 'check') root.querySelector('#review-test-status').textContent = testAnswersComplete(study, answers) ? copy.testComplete : copy.testIncomplete;
    }; });
    root.querySelectorAll('[data-test-answer], [data-test-refusal]').forEach(element => { element.onchange = () => {
      capture();
      const code = element.dataset.testAnswer ?? element.dataset.testRefusal;
      const question = study.sections.flatMap(section => section.questions).find(item => item.code === code);
      let value;
      if (element.dataset.testRefusal) value = element.checked ? 97 : undefined;
      else if (isFreeEntry(question.type)) { try { value = cleanFreeAnswer(question, element.value); } catch (error) { root.querySelector('#review-test-status').textContent = error.message; return; } }
      else if (question.type === 'multi') {
        const inputs = [...root.querySelectorAll('[data-test-answer]')].filter(input => input.dataset.testAnswer === code);
        const exclusive = item => [97, ...(question.exclusiveCodes ?? [])].map(String).includes(item);
        if (element.checked) inputs.forEach(input => { if (input !== element && (exclusive(element.value) || exclusive(input.value))) input.checked = false; });
        value = inputs.filter(input => input.checked).map(input => input.value);
        try { validateSelection(question, value); } catch { element.checked = false; root.querySelector('#review-test-status').textContent = copy.testSelectionError; return; }
      } else value = element.value;
      answers = cleanTestAnswers(study, { ...answers, [code]: value });
      render();
    }; });
    const form = root.querySelector('#review-feedback');
    if (form) form.onsubmit = async event => {
      event.preventDefault(); if (busy) return; capture();
      if (review.decision === 'changes_requested' && !review.comment.trim() && !Object.values(review.questions).some(value => value.trim())) { root.querySelector('#review-feedback-status').textContent = copy.testFeedbackRequired; return; }
      busy = true; const submit = form.querySelector('[type=submit]'); submit.disabled = true;
      try {
        // Deliberately exclude every test answer from the network payload.
        await onSubmit(structuredClone(review));
        sent = true; render();
      } catch (error) { if (!stopped) root.querySelector('#review-feedback-status').textContent = copy[error.code] ?? copy.testConnectionError; }
      finally { busy = false; if (!stopped && !sent) submit.disabled = false; }
    };
  }
  function stop() { stopped = true; answers = {}; }
  render();
  return stop;
}
