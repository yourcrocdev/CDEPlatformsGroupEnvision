// Question types that are answered by typing a value rather than choosing from listed options.
export const QUESTION_TYPES = {
  single: 'Single choice',
  multi: 'Multiple choice',
  scale: 'Rating scale',
  text: 'Free text',
  number: 'Number',
  date: 'Date'
};
export const TYPE_NAMES = Object.keys(QUESTION_TYPES);
export const isFreeEntry = type => type === 'text' || type === 'number' || type === 'date';
const has = value => value != null && String(value).trim() !== '';
export const RESERVED_NUMBERS = [96, 97, 98, 99];

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number), date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

// Returns the cleaned answer, or throws an Error with a message safe to show to the person entering it.
export function cleanFreeAnswer(question, raw) {
  if (raw == null) return undefined;
  if (raw === 97 && question.allowRefusal) return 97;
  if (question.type === 'text') {
    if (typeof raw !== 'string' || raw.length > 20000) throw new Error('Invalid text answer.');
    return raw.trim() || undefined;
  }
  const text = String(raw).trim();
  if (!text) return undefined;
  if (question.type === 'number') {
    if (!/^-?\d+(\.\d+)?$/.test(text) || text.length > 20) throw new Error('Enter a number, such as 12 or 3.5.');
    const value = Number(text);
    if (RESERVED_NUMBERS.includes(value)) throw new Error('96 to 99 are reserved for missing-data codes and cannot be recorded as a number.');
    if (has(question.min) && value < Number(question.min)) throw new Error('Enter a number of at least ' + question.min + '.');
    if (has(question.max) && value > Number(question.max)) throw new Error('Enter a number no larger than ' + question.max + '.');
    return value;
  }
  if (question.type === 'date') {
    if (!validDate(text)) throw new Error('Enter a real date as year-month-day, such as 2026-03-27.');
    if (has(question.min) && text < question.min) throw new Error('Enter a date on or after ' + question.min + '.');
    if (has(question.max) && text > question.max) throw new Error('Enter a date on or before ' + question.max + '.');
    return text;
  }
  throw new Error('Unsupported question type.');
}

// Checks the optional limits a researcher sets on a number or date question.
export function limitProblems(question) {
  const problems = [];
  if (question.type === 'number') {
    for (const key of ['min', 'max']) if (has(question[key]) && !Number.isFinite(Number(question[key]))) problems.push(`${question.code}: the ${key === 'min' ? 'smallest' : 'largest'} allowed number must be a number.`);
    if (has(question.min) && has(question.max) && Number(question.min) > Number(question.max)) problems.push(`${question.code}: the smallest number is larger than the largest.`);
  }
  if (question.type === 'date') {
    for (const key of ['min', 'max']) if (has(question[key]) && !validDate(String(question[key]))) problems.push(`${question.code}: the ${key === 'min' ? 'earliest' : 'latest'} date must be year-month-day.`);
    if (has(question.min) && has(question.max) && String(question.min) > String(question.max)) problems.push(`${question.code}: the earliest date is after the latest.`);
  }
  return problems;
}
