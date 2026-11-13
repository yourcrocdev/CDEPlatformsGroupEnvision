import {emailLayout,emailParagraph,emailButton} from './email-layout.js';
import {publicIdentity,identityLabel} from './researcher-profile.js';
import { interfaceText } from './appearance.js';
import { escapeReview as escape } from './questionnaire-review-tools.js';

export const decisionTemplateKeys = ['decisionSubjectApproved','decisionSubjectChanges','decisionHeadingApproved','decisionHeadingChanges','decisionPreheader','decisionGreeting','decisionBody','decisionButton','decisionCommentLabel','decisionFooter','decisionCopyright','decisionDisclaimer'];
export function reviewDecisionEmail(study, { origin, review }) {
  if (!review || !['approved','changes_requested'].includes(review.decision)) throw new Error('decisionInvalid');
  const base = new URL(origin);
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost','127.0.0.1'].includes(base.hostname))) throw new Error('decisionInvalid');
  const copy = interfaceText(study), approved = review.decision === 'approved';
  const researcher=publicIdentity(study.researcher);
  const values = {year:new Date().toLocaleDateString('en-GB',{timeZone:'Europe/London',year:'numeric'}),researcher:researcher.displayName,role:researcher.role,identity:identityLabel(researcher),study:study.title,version:study.version,reviewer:review.name,decision:approved?copy.testApproved:copy.testChanges,
    comment:review.comment || copy.decisionNoComment,submitted:new Date(review.submittedAt).toLocaleString('en-GB',{timeZone:'Europe/London'})};
  const plain = key => String(copy[key]??'').replace(/\{(study|version|reviewer|decision|comment|submitted|researcher|role|identity|year)\}/g,(_,key)=>values[key]??'');
  const text = key => escape(plain(key)).replaceAll('\n','<br>');
  const colour = (key,fallback) => /^#[a-f0-9]{6}$/i.test(copy[key]??'') ? copy[key] : fallback;
  const accent=colour('inviteAccent','#008638'),dark=colour('inviteDark','#123c2c'),canvas=colour('inviteCanvas','#eef4ef'),card=colour('inviteCard','#ffffff'),ink=colour('inviteInk','#273c31');
  const subject=plain(approved?'decisionSubjectApproved':'decisionSubjectChanges').replace(/[\r\n]/g,' ').slice(0,200);
  const link = new URL('/',base.origin);link.hash='review-feedback';
  const notes=Object.entries(review.questions??{}).map(([code,note])=>`<p style="font-size:14px;line-height:1.7;border-top:1px solid #e4e9e6;padding-top:14px;margin:16px 0"><strong>${escape(code)}</strong><br>${escape(note).replaceAll('\n','<br>')}</p>`).join('');
  const body=`<p style="font-size:11px;letter-spacing:1px;color:${accent};margin:0 0 12px">${escape(values.decision)}</p>
<h1 style="font-size:28px;line-height:1.25;color:${dark};margin:0 0 26px;font-weight:600">${text(approved?'decisionHeadingApproved':'decisionHeadingChanges')}</h1>
<p style="${emailParagraph}">${text('decisionGreeting')}</p><p style="${emailParagraph}">${text('decisionBody')}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dfe6e1;border-left:3px solid ${accent};margin:24px 0"><tr><td style="padding:18px 20px"><p style="margin:0 0 12px;font-size:19px;line-height:1.4;font-weight:bold;color:${dark}">${escape(study.title)}</p><p style="font-size:12px;line-height:1.8;margin:0">${escape(copy.testVersion)}: ${escape(study.version)}<br>${escape(copy.testReviewer)}: ${escape(review.name)}<br>${escape(copy.testSubmitted)}: ${escape(values.submitted)}</p></td></tr></table>
<h2 style="font-size:16px;color:${dark};margin:26px 0 12px">${text('decisionCommentLabel')}</h2><p style="${emailParagraph}">${escape(values.comment).replaceAll('\n','<br>')}</p>${notes}
<p style="margin:26px 0 0">${emailButton(link.href,plain('decisionButton'),accent)}</p>`;
  const html=emailLayout({origin:base.origin,title:subject,preheader:plain('decisionPreheader'),brand:copy.inviteBrand,product:copy.inviteProduct,identity:identityLabel(researcher),body,footer:plain('decisionFooter'),copyright:plain('decisionCopyright'),disclaimer:plain('decisionDisclaimer'),palette:{accent,canvas,card,ink}});
  return {subject,html,text:[plain('decisionGreeting'),plain('decisionBody'),`${study.title} · ${study.version}`,`${copy.testReviewer}: ${review.name}`,`${copy.testDecision}: ${values.decision}`,plain('decisionCommentLabel'),values.comment,...Object.entries(review.questions??{}).map(([code,note])=>`${code}: ${note}`),`${plain('decisionButton')}: ${link.href}`,plain('decisionFooter'),plain('decisionDisclaimer'),plain('decisionCopyright'),identityLabel(researcher)].join('\n\n')};
}
