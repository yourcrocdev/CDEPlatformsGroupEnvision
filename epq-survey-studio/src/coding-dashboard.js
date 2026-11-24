const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TABS = [['sources', 'Sources'], ['code', 'Code text'], ['codebook', 'Codebook'], ['results', 'Results and agreement'], ['export', 'Export']];
const KIND = { response: 'Survey answer', document: 'Document', questionnaire: 'Questionnaire', other: 'Other' };
const CHUNK = 40000;

// Free-text answers from stored interview records, one source per answer.
export function responseCandidates(records) {
  const items = [];
  for (const record of records) for (const section of record?.study?.sections ?? []) for (const question of section.questions ?? []) {
    const value = record.answers?.[question.code];
    if (question.type === 'text' && typeof value === 'string' && value.trim()) items.push({ kind: 'response', ref: `${record.id}:${question.code}`, label: `${record.participantCode ?? record.id.slice(0, 8)} · ${question.code}`, text: value });
  }
  return items;
}
// A Word document becomes one source, or several when it is long, split at paragraph breaks.
export function documentCandidates(detail) {
  const paragraphs = (detail?.paragraphs ?? []).map(p => p.text).filter(Boolean), parts = [];
  let current = '';
  for (const text of paragraphs) {
    if (current && current.length + text.length + 2 > CHUNK) { parts.push(current); current = ''; }
    current += (current ? '\n\n' : '') + text.slice(0, CHUNK);
  }
  if (current) parts.push(current);
  return parts.map((text, i) => ({ kind: 'document', ref: `${detail.id}:${detail.currentVersion}:${i + 1}`, label: parts.length > 1 ? `${detail.filename} (part ${i + 1} of ${parts.length})` : detail.filename, text }));
}
// The questions of a questionnaire as one source, so wording and instructions can be coded.
export function questionnaireCandidates(study) {
  if (!study?.sections) return [];
  const text = study.sections.map(section => `${section.title}\n` + section.questions.map(q => `${q.code} — ${q.text}${q.instruction ? `\nNote: ${q.instruction}` : ''}${q.options?.length && q.type !== 'text' ? '\nAnswers: ' + q.options.map(o => `${o.code}=${o.label}`).join('; ') : ''}`).join('\n\n')).join('\n\n');
  return text.trim() ? [{ kind: 'questionnaire', ref: `${study.id}:${study.version}`, label: `${study.title} (v${study.version})`, text: text.slice(0, 50000) }] : [];
}

// Text with the coded passages wrapped in marks. Overlaps are handled by splitting at every boundary.
export function highlightHtml(text, segments, codes) {
  const points = new Set([0, text.length]);
  for (const s of segments) { points.add(Math.max(0, s.start)); points.add(Math.min(text.length, s.end)); }
  const ordered = [...points].sort((a, b) => a - b);
  let html = '';
  for (let i = 0; i < ordered.length - 1; i++) {
    const from = ordered[i], to = ordered[i + 1], piece = text.slice(from, to);
    if (!piece) continue;
    const active = segments.filter(s => s.start <= from && s.end >= to);
    if (!active.length) { html += esc(piece); continue; }
    const names = active.map(s => codes.find(c => c.id === s.codeId)?.name ?? 'Code').join(', '), colour = codes.find(c => c.id === active[0].codeId)?.colour ?? '#666666';
    html += `<mark style="--mark:${esc(/^#[0-9a-f]{6}$/i.test(colour) ? colour : '#666666')}" title="${esc(names)}">${esc(piece)}</mark>`;
  }
  return html;
}

export function codingDashboard({ render, status, getStudy }) {
  const state = { projects: [], selected: null, project: null, tab: 'sources', sourceId: null, coder: '', codeId: '', agreement: null, pair: ['', ''], frequencies: [], busy: false, error: '', candidates: null, loaded: false };
  const api = async (path, options = {}) => {
    const response = await fetch(path, { cache: 'no-store', ...options, ...(options.body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) } : {}) });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'The request could not be completed.');
    return body;
  };
  const guard = async work => { state.busy = true; state.error = ''; render(); try { await work(); } catch (error) { state.error = error.message; } state.busy = false; render(); };
  const act = (action, body = {}) => api('/api/coding/' + encodeURIComponent(state.selected), { method: 'PATCH', body: { action, ...body } }).then(result => { state.project = result.project; state.frequencies = result.frequencies; state.agreement = null; return result.result; });
  const button = (action, label, extra = '') => `<button class="button" type="button" data-coding-action="${esc(action)}" ${state.busy ? 'disabled' : ''} ${extra}>${esc(label)}</button>`;

  async function load() {
    try { state.projects = (await api('/api/coding')).projects; state.loaded = true; state.error = ''; } catch (error) { state.error = error.message; }
    render();
  }
  async function open(id) {
    await guard(async () => { const body = await api('/api/coding/' + encodeURIComponent(id)); state.selected = id; state.project = body.project; state.frequencies = body.frequencies; state.tab = 'sources'; state.sourceId = body.project.sources[0]?.id ?? null; state.coder = body.project.coders[0] ?? ''; state.codeId = body.project.codes[0]?.id ?? ''; state.agreement = null; state.candidates = null; });
  }

  function list() {
    let html = '<div class="page-heading"><h1>Coding</h1><p>Code the text of survey answers, Word documents and questionnaires. Build a codebook, code passages, compare coders and export the results.</p></div>';
    html += '<section class="panel"><h2>New coding project</h2><form id="coding-create" class="inline-form"><label>Project name<input name="title" maxlength="200" required></label><button class="button primary" type="submit" ' + (state.busy ? 'disabled' : '') + '>Create project</button></form></section>';
    if (state.error) html += '<p class="document-error" role="alert">' + esc(state.error) + '</p>';
    if (!state.loaded) return html + '<p class="muted">Loading…</p>';
    html += state.projects.length ? '<div class="table-wrap"><table class="document-table"><thead><tr><th>Project</th><th>Sources</th><th>Codes</th><th>Coded passages</th><th>Coders</th><th>Updated</th><th></th></tr></thead><tbody>' + state.projects.map(p => `<tr><td>${esc(p.title)}</td><td>${p.sources}</td><td>${p.codes}</td><td>${p.segments}</td><td>${p.coders}</td><td>${esc(new Date(p.updatedAt).toLocaleDateString('en-GB'))}</td><td>${button('open:' + p.id, 'Open')}</td></tr>`).join('') + '</tbody></table></div>' : '<p class="muted">No coding projects yet.</p>';
    return html;
  }

  const codeOptions = (selected, empty = '') => (empty ? `<option value="">${esc(empty)}</option>` : '') + state.project.codes.map(c => `<option value="${esc(c.id)}" ${c.id === selected ? 'selected' : ''}>${esc((c.parentId ? '— ' : '') + c.name)}</option>`).join('');

  function sourcesTab() {
    const p = state.project;
    let html = '<section class="panel"><h2>Add material to code</h2><div class="footer-actions">' + button('find-responses', 'Survey free-text answers') + button('find-documents', 'Word documents') + button('find-questionnaire', 'Current questionnaire') + '</div>';
    if (state.candidates) {
      html += `<p class="muted">${state.candidates.length} item${state.candidates.length === 1 ? '' : 's'} found.</p>`;
      if (state.candidates.length) html += button('add-candidates', 'Add all ' + state.candidates.length + ' to this project');
    }
    html += '</section><section class="panel"><h2>Sources in this project</h2>';
    html += p.sources.length ? '<div class="table-wrap"><table class="document-table"><thead><tr><th>Source</th><th>Type</th><th>Characters</th><th>Coded passages</th><th></th></tr></thead><tbody>' + p.sources.map(s => `<tr><td>${esc(s.label)}</td><td>${esc(KIND[s.kind] ?? s.kind)}</td><td>${s.text.length}</td><td>${p.codings.filter(x => x.sourceId === s.id).length}</td><td>${button('code-source:' + s.id, 'Code')} ${button('remove-source:' + s.id, 'Remove', 'aria-label="Remove ' + esc(s.label) + '"')}</td></tr>`).join('') + '</tbody></table></div>' : '<p class="muted">Nothing to code yet. Add survey answers, documents or the questionnaire above.</p>';
    return html + '</section>';
  }

  function codeTab() {
    const p = state.project, source = p.sources.find(s => s.id === state.sourceId);
    if (!p.sources.length) return '<p class="muted">Add a source first.</p>';
    if (!p.codes.length || !p.coders.length) return '<p class="muted">Add at least one code (Codebook) and one coder (Results and agreement) first.</p>';
    const own = source ? p.codings.filter(x => x.sourceId === source.id) : [], shown = own.filter(x => x.coder === state.coder);
    let html = '<section class="panel coding-controls"><div class="form-grid">';
    html += `<label>Source<select id="coding-source">${p.sources.map(s => `<option value="${esc(s.id)}" ${s.id === state.sourceId ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>`;
    html += `<label>Coding as<select id="coding-coder">${p.coders.map(c => `<option ${c === state.coder ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>`;
    html += `<label>Code to apply<select id="coding-code">${codeOptions(state.codeId)}</select></label></div>`;
    html += '<p class="muted small">Select text below, then apply the code. You see only the passages coded as ' + esc(state.coder) + '.</p>' + button('apply-code', 'Apply code to selection') + '</section>';
    if (!source) return html;
    html += `<section class="panel"><div id="coding-text" class="coding-text" tabindex="0">${highlightHtml(source.text, shown, p.codes)}</div></section>`;
    html += '<section class="panel"><h2>Coded passages in this source</h2>';
    html += own.length ? '<ul class="coded-list">' + own.map(x => `<li><strong>${esc(p.codes.find(c => c.id === x.codeId)?.name ?? 'Code')}</strong> · ${esc(x.coder)} — “${esc(x.quote.length > 160 ? x.quote.slice(0, 160) + '…' : x.quote)}” ${button('remove-segment:' + x.id, 'Remove')}</li>`).join('') + '</ul>' : '<p class="muted">None yet.</p>';
    return html + '</section>';
  }

  function codebookTab() {
    const p = state.project, counts = new Map(state.frequencies.map(f => [f.codeId, f]));
    let html = '<section class="panel"><h2>Add a code</h2><form id="coding-code-form" class="form-grid"><label>Name<input name="name" maxlength="80" required></label><label>Parent code (optional)<select name="parentId">' + codeOptions('', 'None — top level').replace(/— /g, '') + '</select></label><label>Definition<textarea name="description" rows="2" maxlength="1000"></textarea></label><label>Example<textarea name="example" rows="2" maxlength="500"></textarea></label><button class="button primary" type="submit">Add code</button></form></section>';
    html += '<section class="panel"><h2>Codebook</h2>';
    html += p.codes.length ? '<div class="table-wrap"><table class="document-table"><thead><tr><th>Code</th><th>Definition</th><th>Passages</th><th>Sources</th><th></th></tr></thead><tbody>' + p.codes.map(c => `<tr><td><span class="swatch" style="background:${esc(c.colour)}"></span> ${esc((c.parentId ? '— ' : '') + c.name)}</td><td>${esc(c.description)}${c.example ? '<br><span class="muted small">e.g. ' + esc(c.example) + '</span>' : ''}</td><td>${counts.get(c.id)?.segments ?? 0}</td><td>${counts.get(c.id)?.sources ?? 0}</td><td>${button('rename-code:' + c.id, 'Rename')} ${button('delete-code:' + c.id, 'Delete')}</td></tr>`).join('') + '</tbody></table></div>' : '<p class="muted">No codes yet.</p>';
    if (p.codes.length > 1) html += `<form id="coding-merge" class="inline-form"><label>Merge<select name="fromId">${codeOptions('')}</select></label><label>into<select name="intoId">${codeOptions('')}</select></label><button class="button" type="submit">Merge codes</button></form>`;
    return html + '</section>';
  }

  const pct = value => (value == null ? '—' : (value * 100).toFixed(1) + '%');
  const num = value => (value == null ? '—' : Number(value).toFixed(3));
  function resultsTab() {
    const p = state.project;
    let html = '<section class="panel"><h2>Coders</h2><form id="coding-coder-form" class="inline-form"><label>Add a coder<input name="name" maxlength="60" required></label><button class="button" type="submit">Add coder</button></form><p>' + (p.coders.length ? p.coders.map(esc).join(', ') : '<span class="muted">No coders yet.</span>') + '</p></section>';
    html += '<section class="panel"><h2>Code frequencies</h2>' + (state.frequencies.length ? '<div class="table-wrap"><table class="document-table"><thead><tr><th>Code</th><th>Passages</th><th>Sources</th><th>Coders</th></tr></thead><tbody>' + state.frequencies.map(f => `<tr><td>${esc(f.name)}</td><td>${f.segments}</td><td>${f.sources}</td><td>${esc(f.coders.join(', '))}</td></tr>`).join('') + '</tbody></table></div>' : '<p class="muted">No codes yet.</p>') + '</section>';
    html += '<section class="panel"><h2>Agreement between two coders</h2>';
    if (p.coders.length < 2) return html + '<p class="muted">Add two coders and have both code the same sources to see agreement.</p></section>';
    const [a, b] = state.pair.map((v, i) => v || p.coders[i]);
    html += `<form id="coding-agreement-form" class="inline-form"><label>First coder<select name="a">${p.coders.map(c => `<option ${c === a ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label>Second coder<select name="b">${p.coders.map(c => `<option ${c === b ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label><button class="button primary" type="submit">Compare</button></form>`;
    const r = state.agreement;
    if (r) {
      html += `<p>${r.sources} source${r.sources === 1 ? '' : 's'} coded by both, ${r.characters} characters compared.</p>`;
      html += r.codes.length ? '<div class="table-wrap"><table class="document-table"><thead><tr><th>Code</th><th>Cohen’s kappa</th><th>Reading</th><th>Dice overlap</th><th>Percent agreement</th></tr></thead><tbody>' + r.codes.map(c => `<tr><td>${esc(c.name)}</td><td>${num(c.kappa)}</td><td>${esc(c.label)}</td><td>${num(c.dice)}</td><td>${pct(c.percentAgreement)}</td></tr>`).join('') + `</tbody><tfoot><tr><th>All codes together</th><th>${num(r.overall?.kappa)}</th><th>${esc(r.overall?.label ?? '')}</th><th>${num(r.overall?.dice)}</th><th>${pct(r.overall?.percentAgreement)}</th></tr></tfoot></table></div>` : '<p class="muted">These coders have no sources in common yet.</p>';
      html += '<p class="muted small">Agreement is counted character by character. Long uncoded stretches raise percent agreement, so read kappa and Dice overlap first. Kappa guide: below 0.2 slight, to 0.4 fair, to 0.6 moderate, to 0.8 substantial, above that almost perfect.</p>';
    }
    return html + '</section>';
  }

  function exportTab() {
    const base = '/api/coding/' + encodeURIComponent(state.selected) + '?export=';
    return `<section class="panel"><h2>Export</h2><ul><li><a class="button" href="${base}codebook" download>Codebook (CSV)</a> codes, definitions and counts.</li><li><a class="button" href="${base}segments" download>Coded passages (CSV)</a> every passage with its code, coder and position.</li><li><a class="button" href="${base}matrix" download>Source by code matrix (CSV)</a> one row per source and coder with a 0/1 column per code, for statistics.</li></ul></section>`;
  }

  function project() {
    const p = state.project;
    let html = `<div class="page-heading"><h1>${esc(p.title)}</h1><p>${p.sources.length} sources · ${p.codes.length} codes · ${p.codings.length} coded passages · ${p.coders.length} coder${p.coders.length === 1 ? '' : 's'}</p></div>`;
    html += '<div class="footer-actions">' + button('back', 'All coding projects') + button('delete-project', 'Delete project') + '</div>';
    html += '<nav class="document-tabs" aria-label="Coding sections">' + TABS.map(([id, label]) => `<button type="button" class="${state.tab === id ? 'active' : ''}" data-coding-tab="${id}">${esc(label)}</button>`).join('') + '</nav>';
    if (state.error) html += '<p class="document-error" role="alert">' + esc(state.error) + '</p>';
    return html + { sources: sourcesTab, code: codeTab, codebook: codebookTab, results: resultsTab, export: exportTab }[state.tab]();
  }

  const markup = () => (state.project ? project() : list());

  async function gatherCandidates(kind) {
    if (kind === 'questionnaire') return questionnaireCandidates(getStudy());
    if (kind === 'documents') {
      const index = (await api('/api/documents')).documents.slice(0, 50), items = [];
      for (const d of index) items.push(...documentCandidates((await api('/api/documents/' + encodeURIComponent(d.id))).document));
      return items;
    }
    const list = (await api('/api/interviews')).interviews.filter(i => !i.isTest && i.status !== 'declined').slice(0, 200), records = [];
    for (const item of list) records.push(await api('/api/interviews/' + encodeURIComponent(item.id)));
    return responseCandidates(records);
  }

  function selectionOffsets(container) {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed || !container.contains(selection.anchorNode) || !container.contains(selection.focusNode)) return null;
    const range = selection.getRangeAt(0), before = document.createRange();
    before.selectNodeContents(container); before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    return { start, end: start + range.toString().length };
  }

  function bind(root) {
    root.querySelector('#coding-create')?.addEventListener('submit', event => { event.preventDefault(); const title = new FormData(event.target).get('title'); guard(async () => { const { project: created } = await api('/api/coding', { method: 'POST', body: { title } }); state.projects = (await api('/api/coding')).projects; await open(created.id); }); });
    root.querySelectorAll('[data-coding-tab]').forEach(el => { el.onclick = () => { state.tab = el.dataset.codingTab; state.error = ''; render(); }; });
    root.querySelector('#coding-source')?.addEventListener('change', event => { state.sourceId = event.target.value; render(); });
    root.querySelector('#coding-coder')?.addEventListener('change', event => { state.coder = event.target.value; render(); });
    root.querySelector('#coding-code')?.addEventListener('change', event => { state.codeId = event.target.value; });
    root.querySelector('#coding-code-form')?.addEventListener('submit', event => { event.preventDefault(); const f = Object.fromEntries(new FormData(event.target)); guard(() => act('add-code', { ...f, parentId: f.parentId || null })); });
    root.querySelector('#coding-merge')?.addEventListener('submit', event => { event.preventDefault(); const f = Object.fromEntries(new FormData(event.target)); if (!confirm('Merge the first code into the second? Passages move to the second code and the first is removed.')) return; guard(() => act('merge-codes', f)); });
    root.querySelector('#coding-coder-form')?.addEventListener('submit', event => { event.preventDefault(); const name = new FormData(event.target).get('name'); guard(async () => { await act('add-coder', { name }); state.coder ||= name; }); });
    root.querySelector('#coding-agreement-form')?.addEventListener('submit', event => { event.preventDefault(); const f = Object.fromEntries(new FormData(event.target)); state.pair = [f.a, f.b]; guard(async () => { state.agreement = (await api('/api/coding/' + encodeURIComponent(state.selected) + '?agreement=' + encodeURIComponent(f.a + '|' + f.b))).agreement; }); });
    root.querySelectorAll('[data-coding-action]').forEach(el => { el.onclick = () => run(el.dataset.codingAction, root); });
  }

  function run(value, root) {
    const [action, arg] = [value.split(':')[0], value.split(':').slice(1).join(':')];
    if (action === 'open') return open(arg);
    if (action === 'back') { state.project = null; state.selected = null; return load(); }
    if (action === 'delete-project') { if (!confirm('Delete this coding project and all its coded passages? This cannot be undone.')) return; return guard(async () => { await api('/api/coding/' + encodeURIComponent(state.selected), { method: 'DELETE' }); state.project = null; state.selected = null; state.projects = (await api('/api/coding')).projects; }); }
    if (action === 'find-responses' || action === 'find-documents' || action === 'find-questionnaire') return guard(async () => { state.candidates = await gatherCandidates(action.slice(5)); });
    if (action === 'add-candidates') return guard(async () => { const added = await act('add-sources', { items: state.candidates }); state.candidates = null; state.sourceId ??= added[0]?.id; status(added.length + ' source' + (added.length === 1 ? '' : 's') + ' added.'); });
    if (action === 'code-source') { state.sourceId = arg; state.tab = 'code'; return render(); }
    if (action === 'remove-source') { if (!confirm('Remove this source and the passages coded in it?')) return; return guard(async () => { await act('remove-source', { id: arg }); if (state.sourceId === arg) state.sourceId = state.project.sources[0]?.id ?? null; }); }
    if (action === 'remove-segment') return guard(() => act('remove-segment', { id: arg }));
    if (action === 'delete-code') { if (!confirm('Delete this code and every passage coded with it?')) return; return guard(() => act('delete-code', { id: arg })); }
    if (action === 'rename-code') { const name = prompt('New name for this code'); if (!name) return; return guard(() => act('update-code', { id: arg, name })); }
    if (action === 'apply-code') {
      const container = root.querySelector('#coding-text'), range = container && selectionOffsets(container);
      if (!range) { state.error = 'Select some text in the box first.'; return render(); }
      return guard(() => act('add-segment', { sourceId: state.sourceId, start: range.start, end: range.end, codeId: state.codeId, coder: state.coder }));
    }
  }

  return { markup, bind, load, __test: { state } };
}
