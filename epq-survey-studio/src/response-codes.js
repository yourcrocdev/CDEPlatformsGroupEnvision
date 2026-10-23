export function parseResponseCodes(question, value) {
  const codes = value.trim() ? value.trim().split(/[\s,]+/) : [];
  const allowed = new Set(question.options.filter(o => String(o.code) !== '97').map(o => String(o.code)));
  if (question.allowRefusal) allowed.add('97');
  if (question.type === 'text') {
    if (!codes.length) return undefined;
    if (question.allowRefusal && codes.length === 1 && codes[0] === '97') return 97;
    throw new Error('For free text, leave the code blank or enter 97 if refusal is allowed.');
  }
  if (codes.some(code => !allowed.has(code))) throw new Error('Enter one of the listed response codes.');
  if (question.type !== 'multi' && codes.length > 1) throw new Error('Enter only one response code.');
  if (codes.includes('97') && codes.length > 1) throw new Error('Prefer not to say (97) must be recorded on its own.');
  if (new Set(codes).size !== codes.length) throw new Error('Enter each response code only once.');
  return codes.length ? question.type === 'multi' ? codes : codes[0] : undefined;
}
