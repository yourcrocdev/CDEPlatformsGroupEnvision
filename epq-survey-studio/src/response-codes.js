import { isFreeEntry } from './question-types.js';

export function parseResponseCodes(question, value) {
  const codes = value.trim() ? value.trim().split(/[\s,]+/) : [];
  const allowed = new Set(question.options.filter(o => String(o.code) !== '97').map(o => String(o.code)));
  if (question.allowRefusal) allowed.add('97');
  if (isFreeEntry(question.type)) {
    if (!codes.length) return undefined;
    if (question.allowRefusal && codes.length === 1 && codes[0] === '97') return 97;
    throw new Error('For typed answers, leave the code blank or enter 97 if refusal is allowed.');
  }
  if (codes.some(code => !allowed.has(code))) throw new Error('Enter one of the listed response codes.');
  if (question.type !== 'multi' && codes.length > 1) throw new Error('Enter only one response code.');
  validateSelection(question,codes);
  if (codes.includes('97') && codes.length > 1) throw new Error('Prefer not to say (97) must be recorded on its own.');
  if (new Set(codes).size !== codes.length) throw new Error('Enter each response code only once.');
  return codes.length ? question.type === 'multi' ? codes : codes[0] : undefined;
}

export function validateSelection(question,values){const exclusive=new Set([97,...(question.exclusiveCodes??[])].map(String));if(values.length>1&&values.some(value=>exclusive.has(String(value))))throw new Error('Select this response on its own.');if(question.maxSelections&&values.length>question.maxSelections)throw new Error('Select up to '+question.maxSelections+' answers.');}
