import {studyWithIdentity} from './researcher-profile.js';
import {studyWithBranding} from './email-branding.js';
import { interfaceText, uiFieldGroups } from './appearance.js';
import { escapeReview as esc } from './questionnaire-review-tools.js';
import { reviewDecisionEmail, decisionTemplateKeys } from './review-decision-email.js';

export function reviewDecisionDashboard({getStudy,getLink,getProfile,getBranding}) {
  let outcome='approved';
  const text=key=>interfaceText(getStudy())[key],t=key=>esc(text(key));
  function markup() {
    return `<section class="panel invitation-dashboard decision-email-dashboard"><h2>${t('decisionTitle')}</h2><p>${t('decisionDescription')}</p><p class="muted small">${t('decisionRecipientNote')}</p><label>${t('decisionEnabledLabel')}<select data-field="ui.decisionNotificationsEnabled" aria-label="${t('decisionEnabledLabel')}"><option value="true" ${text('decisionNotificationsEnabled')!=='false'?'selected':''}>${t('decisionOn')}</option><option value="false" ${text('decisionNotificationsEnabled')==='false'?'selected':''}>${t('decisionOff')}</option></select></label><details class="invitation-editor"><summary>${t('decisionTemplate')}</summary><p class="muted small">${t('decisionHelp')}</p><div class="appearance-fields">${decisionTemplateKeys.map(key=>`<label>${esc(uiFieldGroups['Review decision emails'][key][0])}${['decisionBody','decisionFooter','decisionCopyright','decisionDisclaimer'].includes(key)?`<textarea rows="3" data-field="ui.${key}" maxlength="10000">${esc(text(key))}</textarea>`:`<input data-field="ui.${key}" value="${esc(text(key))}" maxlength="500">`}</label>`).join('')}</div></details><label>${t('decisionOutcome')}<select id="decision-preview-outcome" aria-label="${t('decisionOutcome')}"><option value="approved" ${outcome==='approved'?'selected':''}>${t('testApproved')}</option><option value="changes_requested" ${outcome==='changes_requested'?'selected':''}>${t('testChanges')}</option></select></label><h3>${t('decisionPreview')}</h3><iframe class="invitation-preview decision-preview" sandbox="" title="${t('decisionPreview')}"></iframe></section>`;
  }
  function bind(root) {
    const preview=()=>{
      const frame=root.querySelector('.decision-preview');if(!frame)return;
      const latest=getLink()?.reviews?.find(review=>review.decision===outcome);
      const review=latest??{name:text('decisionSampleReviewer'),decision:outcome,comment:text('decisionSampleComment'),questions:{},submittedAt:new Date().toISOString()};
      const study=getLink()?{...getLink().study,ui:getStudy().ui}:getStudy();
      try{frame.srcdoc=reviewDecisionEmail(studyWithBranding(studyWithIdentity(study,getProfile?.()),getBranding?.()),{origin:location.origin,review}).html;}catch{frame.srcdoc='';}
    };
    root.querySelector('#decision-preview-outcome')?.addEventListener('change',event=>{outcome=event.target.value;preview();});
    root.querySelectorAll('[data-field^="ui.decision"],[data-field^="ui.invite"]').forEach(input=>input.addEventListener('input',()=>setTimeout(preview,0)));
    preview();
  }
  return {markup,bind};
}
