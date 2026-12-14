import { brand as siteBrand } from '../epq-survey-studio/src/brand.js';
/**
 * Watermark configuration for shared document previews and exports.
 * Supported placeholders: {DATETIME}, {DATE}, {TIME}, {ROLE}, {DOCUMENT}, {REVIEWER}
 */
export const DEFAULT_DOCUMENT_WATERMARK = siteBrand.watermark;
export const WATERMARK_ROLES = Object.freeze(['RESEARCHER','REVIEWER','EDITOR']);
const MAX_TEMPLATE_LENGTH = 180;
const TOKENS = new Set(['DATETIME','DATE','TIME','ROLE','DOCUMENT','REVIEWER']);
const fail = message => Object.assign(new Error(message), { status: 400 });

function safeText(value, max = 100) {
  return String(value ?? '').replace(/[\r\n\t\0-\x1f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
export function validateWatermarkConfig(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail('Invalid watermark settings.');
  const enabled = input.enabled !== false;
  const template = input.template == null ? DEFAULT_DOCUMENT_WATERMARK : String(input.template);
  if (!template.trim() || template.length > MAX_TEMPLATE_LENGTH) throw fail('Watermark text must be between 1 and 180 characters.');
  const unknown = [...template.matchAll(/\{([^{}]+)\}/g)].map(match => match[1]).filter(token => !TOKENS.has(token));
  if (unknown.length) throw fail('Unsupported watermark placeholder: ' + unknown[0]);
  if (/[<>\r\n]/.test(template)) throw fail('Watermark text cannot contain markup or line breaks.');
  return { enabled, template: template.trim() };
}
export function renderDocumentWatermark(config, context = {}) {
  const settings = validateWatermarkConfig(config);
  if (!settings.enabled) return null;
  const instant = context.datetime ? new Date(context.datetime) : new Date();
  if (Number.isNaN(instant.getTime())) throw fail('Invalid watermark date.');
  const datetime = instant.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
  const values = {
    DATETIME: datetime,
    DATE: instant.toISOString().slice(0, 10),
    TIME: instant.toISOString().slice(11, 19) + ' UTC',
    ROLE: safeText(context.role || 'REVIEWER', 30).toUpperCase(),
    DOCUMENT: safeText(context.documentTitle || 'Untitled document', 80),
    REVIEWER: safeText(context.reviewer || 'Authorised reviewer', 80)
  };
  return settings.template.replace(/\{([A-Z]+)\}/g, (_match, token) => values[token] ?? '');
}
export function documentWatermarkFooter(config, context = {}) {
  const text = renderDocumentWatermark(config, context);
  return text ? { text, placement: 'bottom', repeat: true, ariaLabel: 'Document sharing watermark' } : null;
}
