/**
 * Watermark configuration for shared document previews and exports.
 *
 * Default footer: CDESYNC-SHARED-(DATETIME)-ROLE
 * Supported placeholders are intentionally small and deterministic:
 * {DATETIME}, {DATE}, {TIME}, {ROLE}, {DOCUMENT}, {REVIEWER}
 */
export const DEFAULT_DOCUMENT_WATERMARK = 'CDESYNC-SHARED-({DATETIME})-{ROLE}';
export const WATERMARK_ROLES = Object.freeze(['RESEARCHER','REVIEWER','EDITOR']);

const MAX_TEMPLATE_LENGTH = 180;
const TOKENS = new Set(['DATETIME','DATE','TIME','ROLE','DOCUMENT','REVIEWER']);

function safeText(value, max = 100) {
  return String(value ?? '').replace(/[\\r\\n\\t\\0-\\x1f<>]/g, ' ').replace(/\\s+/g, ' ').trim().slice(0, max);
}

export function validateWatermarkConfig(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('Invalid watermark settings.'), { status: 400 });
  }
  const enabled = input.enabled !== false;
  const template = input.template == null ? DEFAULT_DOCUMENT_WATERMARK : String(input.template);
  if (!template.trim() || template.length > MAX_TEMPLATE_LENGTH) {
    throw Object.assign(new Error('Watermark text must be between 1 and 180 characters.'), { status: 400 });
  }
  const unknown = [...template.matchAll(/\\{([^{}]+)\\}/g)].map(match => match[1]).filter(token => !TOKENS.has(token));
  if (unknown.length) {
    throw Object.assign(new Error('Unsupported watermark placeholder: ' + unknown[0]), { status: 400 });
  }
  if (/[<>\\r\\n]/.test(template)) {
    throw Object.assign(new Error('Watermark text cannot contain markup or line breaks.'), { status: 400 });
  }
  return { enabled, template: template.trim() };
}

export function renderDocumentWatermark(config, context = {}) {
  const settings = validateWatermarkConfig(config);
  if (!settings.enabled) return null;
  const instant = context.datetime ? new Date(context.datetime) : new Date();
  if (Number.isNaN(instant.getTime())) {
    throw Object.assign(new Error('Invalid watermark date.'), { status: 400 });
  }
  const datetime = instant.toISOString().replace('T', ' ').replace(/\\.\\d{3}Z$/, ' UTC');
  const values = {
    DATETIME: datetime,
    DATE: instant.toISOString().slice(0, 10),
    TIME: instant.toISOString().slice(11, 19) + ' UTC',
    ROLE: safeText(context.role || 'REVIEWER', 30).toUpperCase(),
    DOCUMENT: safeText(context.documentTitle || 'Untitled document', 80),
    REVIEWER: safeText(context.reviewer || 'Authorised reviewer', 80)
  };
  return settings.template.replace(/\\{([A-Z]+)\\}/g, (_match, token) => values[token] ?? '');
}

/**
 * Returns a semantic footer descriptor for the in-portal document viewer.
 * UI layers must render the returned text as textContent/escaped text, never HTML.
 */
export function documentWatermarkFooter(config, context = {}) {
  const text = renderDocumentWatermark(config, context);
  return text ? { text, placement: 'bottom', repeat: true, ariaLabel: 'Document sharing watermark' } : null;
}
