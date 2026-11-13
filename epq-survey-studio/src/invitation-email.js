import {emailLayout,emailParagraph,emailButton} from './email-layout.js';
import {publicIdentity,identityLabel} from './researcher-profile.js';
import { interfaceText } from './appearance.js';
import { escapeReview as escape } from './questionnaire-review-tools.js';

export const invitationContentKeys = ['inviteSubject', 'invitePreheader', 'inviteBrand', 'inviteProduct', 'inviteEyebrow', 'inviteHeading', 'inviteGreeting', 'inviteBody', 'inviteButton', 'inviteStudyLabel', 'inviteVersionLabel', 'inviteExpiryLabel', 'inviteStepsTitle', 'inviteStep1Title', 'inviteStep1Body', 'inviteStep2Title', 'inviteStep2Body', 'inviteStep3Title', 'inviteStep3Body', 'inviteAccessLink', 'inviteAccessEmail', 'invitePrivacy', 'inviteFooter', 'inviteCopyright', 'inviteDisclaimer', 'inviteFallback', 'inviteReviewerFallback', 'inviteAccent', 'inviteDark', 'inviteCanvas', 'inviteCard', 'inviteInk'];
export function invitationEmail(study, { origin, token, expiresAt, access = 'link', reviewer = '' }) {
  const copy = interfaceText(study), url = new URL('/review', origin);
  if (!/^https?:$/.test(url.protocol) || (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname))) throw new Error('inviteInvalid');
  if (!/^[a-f0-9]{64}$/.test(token) || !Number.isFinite(expiresAt)) throw new Error('inviteInvalid');
  url.hash = 'token=' + token;
  const researcher=publicIdentity(study.researcher);
  const values = { year:new Date().toLocaleDateString('en-GB',{timeZone:'Europe/London',year:'numeric'}), researcher:researcher.displayName, role:researcher.role, identity:identityLabel(researcher), study: study.title, version: study.version, reviewer: reviewer.trim() || copy.inviteReviewerFallback,
    expires: new Date(expiresAt).toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'long', timeStyle: 'short' }) + ' UTC',
    access: access === 'email' ? copy.testAccessEmail : copy.testAccessLink };
  const plain = key => String(copy[key]).replace(/\{(study|version|reviewer|expires|access|researcher|role|identity|year)\}/g, (_, name) => values[name]);
  const content = key => escape(plain(key)).replaceAll('\n', '<br>');
  const colour = key => /^#[a-f0-9]{6}$/i.test(copy[key]) ? copy[key] : ({ inviteAccent: '#008638', inviteDark: '#123c2c', inviteCanvas: '#eef4ef', inviteCard: '#ffffff', inviteInk: '#273c31' }[key]);
  const accent = colour('inviteAccent'), dark = colour('inviteDark'), canvas = colour('inviteCanvas'), card = colour('inviteCard'), ink = colour('inviteInk');
  const link = escape(url.href), accessKey = access === 'email' ? 'inviteAccessEmail' : 'inviteAccessLink';
  const subject=plain('inviteSubject').replace(/[\r\n]/g, ' ').slice(0,200);
  const body=`<p style="font-size:11px;letter-spacing:1px;color:${accent};margin:0 0 12px">${content('inviteEyebrow')}</p>
<h1 style="font-size:28px;line-height:1.25;color:${dark};margin:0 0 26px;font-weight:600">${content('inviteHeading')}</h1>
<p style="${emailParagraph}">${content('inviteGreeting')}</p><p style="${emailParagraph}">${content('inviteBody')}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dfe6e1;border-left:3px solid ${accent};margin:24px 0"><tr><td style="padding:18px 20px">
<p style="font-size:11px;color:#59645e;margin:0 0 8px">${content('inviteStudyLabel')}</p><p style="font-size:19px;line-height:1.4;color:${dark};font-weight:bold;margin:0 0 12px">${escape(study.title)}</p>
<p style="font-size:12px;line-height:1.8;margin:0">${content('inviteVersionLabel')}: ${escape(study.version)}<br>${content('inviteExpiryLabel')}: ${escape(values.expires)}</p></td></tr></table>
<p style="margin:0 0 18px">${emailButton(url.href,plain('inviteButton'),accent)}</p><p style="font-size:12px;line-height:1.7;margin:0 0 28px;color:#59645e">${content(accessKey)}</p>
<h2 style="font-size:16px;color:${dark};margin:0 0 14px">${content('inviteStepsTitle')}</h2>
${[1,2,3].map(number=>`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="28" valign="top" style="font-size:13px;color:${accent};padding:0 0 14px">${number}.</td><td style="padding:0 0 14px"><p style="font-size:13px;line-height:1.65;margin:0"><strong>${content('inviteStep'+number+'Title')}</strong><br>${content('inviteStep'+number+'Body')}</p></td></tr></table>`).join('')}
<p style="font-size:12px;line-height:1.7;margin:12px 0 18px">${content('invitePrivacy')}</p>
<p style="font-size:11px;line-height:1.7;color:#59645e;margin:0;overflow-wrap:anywhere">${content('inviteFallback')}<br><a href="${link}" style="color:${accent};word-break:break-all">${link}</a></p>`;
  const html=emailLayout({origin:url.origin,title:subject,preheader:plain('invitePreheader'),brand:plain('inviteBrand'),product:plain('inviteProduct'),identity:identityLabel(researcher),body,footer:plain('inviteFooter'),copyright:plain('inviteCopyright'),disclaimer:plain('inviteDisclaimer'),palette:{accent,canvas,card,ink}});
  const text = [plain('inviteGreeting'), plain('inviteBody'), `${plain('inviteStudyLabel')}: ${study.title}`, `${plain('inviteVersionLabel')}: ${study.version}`, `${plain('inviteExpiryLabel')}: ${values.expires}`, plain('inviteButton') + ': ' + url.href, plain(accessKey), plain('invitePrivacy'), plain('inviteFooter'),plain('inviteDisclaimer'),plain('inviteCopyright'),identityLabel(researcher)].join('\n\n');
  return {subject,html,text};
}
