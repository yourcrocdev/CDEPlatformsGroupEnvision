import {studyWithIdentity} from './researcher-profile.js';
import {studyWithBranding} from './email-branding.js';
import { interfaceText, uiFieldGroups } from './appearance.js';
import { escapeReview as esc } from './questionnaire-review-tools.js';
import { invitationEmail, invitationContentKeys } from './invitation-email.js';

export function invitationDashboard({ getStudy, getLink, saveCloud, getRevision, render, prepareLink, getProfile, getBranding }) {
  let recipient = '', name = '', sender = null, busy = false, message = '', pending = null, studyId, senderError = '';
  const text = key => interfaceText(getStudy())[key];
  const t = key => esc(text(key));
  function reset() {
    if (studyId !== getStudy().id) { studyId = getStudy().id; recipient = ''; name = ''; message = ''; pending = null; }
  }
  function markup() {
    reset(); const link = getLink(), valid = link && !link.revoked && link.expiresAt > Date.now();
    return `<section class="panel invitation-dashboard"><div class="section-heading"><h2>${t('inviteTitle')}</h2><button type="button" class="button" data-invite-action="refresh">${t('inviteRefresh')}</button></div><p>${t('inviteDescription')}</p><p class="muted small">${sender?.ready ? esc(sender.from) : senderError ? esc(text(senderError)) : t('inviteSetup')}</p><div class="form-grid"><label>${t('inviteRecipient')}<input id="invite-to" type="email" value="${esc(link?.access === 'email' ? link.email : recipient)}" ${link?.access === 'email' ? 'readonly' : ''}></label><label>${t('inviteRecipientName')}<input id="invite-name" value="${esc(name)}" maxlength="120"></label></div><details class="invitation-editor"><summary>${t('inviteTemplate')}</summary><p class="muted small">${t('inviteHelp')}</p><div class="appearance-fields">${invitationContentKeys.map(key => `<label>${esc(uiFieldGroups['Invitation email'][key][0])}${/Body$|inviteBody|invitePrivacy|inviteAccess|inviteFooter|Copyright|Disclaimer/.test(key) ? `<textarea rows="3" data-field="ui.${key}" maxlength="10000">${esc(text(key))}</textarea>` : `<input data-field="ui.${key}" value="${esc(text(key))}" maxlength="${/Accent|Dark|Canvas|Card|Ink/.test(key) ? 7 : 500}">`}</label>`).join('')}</div></details><h3>${t('invitePreview')}</h3><iframe class="invitation-preview" title="${t('invitePreview')}" sandbox=""></iframe>${!valid ? `<p class="muted small">${t('inviteNeedLink')}</p>` : ''}<div class="review-controls"><button type="button" class="button primary" data-invite-action="send" ${busy ? 'disabled' : ''}>${busy ? t('inviteSending') : t('inviteSend')}</button></div><p role="status" id="invite-status">${esc(message)}</p></section>`;
  }
  async function load({redraw = true} = {}) {
    try {
      const response = await fetch('/api/review-invitations', { cache: 'no-store', signal: AbortSignal.timeout(12000) }), body = await response.json();
      if (!response.ok) throw Object.assign(new Error(body.code), {code:body.code});
      sender = body;
      senderError = '';
    } catch (error) {
      sender = null;
      senderError = error.code && text(error.code) ? error.code : 'inviteSenderCheckFailed';
    }
    if (redraw) render();
    return sender;
  }
  function capture(root) {
    recipient = root.querySelector('#invite-to')?.value ?? recipient;
    name = root.querySelector('#invite-name')?.value ?? name;
  }
  function bind(root) {
    const preview = () => {
      const frame = root.querySelector('.invitation-preview'); if (!frame) return;
      const link = getLink();
      try { frame.srcdoc = invitationEmail(studyWithBranding(studyWithIdentity(link ? { ...link.study, ui: getStudy().ui } : getStudy(),getProfile?.()),getBranding?.()), {
        origin: location.origin, token: link?.token ?? '0'.repeat(64), expiresAt: link?.expiresAt ?? Date.now() + 7 * 86400000,
        access: link?.access ?? 'link', reviewer: name
      }).html; } catch { frame.srcdoc = ''; }
    };
    preview();
    root.querySelector('#invite-to')?.addEventListener('input',()=>capture(root));
    root.querySelector('#invite-name')?.addEventListener('input', () => { capture(root); preview(); });
    root.querySelectorAll('[data-field^="ui.invite"]').forEach(input => input.addEventListener('input', () => setTimeout(preview,0)));
    root.querySelectorAll('[data-invite-action]').forEach(button => { button.onclick = async () => {
      capture(root); if (button.dataset.inviteAction === 'refresh') return load();
      if (busy) return;
      if (!recipient && root.querySelector('#test-link-access')?.value === 'email') recipient = root.querySelector('#test-link-email')?.value ?? '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) { message = text('inviteInvalid'); render(); return; }
      busy = true; message = ''; render();
      try {
        // A failed background status request must not leave Send permanently
        // disabled. Recheck on click and explain failures without losing edits.
        if (!(await load({redraw:false}))?.ready) {
          const code = senderError || 'inviteSetup';
          throw Object.assign(new Error(text(code)), {code});
        }
        // Reuse an uncertain send's ID/body. The provider deduplicates retries.
        if (!pending) {
          await saveCloud();
          const link = await prepareLink();
          pending = { id: crypto.randomUUID(), studyId: getStudy().id, revision: getRevision(), token: link.token, to: recipient, name };
        }
        const response = await fetch('/api/review-invitations', { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pending) });
        const body = await response.json();
        if (!response.ok) throw Object.assign(new Error(body.code), { code: body.code });
        message = text('inviteSent'); pending = null;
      } catch (error) {
        message = text(error.code) ?? text('inviteFailed');
        if (['inviteInvalid','inviteMismatch','testSaveFirst','testExpired'].includes(error.code)) pending = null;
      }
      finally { busy = false; render(); }
    }; });
  }
  return { markup, bind, load };
}
