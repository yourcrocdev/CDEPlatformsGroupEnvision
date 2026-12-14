import { brand as siteBrand } from './brand.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The task-based home screen: start something, or pick up what needs attention.
export function homeDashboard({ getStudy, getDraftCount, getPendingCount, go }) {
  const state = { documents: null, tally: null, interviews: null, error: '' };
  const api = async path => { const response = await fetch(path, { cache: 'no-store' }); if (!response.ok) throw new Error('unavailable'); return response.json(); };

  async function load(render) {
    const [documents, tally, interviews] = await Promise.allSettled([api('/api/documents'), api('/api/tally'), api('/api/interviews?limit=5')]);
    state.documents = documents.status === 'fulfilled' ? documents.value.documents ?? [] : null;
    state.tally = tally.status === 'fulfilled' ? tally.value.connections ?? [] : null;
    state.interviews = interviews.status === 'fulfilled' ? interviews.value.interviews ?? [] : null;
    render();
  }

  const card = (action, title, text, primary = false) => `<button type="button" class="home-card ${primary ? 'primary' : ''}" data-home="${esc(action)}"><strong>${esc(title)}</strong><span>${esc(text)}</span></button>`;

  function attention() {
    const items = [];
    const drafts = getDraftCount(), pending = getPendingCount();
    if (drafts) items.push({ action: 'interviews', text: `${plural(drafts, 'unfinished interview', 'unfinished interviews')} to continue`, cta: 'Continue' });
    if (pending) items.push({ action: 'interviews', text: `${plural(pending, 'finished interview', 'finished interviews')} waiting to be saved to ${siteBrand.sync}`, cta: 'Save now' });
    for (const d of state.documents ?? []) if (/suggest|submitted|review/i.test(d.reviewStatus ?? '') && !/not shared/i.test(d.reviewStatus)) items.push({ action: 'documents', text: `${d.title}: ${d.reviewStatus}`, cta: 'Open' });
    for (const c of state.tally ?? []) if (c.lastError) items.push({ action: 'interviews-tally', text: `Tally connection “${c.name}” reported a problem`, cta: 'Check' });
    return items;
  }

  function markup() {
    const study = getStudy(), items = attention();
    let html = `<div class="page-heading"><h1>What would you like to do?</h1><p>Working on <strong>${esc(study.title || 'Untitled questionnaire')}</strong> (version ${esc(study.version)}). <button type="button" class="link-button" data-home="library">Switch questionnaire</button></p></div>`;
    html += '<div class="home-cards">' + card('start', 'Start an interview', 'Run a new interview with the current questionnaire.', true) + card('new-questionnaire', 'Build a questionnaire', 'Start from a template, import a spreadsheet, or edit the current one.') + card('documents', 'Review a document', 'Upload a Word file and invite people to comment or suggest changes.') + card('interviews-tally', 'Connect Tally', 'Bring Tally form submissions straight into your interviews.') + card('coding', 'Code responses', 'Tag themes in answers, documents and questionnaires, and compare coders.') + '</div>';
    html += '<section class="panel"><h2>Needs your attention</h2>';
    html += items.length ? '<ul class="attention-list">' + items.map(i => `<li><span>${esc(i.text)}</span><button type="button" class="button" data-home="${esc(i.action)}">${esc(i.cta)}</button></li>`).join('') + '</ul>' : `<p class="muted">${state.documents === null && state.tally === null ? 'Checking…' : 'Nothing needs attention right now.'}</p>`;
    html += '</section>';
    const recent = state.interviews ?? [];
    if (recent.length) html += '<section class="panel"><div class="section-heading"><h2>Latest interviews</h2><button type="button" class="button" data-home="interviews">See all</button></div><ul class="attention-list">' + recent.map(i => `<li><span><strong>${esc(i.participantCode ?? i.id.slice(0, 8))}</strong> · ${esc(i.title)}${i.source === 'tally' ? ' · Tally' : ''}${i.isTest ? ' · Practice' : ''}</span><span class="muted small">${esc(new Date(i.savedAt).toLocaleString('en-GB'))}</span></li>`).join('') + '</ul></section>';
    return html;
  }

  function bind(root) { root.querySelectorAll('[data-home]').forEach(el => { el.onclick = () => go(el.dataset.home); }); }
  return { markup, bind, load, __test: { state } };
}
