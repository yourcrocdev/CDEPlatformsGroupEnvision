import test from 'node:test';
import assert from 'node:assert/strict';
import { documentDashboard } from '../epq-survey-studio/src/document-dashboard.js';
const evil = '<img src=x onerror=alert(1)>';
const detail = () => ({
  id: 'd1', title: 'Protocol ' + evil, filename: 'p.docx', updatedAt: '2026-11-24T10:00:00Z', currentVersion: 'v2',
  versions: [{ id: 'v1', parentId: null, createdAt: '2026-11-24T09:00:00Z', author: 'owner', summary: 'Original upload', size: 2048 }, { id: 'v2', parentId: 'v1', createdAt: '2026-11-24T10:00:00Z', author: 'owner', summary: 'Applied 1 accepted suggestion', size: 4096, hasFormatted: true }],
  paragraphs: [{ id: '1', text: 'Hello ' + evil }], watermark: { enabled: true, template: 'X' }, watermarkPreview: { text: 'CDESYNC-SHARED-(x)-RESEARCHER' },
  comments: ['open', 'accepted', 'rejected', 'resolved', 'applied', 'needs-reanchor'].flatMap(status => ['comment', 'replace', 'insert', 'delete'].map(kind => ({ id: kind + status, status, kind, quote: 'q' + evil, replacement: kind === 'replace' || kind === 'insert' ? 'new' : undefined, body: 'b' + evil, author: 'a@b.c', invitationId: 'i1', createdAt: '2026-11-24T10:00:00Z', replies: [{ id: 'r', author: 'x', body: evil, createdAt: '2026-11-24T10:00:00Z' }] }))),
  proposals: [{ id: 'p1', status: 'pending', reviewer: 'r@x.y', createdAt: '2026-11-24T10:00:00Z', changedParagraphs: 2, stale: false, invitationId: 'i1' }, { id: 'p2', status: 'pending', reviewer: 'r@x.y', createdAt: '2026-11-24T10:00:00Z', changedParagraphs: 1, stale: true, invitationId: 'i1' }],
  invitations: [{ id: 'i1', email: 'r@x.y', reviewerName: evil, mode: 'edit', status: 'in_progress', expiresAt: Date.now() + 1e6, openedAt: '2026-11-24T10:00:00Z' }, { id: 'i2', email: 's@x.y', mode: 'suggest', status: 'revoked', expiresAt: 1 }],
  activity: [{ id: 'a', at: '2026-11-24T10:00:00Z', actor: evil, action: 'proposal.accepted' }]
});
test('every dashboard section renders without errors and escapes document and reviewer content', () => {
  const tool = documentDashboard({ render() {}, status() {} }), { state } = tool.__test;
  state.documents = [{ id: 'd1', title: 'Protocol ' + evil, filename: 'p.docx', updatedAt: '2026-11-24T10:00:00Z', versionCount: 2, reviewStatus: 'In review', paragraphCount: 3 }];
  state.detail = detail(); state.selected = 'd1'; state.formatted = { html: '<p>Formatted ' + evil + '</p>' };
  state.compare = { title: 'Changes', stale: true, changes: [{ id: '1', change: 'edited', diff: [{ type: 'eq', text: 'a ' }, { type: 'del', text: evil }, { type: 'ins', text: 'new' }] }] };
  state.preview = { subject: 'Subject ' + evil, html: '<p>x</p>' };
  for (const tab of ['document', 'versions', 'reviewers', 'comments', 'proposals', 'watermark', 'activity']) for (const view of ['formatted', 'text']) {
    state.tab = tab; state.view = view;
    const html = tool.markup();
    assert.doesNotMatch(html, /undefined|\[object/, tab); assert.doesNotMatch(html, /<img src=x onerror/, tab);
  }
  state.tab = 'comments'; const comments = tool.markup();
  assert.match(comments, /Publish \d+ accepted suggestions? as a new version/); assert.match(comments, /Needs re-anchoring/); assert.match(comments, /could not be attached to the new text/);
  state.tab = 'proposals'; const proposals = tool.markup(); assert.match(proposals, /Accept as new version/); assert.match(proposals, /based on an older version/);
  assert.equal((proposals.match(/accept-proposal:/g) ?? []).length, 1, 'a stale proposal cannot be accepted');
  state.tab = 'reviewers'; const reviewers = tool.markup(); assert.match(reviewers, /resend-invitation:i1/); assert.doesNotMatch(reviewers, /resend-invitation:i2/);
  state.tab = 'versions'; assert.match(tool.markup(), /versions\/v2\?shared=1/);
});
