import { brand as siteBrand } from './brand.js';
// Global email branding. Shared by the workspace (editing and preview) and the
// server (outgoing email). Saved branding overrides the per-questionnaire brand,
// product and colour fields; with nothing saved, existing templates are unchanged.
export const defaultBranding = Object.freeze({
  brand: siteBrand.owner, product: siteBrand.org ? siteBrand.product : '',
  accent: '#008638', dark: '#123c2c', canvas: '#eef4ef', card: '#ffffff', ink: '#273c31',
  copyright: siteBrand.copyright
});
export const brandingColourKeys = ['accent', 'dark', 'canvas', 'card', 'ink'];
const fail = code => Object.assign(new Error(code), { code, status: 400 });
const colour = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export function validateBranding(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail('brandingInvalid');
  const brand = typeof input.brand === 'string' ? input.brand.trim() : '';
  const product = typeof input.product === 'string' ? input.product.trim() : '';
  const copyright = typeof input.copyright === 'string' ? input.copyright.trim() : '';
  if (!brand || brand.length > 80 || /[\u0000-\u001f]/.test(brand)) throw fail('brandingInvalid');
  if (product.length > 80 || /[\u0000-\u001f]/.test(product)) throw fail('brandingInvalid');
  if (copyright.length > 300 || /[\u0000-\u0009\u000b-\u001f]/.test(copyright)) throw fail('brandingInvalid');
  const result = { brand, product, copyright };
  for (const key of brandingColourKeys) {
    if (!colour(input[key])) throw fail('brandingInvalid');
    result[key] = input[key].toLowerCase();
  }
  return result;
}

// Tolerant read of saved branding: any missing or unusable field falls back to the default.
export function brandingOrDefault(saved) {
  const source = saved && typeof saved === 'object' ? saved : {};
  const text = (key, max) => typeof source[key] === 'string' && source[key].length <= max && !/[\u0000-\u0009\u000b-\u001f]/.test(source[key]) ? source[key] : defaultBranding[key];
  const result = { brand: text('brand', 80).trim() || defaultBranding.brand, product: text('product', 80).trim(), copyright: text('copyright', 300).trim() };
  for (const key of brandingColourKeys) result[key] = colour(source[key]) ? source[key].toLowerCase() : defaultBranding[key];
  return result;
}

export function studyWithBranding(study, branding) {
  if (!branding) return study;
  const b = brandingOrDefault(branding);
  return { ...study, ui: { ...(study?.ui ?? {}), inviteBrand: b.brand, inviteProduct: b.product, inviteAccent: b.accent, inviteDark: b.dark, inviteCanvas: b.canvas, inviteCard: b.card, inviteInk: b.ink, inviteCopyright: b.copyright, decisionCopyright: b.copyright } };
}
