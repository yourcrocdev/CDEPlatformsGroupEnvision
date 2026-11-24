import { defaultBranding, brandingColourKeys, validateBranding, brandingOrDefault } from './email-branding.js';
import { emailLayout, emailParagraph, emailButton } from './email-layout.js';
import { escapeReview as esc } from './questionnaire-review-tools.js';

const colourLabels = { accent: 'Accent (buttons, rules)', dark: 'Headings', canvas: 'Page background', card: 'Email background', ink: 'Body text' };
const messages = {
  brandingInvalid: 'Check the brand name, the six-digit colours (for example #008638) and the copyright text.',
  brandingConflict: 'Branding was changed on another device. Reload before saving.',
  brandingUnavailable: 'Email branding is unavailable right now. Nothing was changed.'
};

export function brandingDashboard({ render }) {
  let saved = null, draft = { ...defaultBranding }, revision = null, busy = false, dirty = false, message = '', loaded = false, sequence = 0;

  function previewHtml() {
    const brand = brandingOrDefault(draft), year = new Date().toLocaleDateString('en-GB', { timeZone: 'Europe/London', year: 'numeric' });
    const body = `<h1 style="font-size:26px;line-height:1.25;color:${brand.dark};margin:0 0 22px;font-weight:600">Sample email heading</h1><p style="${emailParagraph}">This preview shows how your brand name, colours and copyright appear in invitation and notification emails.</p><p style="margin:0">${emailButton('#', 'Sample button', brand.accent)}</p>`;
    return emailLayout({ origin: location.origin, title: 'Branding preview', preheader: '', brand: brand.brand, product: brand.product, identity: '', body, footer: '', copyright: brand.copyright.replace(/\{year\}/g, year), disclaimer: '', palette: { accent: brand.accent, canvas: brand.canvas, card: brand.card, ink: brand.ink } });
  }

  function markup() {
    const lock = busy ? 'disabled' : '';
    const colours = brandingColourKeys.map(key => `<div class="branding-colour"><label>${esc(colourLabels[key])}<span class="branding-colour-row"><input type="color" data-branding-colour="${key}" value="${esc(brandingOrDefault(draft)[key])}" ${lock}><input data-branding-field="${key}" value="${esc(draft[key])}" maxlength="7" spellcheck="false" ${lock}></span></label></div>`).join('');
    return `<section class="panel branding-settings"><div class="section-heading"><div><div class="eyebrow">EMAIL BRANDING</div><h2>Email branding</h2></div></div>
<p class="muted small">Applies to every email sent from Envision: questionnaire invitations, review decisions and document invitations. Saved values replace the brand name, product name, colours and copyright in each email template. Subjects, headings, messages, footers and disclaimers stay editable per email.</p>
<div class="form-grid"><label>Brand name<input data-branding-field="brand" value="${esc(draft.brand)}" maxlength="80" ${lock}></label><label>Product name (optional)<input data-branding-field="product" value="${esc(draft.product)}" maxlength="80" ${lock}></label></div>
<div class="branding-colours">${colours}</div>
<label>Copyright line<textarea data-branding-field="copyright" rows="2" maxlength="300" ${lock}>${esc(draft.copyright)}</textarea></label><p class="muted small">Use <code>{year}</code> for the current year. The logo is the existing CDE logo.</p>
<div class="review-controls"><button class="button primary" data-branding-action="save" ${lock}>Save branding</button><button class="button" data-branding-action="reset" ${lock}>Restore CDE defaults</button><button class="button" data-branding-action="reload" ${lock}>Reload saved</button></div>
<p role="status">${busy ? 'Working…' : esc(message || (saved ? '' : 'Not saved yet. Emails use the wording and colours set on each template.'))}</p>
<h3>Preview</h3><iframe class="branding-preview" title="Email branding preview" sandbox="" srcdoc="${esc(previewHtml())}"></iframe></section>`;
  }

  async function request(method, body) {
    const response = await fetch('/api/email-branding', { method, cache: 'no-store', signal: AbortSignal.timeout(12000), ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.code), { code: result.code });
    return result;
  }

  async function load({ discard = false } = {}) {
    if (busy) return;
    const operation = ++sequence;
    try {
      const result = await request('GET');
      if (operation !== sequence) return;
      if (dirty && !discard) { if (revision !== result.revision) message = messages.brandingConflict; return; }
      saved = result.branding; draft = { ...brandingOrDefault(saved) }; revision = result.revision; dirty = false; message = ''; loaded = true;
    } catch (error) { message = messages[error.code] ?? messages.brandingUnavailable; }
    finally { if (operation === sequence) render(); }
  }

  function bind(root) {
    const refresh = () => { const frame = root.querySelector('.branding-preview'); if (frame) frame.srcdoc = previewHtml(); };
    root.querySelectorAll('[data-branding-field]').forEach(input => input.addEventListener('input', () => {
      const key = input.dataset.brandingField; draft[key] = input.value; dirty = true;
      if (brandingColourKeys.includes(key) && /^#[0-9a-f]{6}$/i.test(input.value)) { const swatch = root.querySelector(`[data-branding-colour="${key}"]`); if (swatch) swatch.value = input.value.toLowerCase(); }
      refresh();
    }));
    root.querySelectorAll('[data-branding-colour]').forEach(input => input.addEventListener('input', () => {
      const key = input.dataset.brandingColour; draft[key] = input.value; dirty = true;
      const text = root.querySelector(`[data-branding-field="${key}"]`); if (text) text.value = input.value;
      refresh();
    }));
    root.querySelectorAll('[data-branding-action]').forEach(button => {
      button.onclick = async () => {
        if (busy) return;
        const action = button.dataset.brandingAction;
        if (action === 'reload') return load({ discard: true });
        if (action === 'reset') { draft = { ...defaultBranding }; dirty = true; message = 'Defaults restored. Save to apply them.'; render(); return; }
        let branding;
        try { branding = validateBranding(draft); } catch { message = messages.brandingInvalid; render(); return; }
        busy = true; const operation = ++sequence; message = ''; render();
        try { const result = await request('PUT', { branding, revision }); saved = result.branding; draft = { ...saved }; revision = result.revision; dirty = false; message = 'Email branding saved.'; loaded = true; }
        catch (error) { message = messages[error.code] ?? messages.brandingUnavailable; }
        finally { busy = false; if (operation === sequence) render(); }
      };
    });
  }

  return { markup, bind, load, get: () => saved ? { ...saved } : null, isLoaded: () => loaded };
}
