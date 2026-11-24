import {studyWithIdentity} from './researcher-profile.js';
import { reviewDecisionDashboard } from './review-decision-dashboard.js';
import { invitationDashboard } from './invitation-dashboard.js';
import { interfaceText } from './appearance.js';
import { escapeReview as esc } from './questionnaire-review-tools.js';

export function reviewDashboard({ getStudy, saveCloud, getRevision, ready, status, render, preview, getProfile, getBranding }) {
  let studyId, link = null, busy = false, access = 'link', email = '', days = 7, error = '';
  const invitations = invitationDashboard({getStudy,getLink:()=>link,saveCloud,getRevision,render,prepareLink,getProfile,getBranding});
  const decisions = reviewDecisionDashboard({getStudy,getLink:()=>link,getProfile,getBranding});
  const text = key => interfaceText(getStudy())[key];
  const t = key => esc(text(key));
  const button = (action, key, disabled = false) => `<button type="button" class="button" data-test-action="${action}" ${disabled ? 'disabled' : ''}>${t(key)}</button>`;
  function reset() { if (studyId !== getStudy().id) { studyId = getStudy().id; link = null; error = ''; } }
  function markup() {
    reset();
    const url = link ? location.origin + '/review#token=' + link.token : '';
    return `<div class="page-heading"><h1>${t('testTitle')}</h1><p>${t('testDescription')}</p></div><section class="panel test-dashboard"><p>${t('testNotice')}</p><div class="review-controls">${button('preview', 'testView')}${button('html', 'testExport')}${button('json', 'testJSON')}</div><h2>${t('testShareTitle')}</h2><p>${t('testSnapshot')}</p><div class="form-grid"><label>${t('testAccess')}<select id="test-link-access" aria-label="${t('testAccess')}"><option value="link" ${access === 'link' ? 'selected' : ''}>${t('testAccessLink')}</option><option value="email" ${access === 'email' ? 'selected' : ''}>${t('testAccessEmail')}</option></select></label><label>${t('testEmail')}<input id="test-link-email" type="email" value="${esc(email)}" ${access === 'email' ? 'required' : ''}></label><label>${t('testDays')}<input id="test-link-days" type="number" min="1" max="30" step="1" value="${days}"></label></div><p class="muted small">${t('testAccountHelp')}</p><div class="review-controls">${button('create', 'testCreate', busy || !ready())}${button('refresh', 'testRefresh', busy)}</div><p role="status">${busy ? t('testBusy') : esc(error)}</p>${link ? `<h3>${t('testVersion')}: ${esc(link.study.version)}</h3><p>${esc(link.study.title)} · ${t('testExpires')}: ${esc(new Date(link.expiresAt).toLocaleString())}</p><p>${t(link.access === 'email' ? 'testAccessEmail' : 'testAccessLink')} ${link.access === 'email' ? esc(link.email) : ''}</p>${link.revoked ? `<p>${t('testRevoked')}</p>` : link.expiresAt <= Date.now() ? `<p>${t('testExpired')}</p>` : `<label>${t('testLink')}<input id="test-link-url" readonly value="${esc(url)}"></label><div class="review-link-row">${button('copy', 'testCopy')}<a class="button" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${t('testOpen')}</a>${button('revoke', 'testRevoke', busy)}</div>`}<h2>${t('testFeedbackTitle')}</h2>${link.reviews.length ? link.reviews.map(item => `<article class="review-record"><h3>${esc(item.name)} · ${t(item.decision === 'approved' ? 'testApproved' : 'testChanges')}</h3><p>${t('testSubmitted')}: ${esc(new Date(item.submittedAt).toLocaleString())}</p><p>${item.verifiedEmail ? `${t('testVerified')}: ${esc(item.verifiedEmail)}` : t('testAnonymous')}</p><p>${esc(item.comment)}</p>${Object.entries(item.questions).map(([code, comment]) => `<p><strong>${esc(code)}</strong> ${esc(link.study.sections.flatMap(section => section.questions).find(question => question.code === code)?.text)}<br>${esc(comment)}</p>`).join('')}<p class="muted small">${t(item.notification?.status==='sent'?'decisionStatusSent':text('decisionNotificationsEnabled')==='false'?'decisionStatusDisabled':item.notification?.status==='expired'?'decisionEmailExpired':item.notification?.status==='unavailable'?'decisionStatusUnavailable':'decisionStatusPending')}</p>${item.notification?.status!=='sent'&&text('decisionNotificationsEnabled')!=='false'?button('retry-decision:'+item.id,'decisionRetry',busy):''}</article>`).join('') : `<p>${t('testNoFeedback')}</p>`}` : `<p>${t('testNoLink')}</p>`}</section>${invitations.markup()}${decisions.markup()}`;
  }
  async function request(body) {
    const response = await fetch('/api/test-questionnaires' + (body.action === 'load' ? '?studyId=' + encodeURIComponent(body.studyId) : ''), body.action === 'load' ? { cache: 'no-store', signal: AbortSignal.timeout(12000) } : { method: 'POST', signal: AbortSignal.timeout(12000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(text(result.error) ?? result.error ?? text('testConnectionError')), {code:text(result.error) ? result.error : 'testConnectionError'});
    return result;
  }
  async function load() {
    void invitations.load();
    reset(); const id = studyId;
    try { const result = await request({ action: 'load', studyId: id }); if (getStudy().id !== id) return; link = result.link; error = ''; }
    catch (problem) { error = problem.message; }
    render();
  }
  async function prepareLink() {
    reset();
    const id = getStudy().id;
    if (!ready() || busy) throw Object.assign(new Error(text('testSaveFirst')), {code:'testSaveFirst'});
    // Reuse the current invitation rather than replacing a reviewer's snapshot.
    const existing = await request({action:'load',studyId:id});
    if (getStudy().id !== id) throw Object.assign(new Error(text('testSaveFirst')), {code:'testSaveFirst'});
    link = existing.link;
    if (link && !link.revoked && link.expiresAt > Date.now()) return link;
    if (!Number.isInteger(days) || days < 1 || days > 30) throw Object.assign(new Error(text('testInvalidRequest')), {code:'testInvalidRequest'});
    if (access === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Object.assign(new Error(text('testEmailRequired')), {code:'testEmailRequired'});
    const result = await request({action:'create',studyId:id,revision:getRevision(),access,email,days,onlyIfMissing:true});
    if (getStudy().id !== id) throw Object.assign(new Error(text('testSaveFirst')), {code:'testSaveFirst'});
    link = result.link;
    return link;
  }
  function capture(root) {
    access = root.querySelector('#test-link-access')?.value ?? access;
    email = root.querySelector('#test-link-email')?.value ?? email;
    days = Number(root.querySelector('#test-link-days')?.value ?? days);
  }
  function bind(root) {
    invitations.bind(root);
    decisions.bind(root);
    root.querySelectorAll('#test-link-email, #test-link-days').forEach(input=>input.addEventListener('input',()=>capture(root)));
    root.querySelector('#test-link-access')?.addEventListener('change', () => { capture(root); render(); });
    root.querySelectorAll('[data-test-action]').forEach(element => { element.onclick = async () => {
      capture(root); const action = element.dataset.testAction;
      if (action === 'preview') return preview();
      if (action === 'html' || action === 'json') { const { downloadQuestionnaire } = await import('./questionnaire-review-tools.js'); return downloadQuestionnaire(studyWithIdentity(getStudy(),getProfile?.()), action); }
      if (action === 'refresh') return load();
      if (action.startsWith('retry-decision:')) {
        if(busy)return;busy=true;error='';render();
        try {
          await saveCloud();
          const response=await fetch('/api/review-decision-emails',{method:'POST',signal:AbortSignal.timeout(20000),headers:{'Content-Type':'application/json'},body:JSON.stringify({studyId:getStudy().id,token:link.token,reviewId:action.slice('retry-decision:'.length)})});
          const result=await response.json();
          if(!response.ok)throw new Error(text(result.code)??text('decisionEmailFailed'));
          status(text(result.status==='disabled'?'decisionStatusDisabled':'decisionRetried'));
          await load();
        } catch(problem){error=problem.message;}
        finally{busy=false;render();}
        return;
      }
      if (action === 'copy') {
        try { await navigator.clipboard.writeText(root.querySelector('#test-link-url').value); status(text('testCopied')); }
        catch { root.querySelector('#test-link-url')?.select(); status(text('testCopyFailed')); }
        return;
      }
      if (busy) return;
      busy = true; error = ''; const id = getStudy().id;
      render();
      try {
        if (action === 'create') {
          if (!Number.isInteger(days) || days < 1 || days > 30) throw new Error(text('testInvalidRequest'));
          if (access === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(text('testEmailRequired'));
          await saveCloud();
          const result = await request({ action: 'create', studyId: id, revision: getRevision(), access, email, days });
          if (getStudy().id === id) link = result.link;
        } else if (action === 'revoke') {
          await request({ action: 'revoke', studyId: id, token: link.token }); link = { ...link, revoked: true };
        }
      } catch (problem) { error = problem.message; }
      finally { busy = false; render(); }
    }; });
  }
  return { markup, bind, load };
}
