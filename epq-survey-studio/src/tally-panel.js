const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Connections that let Tally push each new submission into the interviews archive.
export function tallyPanel({ render, getStudy }) {
  const state = { connections: [], loaded: false, error: '', busy: false, fresh: null, notice: '' };
  const api = async (path, options = {}) => {
    const response = await fetch(path, { cache: 'no-store', ...options, ...(options.body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) } : {}) });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'The request could not be completed.');
    return body;
  };
  async function load() { try { state.connections = (await api('/api/tally')).connections; state.error = ''; } catch (error) { state.error = error.message; } state.loaded = true; render(); }
  const guard = async work => { state.busy = true; state.error = ''; state.notice = ''; render(); try { await work(); } catch (error) { state.error = error.message; } state.busy = false; render(); };

  function markup() {
    const study = getStudy();
    let html = `<section class="panel"><h2>Import from Tally</h2><p class="muted">Each new Tally submission is saved to this archive automatically. By default the questionnaire is built from your Tally form the first time a submission arrives, so every question and answer option is kept; new questions or options you add in Tally are added later. Or match to the current questionnaire (${esc(study.title)}, version ${esc(study.version)}) by question code or exact wording. Add the webhook in Tally under Integrations. To bring in an earlier submission, resend it from the webhook's event log in Tally; a resent submission replaces its earlier import.</p>`;
    html += `<form id="tally-create" class="inline-form"><fieldset class="choice-group"><legend>Questions</legend><label><input type="radio" name="mode" value="build" checked> Build the questionnaire from my Tally form (recommended)</label><label><input type="radio" name="mode" value="current"> Match to the current questionnaire</label></fieldset><label>Connection name<input name="name" maxlength="100" required placeholder="Intake form"></label><button class="button primary" type="submit" ${state.busy ? 'disabled' : ''}>Create connection</button></form>`;
    if (state.error) html += `<p class="document-error" role="alert">${esc(state.error)}</p>`;
    if (state.notice) html += `<p class="notice" role="status">${esc(state.notice)}</p>`;
    if (state.fresh) html += `<div class="notice" role="status"><strong>Copy these now. The secret is shown only once.</strong><label>Webhook URL<input readonly value="${esc(state.fresh.webhookUrl)}" onclick="this.select()"></label><label>Signing secret<input readonly value="${esc(state.fresh.signingSecret)}" onclick="this.select()"></label><p class="muted small">In Tally: open the form, Integrations, Webhooks, paste the URL, switch on signing and paste the secret.</p></div>`;
    if (!state.loaded) return html + '<p class="muted">Loading…</p></section>';
    html += state.connections.length ? '<div class="table-wrap"><table class="document-table"><thead><tr><th>Connection</th><th>Questionnaire</th><th>Tally form</th><th>Received</th><th>Last</th><th></th></tr></thead><tbody>' + state.connections.map(c => `<tr><td>${esc(c.name)}</td><td>${c.studyTitle ? `${esc(c.studyTitle)} v${esc(c.studyVersion)} · ${c.questions} questions${c.autoBuild ? ' (built from Tally)' : ''}` : 'Built from the first submission'}</td><td>${esc(c.formName ?? c.formId ?? 'Waiting for first submission')}</td><td>${c.received}${c.lastWarnings ? ` <span class="muted small">(${c.lastWarnings} warning${c.lastWarnings === 1 ? '' : 's'} on the last)</span>` : ''}</td><td>${c.lastReceivedAt ? esc(new Date(c.lastReceivedAt).toLocaleString('en-GB')) : '—'}${c.lastError ? `<br><span class="document-error">${esc(c.lastError)}</span>` : ''}</td><td><button class="button" type="button" data-tally-sync="${esc(c.id)}" data-form="${esc(c.formId ?? '')}">Sync from Tally</button> <button class="button" type="button" data-tally-reset="${esc(c.id)}">Rebuild from Tally</button> <button class="button" type="button" data-tally-delete="${esc(c.id)}">Delete</button></td></tr>`).join('') + '</tbody></table></div>' : '<p class="muted">No Tally connections yet.</p>';
    return html + '</section>';
  }

  function bind(root) {
    root.querySelector('#tally-create')?.addEventListener('submit', event => { event.preventDefault(); const name = new FormData(event.target).get('name'); guard(async () => { const result = await api('/api/tally', { method: 'POST', body: { name, study: getStudy(), build: new FormData(event.target).get('mode') === 'build' } }); state.fresh = result; state.connections = (await api('/api/tally')).connections; }); });
    root.querySelectorAll('[data-tally-sync]').forEach(el => { el.onclick = () => {
      const formId = (el.dataset.form || prompt('Tally form ID (the code in the form link, for example o9e2G1)') || '').trim();
      if (!formId) return;
      guard(async () => {
        const total = { new: 0, updated: 0, unchanged: 0, skipped: 0 };
        let page = 1;
        while (page) {
          state.notice = 'Syncing from Tally… page ' + page;
          render();
          const result = await api('/api/tally', { method: 'POST', body: { action: 'sync', id: el.dataset.tallySync, formId, page } });
          for (const key of Object.keys(total)) total[key] += result[key];
          page = result.nextPage;
        }
        state.notice = `Sync finished: ${total.new} new, ${total.updated} updated, ${total.unchanged} unchanged${total.skipped ? `, ${total.skipped} skipped` : ''}. Open the archive and press Refresh to see them.`;
        state.connections = (await api('/api/tally')).connections;
      }).catch(() => {});
    }; });
    root.querySelectorAll('[data-tally-reset]').forEach(el => { el.onclick = () => { if (!confirm('Forget the questionnaire built from Tally? The next submission builds it again. Interviews already imported keep their own copy.')) return; guard(async () => { await api('/api/tally?id=' + encodeURIComponent(el.dataset.tallyReset), { method: 'PATCH', body: { action: 'reset' } }); state.connections = (await api('/api/tally')).connections; }); }; });
    root.querySelectorAll('[data-tally-delete]').forEach(el => { el.onclick = () => { if (!confirm('Delete this connection? Tally will stop being able to send submissions. Interviews already imported stay in the archive.')) return; guard(async () => { await api('/api/tally?id=' + encodeURIComponent(el.dataset.tallyDelete), { method: 'DELETE' }); state.fresh = null; state.connections = (await api('/api/tally')).connections; }); }; });
  }
  return { markup, bind, load, __test: { state } };
}
