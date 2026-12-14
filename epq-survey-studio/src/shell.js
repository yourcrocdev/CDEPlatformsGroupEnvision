import { brand as siteBrand } from './brand.js';
// Navigation model and markup for the workspace shell: a grouped sidebar plus, inside a questionnaire, a sub-menu.
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Tabs that belong to the current questionnaire, shown as a sub-menu once one is open.
export const STUDY_TABS = ['overview', 'questions', 'study', 'wording', 'appearance', 'checks', 'test', 'codebook'];
// Tabs where undo/redo and the file menu make sense.
export const EDITING_TABS = ['questions', 'study', 'wording', 'appearance'];

export function sections(t) {
  return [
    { id: 'home', label: 'Home', tab: 'home', icon: 'home' },
    { heading: 'Research', items: [
      { id: 'questionnaires', label: 'Questionnaires', short: 'Surveys', tab: 'library', icon: 'list' },
      { id: 'interviews', label: t('menuInterviews') || 'Interviews', tab: 'interviews', icon: 'chat' },
      { id: 'coding', label: 'Coding', tab: 'coding', icon: 'tag' }] },
    { heading: 'Documents', items: [{ id: 'documents', label: 'Documents', short: 'Docs', tab: 'documents', icon: 'file' }] },
    { heading: 'Account', items: [{ id: 'profile', label: t('profileTitle') || 'My profile', short: 'Profile', tab: 'profile', icon: 'user' }] }
  ];
}
// Which sidebar entry a tab belongs to.
export function sectionOf(tab) {
  if (STUDY_TABS.includes(tab) || tab === 'library') return 'questionnaires';
  return { home: 'home', interviews: 'interviews', coding: 'coding', documents: 'documents', profile: 'profile' }[tab] ?? 'home';
}
export const inStudy = tab => STUDY_TABS.includes(tab);

const ICONS = {
  home: '<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z"/>',
  tag: '<path d="M20 12l-8 8-9-9V3h8zM7.5 7.5h.01"/>', file: '<path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6"/>', user: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"/>'
};
const icon = name => `<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] ?? ''}</svg>`;

export function headerMarkup({ productName, person, signOut }) {
  return `<header class="envision-header"><a href="/" class="identity"><img src="${esc(siteBrand.logo)}" alt="${esc(siteBrand.logoAlt)}"></a><div class="header-right"><span class="product-name">${esc(productName)}</span><span class="workspace-person">${esc(person)}</span>${signOut}</div></header>`;
}

export function sidebarMarkup({ tab, t }) {
  const current = sectionOf(tab);
  const link = item => `<button type="button" data-tab="${esc(item.tab)}" class="nav-link ${current === item.id ? 'active' : ''}" ${current === item.id ? 'aria-current="page"' : ''}>${icon(item.icon)}<span class="label-full">${esc(item.label)}</span><span class="label-short" aria-hidden="true">${esc(item.short ?? item.label)}</span></button>`;
  const body = sections(t).map(group => group.heading
    ? `<div class="nav-group" role="group" aria-label="${esc(group.heading)}"><div class="nav-heading">${esc(group.heading)}</div>${group.items.map(link).join('')}</div>`
    : link(group)).join('');
  return `<aside class="shell-sidebar"><nav class="shell-nav" aria-label="Main navigation">${body}</nav></aside>`;
}

export function studyTabsMarkup({ tab, t }) {
  const labels = { overview: t('menuOverview') || 'Overview', questions: t('subQuestions') || 'Questions', study: t('subStudy') || 'Sections', wording: t('subWording') || 'Wording', appearance: t('subAppearance') || 'Look', checks: t('subChecks') || 'Checks', test: t('testTitle') || 'Test', codebook: t('menuCodebook') || 'Codebook' };
  return `<nav class="study-tabs" aria-label="This questionnaire">${STUDY_TABS.map(id => `<button type="button" data-tab="${id}" class="${tab === id ? 'active' : ''}" ${tab === id ? 'aria-current="page"' : ''}>${esc(labels[id])}</button>`).join('')}</nav>`;
}

// Sub-tabs for the Interviews area.
export const INTERVIEW_TABS = [['list', 'Saved interviews'], ['tally', 'Import from Tally'], ['export', 'Export for statistics']];
export function interviewTabsMarkup(active) {
  return `<nav class="study-tabs" aria-label="Interviews">${INTERVIEW_TABS.map(([id, label]) => `<button type="button" data-interview-tab="${id}" class="${active === id ? 'active' : ''}" ${active === id ? 'aria-current="page"' : ''}>${esc(label)}</button>`).join('')}</nav>`;
}
