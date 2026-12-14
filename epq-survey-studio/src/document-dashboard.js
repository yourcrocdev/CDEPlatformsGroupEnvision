import { brand as siteBrand } from './brand.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DEFAULT = siteBrand.watermark;
const TABS = [['document','Document'],['versions','Versions'],['reviewers','Reviewers'],['comments','Comments and suggestions'],['proposals','Proposed revisions'],['watermark','Watermark'],['activity','Activity']];
const KIND = { comment: 'Comment', replace: 'Replace', insert: 'Insert after', delete: 'Delete' };
const MODE = { suggest: 'Suggest changes', edit: 'Direct editing' };
const STATUS = { pending: 'Pending', sent: 'Sent', opened: 'Opened', in_progress: 'In progress', submitted: 'Submitted', expired: 'Expired', revoked: 'Revoked', send_failed: 'Send failed', open: 'Open', accepted: 'Accepted', rejected: 'Rejected', resolved: 'Resolved', applied: 'Applied', 'needs-reanchor': 'Needs re-anchoring', stale: 'Out of date' };
const when = value => value ? new Date(value).toLocaleString('en-GB') : '';
const day = value => value ? new Date(value).toLocaleDateString('en-GB') : '';
const badge = status => '<span class="status-badge status-' + esc(String(status).replace(/[^a-z-]/g, '')) + '">' + esc(STATUS[status] ?? status) + '</span>';
const diffHtml = diff => '<span class="diff">' + diff.map(d => d.type === 'ins' ? '<ins>' + esc(d.text) + '</ins>' : d.type === 'del' ? '<del>' + esc(d.text) + '</del>' : esc(d.text)).join('') + '</span>';

export function documentDashboard({ render, status }) {
  const state = { documents: [], selected: null, detail: null, tab: 'document', view: 'formatted', formatted: null, compare: null, preview: null, busy: false, error: '', filter: '', watermark: { enabled: true, template: DEFAULT } };
  const button = (action, label, { disabled = false, primary = false } = {}) => '<button class="button' + (primary ? ' primary' : '') + '" type="button" data-document-action="' + esc(action) + '" ' + (disabled || state.busy ? 'disabled' : '') + '>' + esc(label) + '</button>';
  const api = async (path, options = {}) => {
    const response = await fetch(path, { cache: 'no-store', ...options, ...(options.body && typeof options.body !== 'string' && !(options.body instanceof FormData) ? { body: JSON.stringify(options.body), headers: { 'Content-Type': 'application/json' } } : {}) });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'The request could not be completed.');
    return body;
  };
  const patch = (body) => api('/api/documents/' + encodeURIComponent(state.selected), { method: 'PATCH', body });

  function library() {
    const q = state.filter.trim().toLowerCase(), rows = state.documents.filter(d => !q || (d.title + ' ' + d.filename + ' ' + (d.reviewStatus ?? '')).toLowerCase().includes(q));
    let html = '<section class="panel document-upload"><div class="section-heading"><h2>Document library</h2><span class="muted small">' + state.documents.length + ' document' + (state.documents.length === 1 ? '' : 's') + '</span></div>';
    html += '<form id="document-upload-form" class="inline-form"><label>Upload a Word document (.docx)<input type="file" name="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required></label><button class="button primary" type="submit" ' + (state.busy ? 'disabled' : '') + '>Upload document</button></form><p class="muted small">Maximum 12 MB. Your uploaded file is never changed; edits create new versions.</p>';
    if (state.error) html += '<p class="document-error" role="alert">' + esc(state.error) + '</p>';
    if (state.documents.length) {
      html += '<label class="document-search">Search documents<input id="document-filter" type="search" value="' + esc(state.filter) + '" placeholder="Title or status"></label>';
      html += '<div class="table-wrap"><table class="document-table"><thead><tr><th>Document</th><th>Version</th><th>Last modified</th><th>Review status</th><th>Paragraphs</th><th></th></tr></thead><tbody>' + rows.map(d => '<tr class="' + (state.selected === d.id ? 'active' : '') + '"><td><strong>' + esc(d.title) + '</strong><br><span class="muted small">' + esc(d.filename) + '</span></td><td>' + (d.versionCount ?? 1) + '</td><td>' + esc(when(d.updatedAt)) + '</td><td>' + esc(d.reviewStatus ?? 'Not shared') + '</td><td>' + Number(d.paragraphCount || 0) + '</td><td><button class="button" type="button" data-document-open="' + esc(d.id) + '">Open</button></td></tr>').join('') + (rows.length ? '' : '<tr><td colspan="6" class="muted">No documents match your search.</td></tr>') + '</tbody></table></div>';
    } else html += '<p class="empty-state">No documents have been uploaded yet.</p>';
    return html + '</section>';
  }
  function annotation(c) {
    const edit = ['replace', 'insert', 'delete'].includes(c.kind);
    let html = '<article class="document-review-record"><p>' + badge(c.status) + ' <strong>' + esc(KIND[c.kind] ?? c.kind) + '</strong> · ' + esc(c.author) + ' · <span class="muted small">' + esc(when(c.createdAt)) + '</span></p><blockquote>' + esc(c.quote) + '</blockquote>';
    if (c.replacement) html += '<p class="muted small">' + (c.kind === 'insert' ? 'Insert after the passage:' : 'Replace with:') + '</p><p class="suggested-text">' + esc(c.replacement) + '</p>';
    if (c.body) html += '<p>' + esc(c.body) + '</p>';
    if (c.status === 'needs-reanchor') html += '<p class="document-error">The passage this refers to has changed, so it could not be attached to the new text with certainty. Reject it, or ask for a fresh suggestion.</p>';
    if ((c.replies ?? []).length) html += '<ul class="thread">' + c.replies.map(r => '<li><strong>' + esc(r.author) + '</strong> <span class="muted small">' + esc(when(r.createdAt)) + '</span><br>' + esc(r.body) + '</li>').join('') + '</ul>';
    html += '<div class="record-actions">';
    if (edit && c.status === 'open') html += button('decide:accept:' + c.id, 'Accept') + button('decide:reject:' + c.id, 'Reject');
    if (edit && c.status === 'accepted') html += button('decide:reject:' + c.id, 'Reject') + button('decide:reopen:' + c.id, 'Reopen');
    if (!edit && c.status === 'open') html += button('decide:resolve:' + c.id, 'Resolve');
    if (['resolved', 'rejected'].includes(c.status)) html += button('decide:reopen:' + c.id, 'Reopen');
    if (c.status === 'needs-reanchor') html += button('decide:reject:' + c.id, 'Dismiss');
    html += '</div>';
    if (!['applied'].includes(c.status)) html += '<div class="reply-row"><input id="reply-' + esc(c.id) + '" maxlength="3000" placeholder="Reply"> ' + button('reply:' + c.id, 'Reply') + '</div>';
    return html + '</article>';
  }
  function tabContent(d) {
    if (state.tab === 'document') {
      let html = '<div class="section-heading"><h3>Current version</h3><div class="segmented"><button class="button' + (state.view === 'formatted' ? ' primary' : '') + '" type="button" data-document-action="view:formatted">Formatted</button><button class="button' + (state.view === 'text' ? ' primary' : '') + '" type="button" data-document-action="view:text">Text</button></div></div>';
      if (state.view === 'formatted') html += state.formatted ? '<iframe class="document-formatted" sandbox="" title="Formatted document" srcdoc="' + esc('<!doctype html><meta charset="utf-8"><style>body{font:15px/1.6 Georgia,serif;margin:20px;color:#1f2a24}table{border-collapse:collapse}td,th{border:1px solid #ccd5ce;padding:4px 8px}img{max-width:100%}</style>' + state.formatted.html) + '"></iframe>' + (state.formatted.imagesOmitted ? '<p class="muted small">Some images were left out of this view.</p>' : '') : '<p class="muted">' + (state.busy ? 'Loading the formatted view…' : 'The formatted view is not available. Use the text view.') + '</p>';
      else html += '<div class="document-preview">' + (d.paragraphs || []).map(p => '<p>' + esc(p.text) + '</p>').join('') + '<footer class="document-watermark-footer">' + esc(d.watermarkPreview?.text || '') + '</footer></div>';
      return html;
    }
    if (state.tab === 'versions') {
      const versions = [...d.versions].reverse();
      let html = '<div class="table-wrap"><table class="document-table"><thead><tr><th>Version</th><th>Created</th><th>Author</th><th>Summary</th><th>Size</th><th></th></tr></thead><tbody>' + versions.map((v, i) => { const number = d.versions.length - i; return '<tr><td>' + number + (v.id === d.currentVersion ? ' ' + badge('open').replace('Open', 'Current') : '') + '</td><td>' + esc(when(v.createdAt)) + '</td><td>' + esc(v.author) + '</td><td>' + esc(v.summary ?? '') + '</td><td>' + Math.round((v.size || 0) / 1024) + ' KB</td><td class="record-actions"><a class="button" href="/api/documents/' + encodeURIComponent(d.id) + '/versions/' + encodeURIComponent(v.id) + '">Download</a><a class="button" href="/api/documents/' + encodeURIComponent(d.id) + '/versions/' + encodeURIComponent(v.id) + '?shared=1">Shared copy</a>' + (v.parentId ? button('compare-version:' + v.parentId + ':' + v.id, 'Compare with previous') : '') + '</td></tr>'; }).join('') + '</tbody></table></div><p class="muted small">Version 1 is your original upload and is never changed. A shared copy has the sharing watermark added to its footer.</p>';
      return html + compareBlock();
    }
    if (state.tab === 'reviewers') {
      let html = '<details class="document-invite" ' + (state.preview ? 'open' : '') + '><summary>Invite a reviewer</summary><form id="document-invitation-form"><div class="form-grid"><label>Reviewer email<input name="email" type="email" required maxlength="254" placeholder="reviewer@example.com"></label><label>Reviewer name (optional)<input name="reviewerName" maxlength="120"></label></div><div class="form-grid"><label>Permission<select name="mode"><option value="suggest">Suggest changes and comment</option><option value="edit">Direct editing (proposed revision)</option></select></label><label>Link expiry<select name="days"><option value="7">7 days</option><option value="14" selected>14 days</option><option value="30">30 days</option></select></label></div><h3>Invitation email</h3><label>Subject<input name="subject" maxlength="180" value="Document review requested: {DOCUMENT}"></label><label>Heading<input name="heading" maxlength="180" value="You have been invited to review a document"></label><label>Message<textarea name="message" rows="3">Please review the document using the secure link below.</textarea></label><label>Button text<input name="button" maxlength="80" value="Open document review"></label><label>Footer<textarea name="footer" rows="2">This link is private and intended only for the invited reviewer.</textarea></label><p class="muted small">Placeholders: {DOCUMENT}, {REVIEWER}, {ROLE}, {EXPIRES}. Brand, colours and copyright come from Email branding in My profile.</p><div class="record-actions"><button class="button" type="button" data-document-action="preview-invitation" ' + (state.busy ? 'disabled' : '') + '>Preview email</button><button class="button primary" type="submit" ' + (state.busy ? 'disabled' : '') + '>Send invitation</button></div></form>' + (state.preview ? '<h3>Preview: ' + esc(state.preview.subject) + '</h3><iframe class="branding-preview" sandbox="" title="Invitation email preview" srcdoc="' + esc(state.preview.html) + '"></iframe>' : '') + '</details>';
      if (d.invitations.length) html += '<div class="table-wrap"><table class="document-table"><thead><tr><th>Reviewer</th><th>Permission</th><th>Status</th><th>Expires</th><th>Activity</th><th></th></tr></thead><tbody>' + d.invitations.map(i => { const mine = d.comments.filter(c => c.invitationId === i.id).length, subs = d.proposals.filter(p => p.invitationId === i.id).length; return '<tr><td>' + esc(i.email) + (i.reviewerName ? '<br><span class="muted small">' + esc(i.reviewerName) + '</span>' : '') + '</td><td>' + esc(MODE[i.mode] ?? i.mode) + '</td><td>' + badge(i.status) + '</td><td>' + esc(day(i.expiresAt)) + '</td><td class="small">' + mine + ' comment' + (mine === 1 ? '' : 's') + ', ' + subs + ' revision' + (subs === 1 ? '' : 's') + (i.openedAt ? '<br><span class="muted">Opened ' + esc(when(i.openedAt)) + '</span>' : '') + '</td><td class="record-actions">' + (['revoked', 'submitted'].includes(i.status) ? '' : button('resend-invitation:' + i.id, 'Resend') + button('revoke-invitation:' + i.id, 'Revoke')) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      else html += '<p class="empty-state">No reviewers have been invited yet.</p>';
      return html;
    }
    if (state.tab === 'comments') {
      const accepted = d.comments.filter(c => c.status === 'accepted' && c.kind !== 'comment').length;
      let html = '<div class="section-heading"><h3>Comments and suggested changes</h3>' + button('publish-suggestions', 'Publish ' + accepted + ' accepted suggestion' + (accepted === 1 ? '' : 's') + ' as a new version', { disabled: !accepted, primary: true }) + '</div>';
      html += d.comments.length ? d.comments.map(annotation).join('') : '<p class="empty-state">No comments or suggestions yet.</p>';
      return html;
    }
    if (state.tab === 'proposals') {
      let html = d.proposals.length ? d.proposals.map(p => '<article class="document-review-record"><p>' + badge(p.status) + ' <strong>' + esc(p.reviewer) + '</strong> · ' + esc(when(p.createdAt)) + '</p><p>' + p.changedParagraphs + ' edited paragraph' + (p.changedParagraphs === 1 ? '' : 's') + (p.stale && p.status === 'pending' ? ' · <span class="document-error">based on an older version</span>' : '') + '</p><div class="record-actions">' + button('compare-proposal:' + p.id, 'Compare with current version') + (p.status === 'pending' ? (p.stale ? '' : button('accept-proposal:' + p.id, 'Accept as new version', { primary: true })) + button('reject-proposal:' + p.id, 'Reject') : '') + '</div></article>').join('') : '<p class="empty-state">No proposed revisions have been submitted.</p>';
      return html + compareBlock();
    }
    if (state.tab === 'watermark') {
      return '<div class="document-watermark-settings"><div class="section-heading"><h3>Sharing watermark</h3><label class="inline-check"><input type="checkbox" id="document-watermark-enabled" ' + (state.watermark.enabled ? 'checked' : '') + '> Enable watermark</label></div><label>Footer template<input id="document-watermark-template" maxlength="180" value="' + esc(state.watermark.template) + '" ' + (state.watermark.enabled ? '' : 'disabled') + '></label><p class="muted small">Placeholders: <code>{DATETIME}</code>, <code>{DATE}</code>, <code>{TIME}</code>, <code>{ROLE}</code>, <code>{DOCUMENT}</code>, <code>{REVIEWER}</code>. The role comes from the signed-in researcher or the reviewer\'s invitation. It is shown on the review page and added to the footer of downloaded shared copies, which never change your original file.</p><div class="watermark-preview"><label>Preview role<select id="document-watermark-role"><option value="RESEARCHER">Researcher</option><option value="REVIEWER">Reviewer</option><option value="EDITOR">Editor</option></select></label><span class="eyebrow">PREVIEW</span><strong id="document-watermark-preview">' + esc(d.watermarkPreview?.text || '') + '</strong></div>' + button('save-watermark', 'Save watermark') + '</div>';
    }
    return d.activity.length ? '<div class="table-wrap"><table class="document-table"><thead><tr><th>When</th><th>Who</th><th>Action</th></tr></thead><tbody>' + d.activity.map(a => '<tr><td>' + esc(when(a.at)) + '</td><td>' + esc(a.actor) + '</td><td>' + esc(a.action.replace('.', ' ')) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="empty-state">No activity yet.</p>';
  }
  function compareBlock() {
    if (!state.compare) return '';
    const c = state.compare, rows = c.changes.map(x => '<tr><td>' + esc(x.id) + '</td><td>' + esc(x.change) + '</td><td>' + diffHtml(x.diff) + '</td></tr>').join('');
    return '<section class="document-compare"><div class="section-heading"><h3>' + esc(c.title) + '</h3>' + button('close-compare', 'Close') + '</div>' + (c.stale ? '<p class="document-error">This proposal was based on an older version of the document.</p>' : '') + (rows ? '<div class="table-wrap"><table class="document-table"><thead><tr><th>Paragraph</th><th>Change</th><th>Text</th></tr></thead><tbody>' + rows + '</tbody></table></div><p class="muted small"><ins>Added</ins> and <del>removed</del> text.</p>' : '<p class="empty-state">There are no differences.</p>') + '</section>';
  }
  function markup() {
    let html = '<div class="page-heading"><h1>Documents</h1><p>Store Word documents privately, share them with reviewers, compare their proposed changes and publish accepted changes as new versions.</p></div>' + library();
    const d = state.detail;
    if (d) {
      const pending = d.comments.filter(c => ['open', 'accepted', 'needs-reanchor'].includes(c.status)).length, waiting = d.proposals.filter(p => p.status === 'pending').length;
      html += '<section class="panel document-settings"><div class="section-heading"><div><div class="eyebrow">DOCUMENT</div><h2>' + esc(d.title) + '</h2><span class="muted small">Version ' + d.versions.length + ' · updated ' + esc(when(d.updatedAt)) + '</span></div>' + button('refresh', 'Refresh') + '</div>';
      html += '<nav class="document-tabs" aria-label="Document sections">' + TABS.map(([id, label]) => '<button type="button" class="' + (state.tab === id ? 'active' : '') + '" data-document-tab="' + id + '" ' + (state.tab === id ? 'aria-current="page"' : '') + '>' + esc(label) + (id === 'comments' && pending ? ' (' + pending + ')' : '') + (id === 'proposals' && waiting ? ' (' + waiting + ')' : '') + '</button>').join('') + '</nav>';
      html += '<div class="document-tab-body">' + tabContent(d) + '</div></section>';
    }
    return html;
  }
  async function load() { try { const b = await api('/api/documents'); state.documents = b.documents || []; state.error = ''; } catch (e) { state.error = e.message; } render(); }
  async function refreshDetail() { const b = await api('/api/documents/' + encodeURIComponent(state.selected)); state.detail = b.document; state.watermark = b.document.watermark || { enabled: true, template: DEFAULT }; }
  async function loadFormatted() {
    state.formatted = null;
    try { state.formatted = await api('/api/documents/' + encodeURIComponent(state.selected) + '?part=formatted'); } catch { state.formatted = null; }
  }
  async function open(id) {
    state.selected = id; state.busy = true; state.tab = 'document'; state.compare = null; state.preview = null; render();
    try { await refreshDetail(); state.error = ''; await loadFormatted(); } catch (e) { state.error = e.message; state.detail = null; }
    state.busy = false; render();
  }
  async function upload(form) {
    const data = new FormData(form); state.busy = true; state.error = ''; render();
    try { const b = await api('/api/documents', { method: 'POST', body: data }); state.documents.unshift(b.document); await open(b.document.id); status('Document uploaded to your private library.'); }
    catch (e) { state.error = e.message; state.busy = false; render(); }
  }
  async function run(label, work) {
    state.busy = true; state.error = ''; render();
    try { await work(); await refreshDetail(); const list = await api('/api/documents'); state.documents = list.documents || state.documents; status(label); }
    catch (e) { state.error = e.message; try { await refreshDetail(); } catch { /* keep the last view */ } }
    state.busy = false; render();
  }
  function invitationBody(form) {
    const data = new FormData(form);
    return { email: data.get('email'), reviewerName: data.get('reviewerName'), mode: data.get('mode'), days: Number(data.get('days')), emailTemplate: { subject: data.get('subject'), heading: data.get('heading'), message: data.get('message'), button: data.get('button'), footer: data.get('footer') } };
  }
  async function act(name, args, root) {
    const id = args[0];
    if (name === 'refresh') return run('Document refreshed.', async () => { await loadFormatted(); });
    if (name === 'view') { state.view = id; render(); return; }
    if (name === 'close-compare') { state.compare = null; render(); return; }
    if (name === 'compare-version') {
      state.busy = true; render();
      try { const c = await api('/api/documents/' + encodeURIComponent(state.selected) + '?compare=versions&from=' + encodeURIComponent(args[0]) + '&to=' + encodeURIComponent(args[1])); state.compare = { ...c, title: 'Changes from the previous version' }; state.error = ''; } catch (e) { state.error = e.message; }
      state.busy = false; render(); return;
    }
    if (name === 'compare-proposal') {
      state.busy = true; render();
      try { const c = await api('/api/documents/' + encodeURIComponent(state.selected) + '?compare=proposal&proposalId=' + encodeURIComponent(id)); state.compare = { ...c, title: 'Proposed changes compared with the version they were based on' }; state.error = ''; } catch (e) { state.error = e.message; }
      state.busy = false; render(); return;
    }
    if (name === 'preview-invitation') {
      const form = root.querySelector('#document-invitation-form'); if (!form.reportValidity()) return;
      state.busy = true; render();
      try { const r = await api('/api/documents/' + encodeURIComponent(state.selected) + '/invitations', { method: 'POST', body: { ...invitationBody(form), preview: true } }); state.preview = r.preview; state.error = ''; } catch (e) { state.error = e.message; }
      state.busy = false; render(); return;
    }
    if (name === 'save-watermark') {
      const enabled = root.querySelector('#document-watermark-enabled')?.checked ?? true, template = root.querySelector('#document-watermark-template')?.value ?? DEFAULT;
      return run('Document watermark settings saved.', () => patch({ action: 'watermark', watermark: { enabled, template } }));
    }
    if (name === 'revoke-invitation') { if (!confirm('Revoke this link? The reviewer will no longer be able to open it.')) return; return run('Invitation revoked.', () => patch({ action: 'revoke-invitation', invitationId: id })); }
    if (name === 'resend-invitation') { if (!confirm('Email a new link to this reviewer? The previous link will stop working.')) return; return run('Invitation sent again.', () => patch({ action: 'resend-invitation', invitationId: id })); }
    if (name === 'decide') return run('Review record updated.', () => patch({ action: 'annotation-decision', decision: args[0], annotationId: args[1] }));
    if (name === 'reply') { const input = root.querySelector('[id="reply-' + id + '"]'), body = input?.value.trim(); if (!body) return; return run('Reply added.', () => patch({ action: 'reply', annotationId: id, body })); }
    if (name === 'publish-suggestions') { if (!confirm('Create a new document version from the accepted suggestions? Your original file stays available.')) return; return run('A new document version was created.', async () => { await patch({ action: 'publish-suggestions' }); state.compare = null; await loadFormatted(); }); }
    if (name === 'accept-proposal') { if (!confirm('Accept this proposed revision as a new document version? Your original file stays available.')) return; return run('A new document version was created.', async () => { await patch({ action: 'proposal-accept', proposalId: id }); state.compare = null; await loadFormatted(); }); }
    if (name === 'reject-proposal') return run('Proposal rejected.', () => patch({ action: 'proposal-reject', proposalId: id }));
  }
  function bind(root) {
    root.querySelector('#document-upload-form')?.addEventListener('submit', e => { e.preventDefault(); upload(e.currentTarget); });
    root.querySelector('#document-filter')?.addEventListener('input', e => { state.filter = e.currentTarget.value; render(); const input = document.querySelector('#document-filter'); if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); } });
    root.querySelector('#document-invitation-form')?.addEventListener('submit', e => { e.preventDefault(); const form = e.currentTarget; run('Reviewer invitation sent.', async () => { await api('/api/documents/' + encodeURIComponent(state.selected) + '/invitations', { method: 'POST', body: invitationBody(form) }); state.preview = null; }); });
    root.querySelectorAll('[data-document-open]').forEach(el => el.addEventListener('click', () => open(el.dataset.documentOpen)));
    root.querySelectorAll('[data-document-tab]').forEach(el => el.addEventListener('click', () => { state.tab = el.dataset.documentTab; render(); }));
    root.querySelectorAll('[data-document-action]').forEach(el => el.addEventListener('click', () => { const [name, ...args] = el.dataset.documentAction.split(':'); act(name, args, root); }));
    const updatePreview = () => { const template = root.querySelector('#document-watermark-template')?.value || DEFAULT, role = root.querySelector('#document-watermark-role')?.value || 'RESEARCHER'; const text = template.replaceAll('{DATETIME}', '2026-11-24 17:30:00 UTC').replaceAll('{DATE}', '2026-11-24').replaceAll('{TIME}', '17:30:00 UTC').replaceAll('{ROLE}', role).replaceAll('{DOCUMENT}', state.detail?.title || 'Document').replaceAll('{REVIEWER}', 'Reviewer'); const el = root.querySelector('#document-watermark-preview'); if (el) el.textContent = text; };
    root.querySelector('#document-watermark-template')?.addEventListener('input', updatePreview);
    root.querySelector('#document-watermark-role')?.addEventListener('change', updatePreview);
    root.querySelector('#document-watermark-enabled')?.addEventListener('change', e => { const input = root.querySelector('#document-watermark-template'); if (input) input.disabled = !e.currentTarget.checked; const p = root.querySelector('#document-watermark-preview'); if (p) p.textContent = e.currentTarget.checked ? (input?.value || DEFAULT) : 'Watermark disabled'; });
  }
  return { markup, bind, load, __test: { state } };
}
