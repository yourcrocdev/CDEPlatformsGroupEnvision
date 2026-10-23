export function sectionForQuestion(study, question) {
  return study.sections.find(section=>section.questions.includes(question));
}
export function sectionScript(study, question) {
  return sectionForQuestion(study,question)?.interviewerScript?.trim()??'';
}
