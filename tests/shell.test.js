import test from 'node:test';
import assert from 'node:assert/strict';
import { headerMarkup, sections, sectionOf, inStudy, sidebarMarkup, studyTabsMarkup, interviewTabsMarkup, STUDY_TABS } from '../epq-survey-studio/src/shell.js';
import { homeDashboard } from '../epq-survey-studio/src/home-dashboard.js';
const t = key => ({ menuInterviews: 'Interviews', profileTitle: 'My profile' }[key] ?? '');
test('every tab belongs to a sidebar section and study tabs sit under Questionnaires', () => {
  for (const tab of ['home', 'library', 'interviews', 'coding', 'documents', 'profile', ...STUDY_TABS]) assert.ok(sections(t).flatMap(s => s.items ?? [s]).some(i => i.id === sectionOf(tab)), tab);
  assert.equal(sectionOf('wording'), 'questionnaires'); assert.equal(sectionOf('library'), 'questionnaires'); assert.equal(sectionOf('coding'), 'coding'); assert.equal(sectionOf('nonsense'), 'home');
  assert.ok(inStudy('checks') && !inStudy('library') && !inStudy('interviews'));
});
test('sidebar and sub-menus mark the current page and escape names', () => {
  const html = sidebarMarkup({ tab: 'wording', t }), head = headerMarkup({ person: '<b>Ann</b>', productName: 'Envision & Co', signOut: '<button>Sign out</button>' });
  assert.match(html, /data-tab="library" class="nav-link active" aria-current="page"/); assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
  assert.doesNotMatch(head, /<b>Ann/); assert.match(head, /Envision &amp; Co/); assert.match(head, /envision-logo\.png/); assert.match(head, /Sign out/);
  for (const tab of ['home', 'library', 'interviews', 'coding', 'documents', 'profile']) assert.match(html, new RegExp(`data-tab="${tab}"`));
  const tabs = studyTabsMarkup({ tab: 'checks', t }); assert.equal((tabs.match(/data-tab=/g) ?? []).length, STUDY_TABS.length); assert.match(tabs, /data-tab="checks" class="active"/);
  assert.match(interviewTabsMarkup('tally'), /data-interview-tab="tally" class="active"/);
});
test('the home screen offers tasks and lists only what needs attention', () => {
  const go = () => {}, tool = homeDashboard({ getStudy: () => ({ title: 'T <i>', version: '1.0.0' }), getDraftCount: () => 2, getPendingCount: () => 0, go }), { state } = tool.__test;
  let html = tool.markup();
  assert.match(html, /What would you like to do\?/); assert.match(html, /2 unfinished interviews/); assert.doesNotMatch(html, /<i>/);
  for (const action of ['start', 'new-questionnaire', 'documents', 'interviews-tally', 'coding']) assert.match(html, new RegExp(`data-home="${action}"`));
  state.documents = [{ title: 'Protocol', reviewStatus: 'Suggestions to review' }, { title: 'Old', reviewStatus: 'Not shared' }]; state.tally = [{ name: 'Intake', lastError: 'x' }]; state.interviews = [{ id: 'abcdefgh', participantCode: 'P1', title: 'T', savedAt: '2026-11-25T08:00:00Z', source: 'tally' }];
  html = tool.markup(); assert.match(html, /Protocol: Suggestions to review/); assert.doesNotMatch(html, /Old:/); assert.match(html, /Intake/); assert.match(html, /Latest interviews/);
  const quiet = homeDashboard({ getStudy: () => ({ title: '', version: '1' }), getDraftCount: () => 0, getPendingCount: () => 0, go });
  quiet.__test.state.documents = []; quiet.__test.state.tally = []; assert.match(quiet.markup(), /Nothing needs attention/); assert.match(quiet.markup(), /Untitled questionnaire/);
});
