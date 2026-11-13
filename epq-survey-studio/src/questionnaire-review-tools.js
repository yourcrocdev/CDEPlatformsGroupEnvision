import {identityLabel} from './researcher-profile.js';
import { interfaceText } from './appearance.js';
import { visibleQuestions } from './engine.js';
import { responseOptions } from './study-tools.js';
import { validateSelection } from './response-codes.js';

export const escapeReview = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
export function reviewQuestions(study, answers) {
  const visible = visibleQuestions(study, answers), result = [];
  for (const question of visible) {
    result.push(question);
    if (question.endsInterviewUnless != null && answers[question.code] != null && String(answers[question.code]) !== String(question.endsInterviewUnless)) break;
  }
  return result;
}
export function cleanTestAnswers(study, answers) {
  const allowed = new Set(reviewQuestions(study, answers).map(question => question.code));
  return Object.fromEntries(Object.entries(answers).filter(([code]) => allowed.has(code)));
}
export function testAnswersComplete(study, answers) {
  return reviewQuestions(study, answers).every(question => {
    const value = answers[question.code];
    if (question.required && (value == null || value === '' || (Array.isArray(value) && !value.length))) return false;
    try { if (question.type === 'multi') validateSelection(question, value ?? []); } catch { return false; }
    return true;
  });
}
export function routingText(study, question) {
  const text = interfaceText(study), rule = question.routing;
  if (!rule) return text.testAlways;
  const operators = { equals: text.testEquals, 'not-equals': text.testNotEquals, greater: text.testGreater, 'includes-any': text.testIncludes };
  return `${rule.source} ${operators[rule.operator] ?? rule.operator} ${rule.value}`;
}
export function questionnaireMarkup(study) {
  const text = interfaceText(study), esc = escapeReview;
  return `<h1>${esc(study.title)}</h1><p>${esc(study.description)}</p><p class="researcher-identity">${esc(identityLabel(study.researcher))}</p><p>${esc(text.testVersion)}: ${esc(study.version)}</p><p>${esc(text.testNotice)}</p>${study.sections.map(section => `<section><h2>${esc(section.title)}</h2>${section.interviewerScript ? `<p class="notes">${esc(section.interviewerScript)}</p>` : ''}${section.participantIntro ? `<p class="notes">${esc(section.participantIntro)}</p>` : ''}${section.questions.map(question => `<article><h3>${esc(question.sourceRef ? question.sourceRef + ' · ' : '')}${esc(question.code)} · ${esc(question.text)}</h3><p>${esc(question.privateMode ? text.participantMode : text.researcherMode)} · ${esc(question.required ? text.testRequired : text.testOptional)} · ${esc(text.testType)}: ${esc(text[{ single: 'testSingle', multi: 'testMulti', scale: 'testScale', text: 'testText' }[question.type]])}</p>${[question.beforeScript, question.instruction, question.participantNote].filter(Boolean).map(note => `<p class="notes">${esc(note)}</p>`).join('')}${question.type === 'text' ? '' : `<ul>${responseOptions(study, question).map(option => `<li>${esc(option.code)} — ${esc(option.label)}</li>`).join('')}</ul>`}<p>${esc(text.testRouting)}: ${esc(routingText(study, question))}</p>${question.endsInterviewUnless != null ? `<p>${esc(text.testGate)}: ${esc(question.endsInterviewUnless)}</p>` : ''}</article>`).join('')}</section>`).join('')}`;
}
export function questionnaireHTML(study) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escapeReview(study.title)}</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#25352d;max-width:900px;margin:40px auto;padding:20px}h1,h2{color:#008638}article{border-top:1px solid #ccc;padding:12px 0;break-inside:avoid}.notes{white-space:pre-wrap}h2{break-after:avoid}@media print{body{margin:0;max-width:none}}</style></head><body>${questionnaireMarkup(study)}</body></html>`;
}
export function downloadQuestionnaire(study, format = 'html') {
  const url = URL.createObjectURL(new Blob([format === 'html' ? questionnaireHTML(study) : JSON.stringify(study, null, 2)], { type: format === 'html' ? 'text/html;charset=utf-8' : 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'questionnaire-review.' + format; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
