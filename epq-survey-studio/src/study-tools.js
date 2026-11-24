import { initialStudy, flattenQuestions } from './questionnaire.js';
import { validateStudy } from './engine.js';
import { isFreeEntry, limitProblems, TYPE_NAMES } from './question-types.js';

export const wordingFields = {
  interviewerPart: ['Researcher section heading', 'Part 1 · Interview'],
  participantPart: ['Participant section heading', 'Part 2 · Your answers'],
  questionnaire: ['Other screens heading', 'Questionnaire'],
  handoverTitle: ['Handover title', 'Over to you'],
  readAloud: ['Handover script heading', 'Read to the participant'],
  handoverIntro: ['Handover script', 'The next questions are for you to answer yourself. Take your time. You can leave optional questions unanswered.'],
  handoverPrivacy: ['Handover reassurance', 'I’ll turn away while you answer. When you finish, return the device to me.'],
  handoverNote: ['Researcher handover note', 'Check that the participant understands the controls before handing over the device.'],
  handoverDecline: ['Decline button', 'Finish here'],
  handoverReady: ['Start self-completion button', 'Start answering'],
  declined: ['Declined self-completion message', 'Thank you. You have chosen not to complete the next section.'],
  consentDeclined: ['Consent declined message', 'The interview has ended. Thank you for your time.'],
  completionTitle: ['Completion title', 'All done'],
  completionMessage: ['Completion message', 'Thank you for taking part.'],
  returnDevice: ['Return device instruction', 'Please hand the device back to the researcher.'],
  exit: ['Return button', 'Return to workspace'],
  back: ['Back button', 'Back'],
  continue: ['Continue button', 'Continue'],
  cancel: ['Cancel button', 'Cancel interview'],
  required: ['Required hint', 'Please answer before continuing.'],
  optional: ['Optional hint', 'You can leave this question unanswered.'],
  questionCount: ['Question counter ({number} is replaced)', 'Question {number} in this part'],
  instruction: ['Researcher instruction heading', 'Interviewer note'],
  instructionFallback: ['Default interviewer note', 'Read the question and record the answer.'],
  responseCode: ['Response code field', 'Response code'],
  codeHelp: ['Single response code hint', 'Enter the answer code and press Enter.'],
  multiCodeHelp: ['Multiple response code hint', 'Enter each code separated by a comma.'],
  textCodeHelp: ['Free text code hint', 'Record the answer below, or enter 97 for refusal if allowed.'],
  codeColumn: ['Code column', 'Code'],
  answerColumn: ['Answer column', 'Answer'],
  recordedAnswer: ['Researcher text answer field', 'Recorded answer'],
  yourAnswer: ['Participant text answer field', 'Your answer'],
  refusal: ['Default refusal label (97)', 'Prefer not to say'],
  requiredError: ['Required answer error', 'Record an answer to continue.'],
  demoNotice: ['Completion save confirmation', 'Your interview has been saved privately. Thank you.'],
};
export function wording(study) {
  return { ...Object.fromEntries(Object.entries(wordingFields).map(([key, entry]) => [key, entry[1]])), ...study.wording };
}
export function responseOptions(study, question) {
  const options = isFreeEntry(question.type) ? [] : question.options.filter(o => String(o.code) !== '97');
  if (question.allowRefusal) options.push({ code: 97, label: question.options.find(o => String(o.code) === '97')?.label ?? wording(study).refusal });
  return options;
}
export function studyProblems(study) {
  const errors = validateStudy(study);
  const qs = flattenQuestions(study);
  if (!study.title.trim()) errors.push('Add a study title.');
  if (!qs.length) errors.push('Add at least one question.');
  let privateSeen = false;
  qs.forEach(q => {
    if (q.privateMode) privateSeen = true;
    else if (privateSeen) errors.push(`${q.code}: move interview questions before self-completion.`);
    if (!q.text.trim()) errors.push(`${q.code}: add question text.`);
    errors.push(...limitProblems(q));
    if (!isFreeEntry(q.type) && !responseOptions(study, q).length) errors.push(`${q.code}: add an answer option.`);
    if (q.options.some(o => !String(o.code).trim() || !o.label.trim())) errors.push(`${q.code}: complete all option codes and labels.`);
    if (q.routing && (!['equals', 'not-equals', 'greater', 'includes-any'].includes(q.routing.operator) || String(q.routing.value).trim() === '')) errors.push(`${q.code}: complete the routing rule.`);
    if (q.endsInterviewUnless != null && (q.type !== 'single' || !q.required || !responseOptions(study,q).some(o => String(o.code) === String(q.endsInterviewUnless)))) errors.push(`${q.code}: the continue code needs a required single-choice question and a matching answer option.`);
  });
  return [...new Set(errors)];
}
export function importStudy(text) {
  const study = JSON.parse(text);
  if (!study || typeof study !== 'object' || !Array.isArray(study.sections) || !study.sections.length) throw new Error('This file needs a study with at least one section.');
  for (const key of ['id', 'title', 'description', 'version']) if (typeof study[key] !== 'string') throw new Error(`Study ${key} must be text.`);
  const ids = new Set();
  for (const s of study.sections) {
    if(s.interviewerScript!=null&&typeof s.interviewerScript!=='string')throw new Error('Invalid interviewer script.');
    if (!s || typeof s.id !== 'string' || ids.has(s.id) || typeof s.title !== 'string' || !Array.isArray(s.questions)) throw new Error('Sections need unique IDs, titles and question lists.');
    ids.add(s.id);
    for (const q of s.questions) {
      if (!q || !TYPE_NAMES.includes(q.type) || ['code','text','instruction'].some(k => typeof q[k] !== 'string') || !Array.isArray(q.options)) throw new Error('A question is incomplete or has an unsupported type.');
      if (['sensitive','privateMode','required','allowRefusal'].some(k => typeof q[k] !== 'boolean')) throw new Error('Question settings must be true or false.');
      if (q.options.some(o => !o || !['string','number'].includes(typeof o.code) || typeof o.label !== 'string')) throw new Error('Each answer needs a code and text label.');
      if (q.routing != null && (typeof q.routing !== 'object' || typeof q.routing.source !== 'string' || !['string','number'].includes(typeof q.routing.value))) throw new Error('A routing rule is incomplete.');
    }
  }
  if (study.wording != null && (typeof study.wording !== 'object' || Array.isArray(study.wording) || Object.values(study.wording).some(v => typeof v !== 'string'))) throw new Error('Screen wording must contain text values.');
  const errors = studyProblems(study);
  if (errors.length) throw new Error(errors.join('\n'));
  return structuredClone(study);
}
export function loadDraft(storage) {
  try {
    const raw = storage.getItem('cde-survey-draft');
    if (!raw) return { study: structuredClone(initialStudy) };
    // Local drafts may be incomplete; imports are validated separately.
    const value = JSON.parse(raw);
    if (!value.study?.sections?.length) throw new Error('Invalid draft');
    return value;
  } catch { return { study: structuredClone(initialStudy), warning: 'Could not restore the saved draft. Import a backup if you have one.' }; }
}
export function codebookCSV(study) {
  const rows = [['Study','Version','Section','Original reference','Variable','Question','Type','Mode','Instruction','Required','Answer code','Answer label','Routing','Continue code']];
  for (const s of study.sections) for (const q of s.questions) {
    for (const o of responseOptions(study,q).length ? responseOptions(study,q) : [{code:'',label:'Free text'}]) rows.push([study.title,study.version,s.title,q.sourceRef??'',q.code,q.text,q.type,q.privateMode?'Self-completion':'Interview',q.instruction,q.required,o.code,o.label,q.routing?`${q.routing.source} ${q.routing.operator} ${q.routing.value}`:'',q.endsInterviewUnless??'']);
  }
  return '\uFEFF' + rows.map(row => row.map(value => { const text = String(value); return '"' + (/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replaceAll('"','""') + '"'; }).join(',')).join('\r\n');
}
