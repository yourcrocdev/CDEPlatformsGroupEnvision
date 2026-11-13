import test from 'node:test';
import assert from 'node:assert/strict';
import { invitationEmail } from '../epq-survey-studio/src/invitation-email.js';
import { initialStudy } from '../epq-survey-studio/src/questionnaire.js';
import { manageReview } from '../lib/questionnaire-reviews.js';
import { senderAddress, invitationStatus, sendReviewInvitation } from '../lib/review-invitations.js';

const env = { RESEND_API_KEY: 'fixture-key-never-used-on-network', RESEND_EMAIL_DOMAIN: 'envision-prod.cdeplatformsgroup.com' };
const id = 'c1a9a628-4f96-4e82-a776-123456789abc';
async function fixture(access = 'link') {
  let sequence = 0;
  const data = new Map();
  const read = async path => data.has(path) ? structuredClone(data.get(path)) : null;
  const write = async (path, document, revision) => {
    if ((data.get(path)?.revision ?? null) !== (revision ?? null)) throw new Error('ETag mismatch');
    const next = String(++sequence); data.set(path, { document: structuredClone(document), revision: next }); return next;
  };
  const study = structuredClone(initialStudy);
  data.set('owners/owner/workspace.json', { document: { study, library: [] }, revision: 'workspace' });
  const { link } = await manageReview(read, write, 'owner', { action: 'create', studyId: study.id, revision: 'workspace', access, email: 'reviewer@example.com', days: 7 }, { authAvailable: true });
  const calls = [], client = { domains: { list: async () => ({ data: { data: [{ name: env.RESEND_EMAIL_DOMAIN, status: 'verified' }] } }) }, emails: { send: async (payload, options) => { calls.push({ payload, options }); return { data: { id: 'provider-fixture-id' } }; } } };
  const body = { id, studyId: study.id, revision: 'workspace', token: link.token, to: 'reviewer@example.com', name: 'Reviewer' };
  const send = (overrides = {}) => sendReviewInvitation(read, write, client, 'owner', { ...body, ...overrides }, 'https://envision-prod.cdeplatformsgroup.com', env);
  return { data, read, write, study, link, body, calls, client, send };
}

test('email template is branded, responsive and safely personalised', () => {
  const study = structuredClone(initialStudy);
  study.title = '<img src=x onerror=alert(1)>';
  study.ui = { inviteSubject: 'Review {study}', inviteHeading: 'Custom invitation', inviteButton: 'Open your review', inviteAccent: '#123456', inviteBody: 'Hello {reviewer}\nStudy: {study}', inviteFooter: 'My footer' };
  const email = invitationEmail(study, { origin: 'https://envision-prod.cdeplatformsgroup.com', token: 'a'.repeat(64), expiresAt: 1900000000000, access: 'email', reviewer: '<script>name</script>' });
  assert.ok(email.html.includes('src="https://envision-prod.cdeplatformsgroup.com/assets/cde-brand.png"'));
  assert.ok(email.html.includes('img-src https://envision-prod.cdeplatformsgroup.com'));
  assert.ok(email.html.includes('Custom invitation')); assert.ok(email.html.includes('Open your review'));
  assert.ok(email.html.includes('#123456')); assert.ok(email.html.includes('width="640"'));
  assert.ok(email.html.includes('&lt;img')); assert.ok(!email.html.includes('<script>'));
  assert.ok(email.html.includes('https://envision-prod.cdeplatformsgroup.com/review#token='));
  assert.ok(email.text.includes('My footer')); assert.ok(email.html.includes('Sign in with the verified email'));
  assert.throws(() => invitationEmail(study, { origin: 'javascript:alert(1)', token: 'a'.repeat(64), expiresAt: 1900000000000 }));
});
test('CSS colours reject injected markup, and subject headers cannot contain newlines', () => {
  const email = invitationEmail({ ...initialStudy, ui: { inviteAccent: 'red;position:fixed', inviteSubject: 'Subject\r\nBcc: bad@example.com' } }, { origin: 'https://example.com', token: 'a'.repeat(64), expiresAt: 1900000000000 });
  assert.ok(!email.html.includes('position:fixed')); assert.ok(!email.subject.includes('\n')); assert.ok(!email.subject.includes('\r'));
});
test('sender is emails@ the provisioned domain; status must be verified', async () => {
  assert.equal(senderAddress(env), 'emails@envision-prod.cdeplatformsgroup.com');
  assert.throws(() => senderAddress({}));
  assert.throws(() => senderAddress({ ...env, RESEND_EMAIL_DOMAIN: 'evil\r\nFrom: x' }));
  const pending = await invitationStatus({ domains: { list: async () => ({ data: { data: [{ name: env.RESEND_EMAIL_DOMAIN, status: 'not_started' }] } }) } }, env);
  assert.equal(pending.ready, false);
  const verified = await invitationStatus({ domains: { list: async () => ({ data: { data: [{ name: env.RESEND_EMAIL_DOMAIN, status: 'verified' }] } }) } }, env);
  assert.equal(verified.ready, true);
});
test('invitation sends once, keeps the review token and uses provider idempotency', async () => {
  const f = await fixture();
  const first = await f.send(); assert.equal(first.sent, true);
  assert.deepEqual(await f.send(), first); assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].payload.from, senderAddress(env));
  assert.deepEqual(f.calls[0].payload.to, ['reviewer@example.com']);
  assert.ok(f.calls[0].payload.html.includes(f.link.token));
  assert.equal(f.calls[0].options.idempotencyKey, 'envision-invitation-' + id);
  assert.ok([...f.data.keys()].every(path => !path.includes('/interviews/')));
});
test('restricted-link invitations cannot be sent to a different recipient', async () => {
  const f = await fixture('email');
  await assert.rejects(f.send({ to: 'different@example.com' }), error => error.code === 'inviteMismatch');
  assert.equal(f.calls.length, 0);
});
test('revoked or replaced links never go to the provider', async () => {
  const f = await fixture();
  await manageReview(f.read, f.write, 'owner', { action: 'revoke', studyId: f.study.id, token: f.link.token });
  await assert.rejects(f.send(), error => error.code === 'testExpired');
  assert.equal(f.calls.length, 0);
});
test('uncertain sends retry with the same provider key, reject changed content and expire safely', async () => {
  const f = await fixture(); let attempts = 0;
  f.client.emails.send = async (payload, options) => { attempts++; f.calls.push({ payload, options }); return attempts === 1 ? { error: { name: 'application_error' } } : { data: { id: 'provider-id' } }; };
  await assert.rejects(f.send(), error => error.code === 'inviteFailed');
  await assert.rejects(f.send({ to: 'changed@example.com' }), error => error.code === 'inviteChanged');
  f.data.get('owners/owner/workspace.json').document.study.ui = {inviteHeading:'Edited while retry pending'};
  f.data.get('owners/owner/workspace.json').revision = 'changed';
  await f.send(); assert.equal(f.calls.length, 2); assert.equal(f.calls[0].options.idempotencyKey, f.calls[1].options.idempotencyKey);
  assert.deepEqual(f.calls[0].payload, f.calls[1].payload);
  const other = await fixture(); other.client.emails.send = async () => ({ error: {} });
  await assert.rejects(other.send());
  other.data.get('owners/owner/invitation-sends/' + id + '.json').document.createdAt = 0;
  await assert.rejects(other.send(), error => error.code === 'inviteExpiredRetry');
});
test('email template edits use saved dashboard content while retaining the shared snapshot version', async () => {
  const f = await fixture();
  const workspace = f.data.get('owners/owner/workspace.json');
  workspace.document.study.ui = { inviteHeading: 'New dashboard email headline' };
  workspace.document.study.version = 'next-version';
  await f.send();
  assert.ok(f.calls[0].payload.html.includes('New dashboard email headline'));
  assert.ok(!f.calls[0].payload.html.includes('next-version'));
});

test('unverified sender domain never reaches the email send API', async () => {
  const f = await fixture();
  f.client.domains.list = async () => ({data:{data:[{name:env.RESEND_EMAIL_DOMAIN,status:'not_started'}]}});
  await assert.rejects(f.send(), error => error.code === 'inviteSetup');
  assert.equal(f.calls.length,0);
});

test('sender-check failure does not permanently disable Send or change written text', async t => {
  const { invitationDashboard } = await import('../epq-survey-studio/src/invitation-dashboard.js');
  const study = structuredClone(initialStudy);
  study.ui = { inviteBody: 'My own message, exactly as written.', inviteHeading: 'My custom heading', inviteSend: 'My send label' };
  const original = structuredClone(study);
  let writes = 0;
  const dashboard = invitationDashboard({getStudy:()=>study,getLink:()=>null,saveCloud:async()=>{writes++;},getRevision:()=>null,render:()=>{},prepareLink:async()=>null});
  t.mock.method(globalThis,'fetch',async()=>Response.json({code:'inviteUnavailable'},{status:503}));
  await dashboard.load();
  const markup = dashboard.markup();
  assert.doesNotMatch(markup,/data-invite-action="send"\s+disabled/);
  assert.ok(markup.includes('My send label'));
  assert.ok(markup.includes('My own message, exactly as written.'));
  assert.ok(markup.includes('My custom heading'));
  assert.ok(markup.includes('Email delivery is not configured'));
  assert.equal(writes,0);
  assert.deepEqual(study,original);
});

test('invitation legal footer is editable, escaped and uses a white logo header',()=>{
  const study={...structuredClone(initialStudy),ui:{inviteHeading:'My existing title',inviteBody:'Keep my own invitation.',inviteCopyright:'© {year} My research team',inviteDisclaimer:'Private review <not public>',inviteCanvas:'#112233',inviteCard:'#334455'}};
  const email=invitationEmail(study,{origin:'https://example.com',token:'a'.repeat(64),expiresAt:1900000000000});
  assert.ok(email.html.includes('data-email-logo-container bgcolor="#ffffff"'));
  assert.ok(email.html.includes('background-color:#ffffff;padding:28px'));
  assert.ok(email.html.includes('My existing title'));assert.ok(email.html.includes('Keep my own invitation.'));
  assert.ok(email.html.includes('Private review &lt;not public&gt;'));
  assert.match(email.text,/© \d{4} My research team/);assert.ok(!email.text.includes('{year}'));
});
