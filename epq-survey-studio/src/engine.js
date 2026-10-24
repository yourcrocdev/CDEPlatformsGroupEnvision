import { SPECIAL_CODES } from './questionnaire.js';

export function shouldShow(question, answers) {
  const rule = question.routing;
  if (!rule) return true;
  const answer = answers[rule.source];
  if (answer == null || [96, 97, 98, 99].includes(Number(answer))) return false;
  const values = Array.isArray(answer) ? answer : [answer];
  if (rule.operator === 'includes-any') return values.some(value=>String(rule.value).split(',').map(v=>v.trim()).includes(String(value)));
  if (rule.operator === 'equals') return values.some(value => String(value) === String(rule.value));
  if (rule.operator === 'not-equals') return values.every(value => String(value) !== String(rule.value));
  if (rule.operator === 'greater') return !Array.isArray(answer) && Number.isFinite(Number(answer)) && Number(answer) > Number(rule.value);
  return false;
}

export function visibleQuestions(study, answers) {
  const effective = {};
  return study.sections.flatMap(section => section.questions).filter(question => {
    if (!shouldShow(question, effective)) return false;
    effective[question.code] = answers[question.code];
    return true;
  });
}

export function validateStudy(study) {
  const seen = new Set();
  const errors = [];
  for (const question of study.sections.flatMap(section => section.questions)) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(question.code)) errors.push('Variable codes must start with a letter and contain only letters, digits and underscores.');
    if (seen.has(question.code)) errors.push(`Duplicate variable code: ${question.code}`);
    if (question.routing && !seen.has(question.routing.source)) errors.push(`${question.code}: routing must refer to an earlier question.`);
    const codes = question.options.map(option => String(option.code));
    if (new Set(codes).size !== codes.length) errors.push(`${question.code}: option codes must be unique.`);
    seen.add(question.code);
  }
  return errors;
}

export function responseRecord(study, answers) {
  const visible = new Set(visibleQuestions(study, answers).map(question => question.code));
  return Object.fromEntries(study.sections.flatMap(section => section.questions).map(question => [question.code,
    visible.has(question.code) ? answers[question.code] ?? SPECIAL_CODES.MISSING : SPECIAL_CODES.NOT_APPLICABLE]));
}
