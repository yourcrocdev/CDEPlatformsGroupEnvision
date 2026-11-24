export function validateDraft(study) {
  if (!study || typeof study !== 'object' || ['id','title','description','version'].some(k=>typeof study[k]!=='string') || !Array.isArray(study.sections) || !study.sections.length) throw new Error('Invalid questionnaire document.');
  if (study.sections.length>200) throw new Error('Too many sections.');
  for (const s of study.sections) {
    if(!s || typeof s.id!=='string'||typeof s.title!=='string'||!Array.isArray(s.questions))throw new Error('Invalid section.');
    if(s.interviewerScript!=null&&typeof s.interviewerScript!=='string')throw new Error('Invalid interviewer script.');
    if(s.participantIntro!=null&&typeof s.participantIntro!=='string')throw new Error('Invalid participant introduction.');
    for(const q of s.questions) {
      if(!q || ['code','text','instruction'].some(k=>typeof q[k]!=='string')||!['single','multi','scale','text','number','date'].includes(q.type)||!Array.isArray(q.options))throw new Error('Invalid question.');
      if(['required','privateMode','sensitive','allowRefusal'].some(k=>typeof q[k]!=='boolean'))throw new Error('Invalid question setting.');
      if(q.options.some(o=>!o||!['number','string'].includes(typeof o.code)||typeof o.label!=='string'))throw new Error('Invalid answer option.');
      if(q.maxSelections!=null&&(!Number.isInteger(q.maxSelections)||q.maxSelections<1||q.maxSelections>100))throw new Error('Invalid answer limit.');
      if(q.exclusiveCodes!=null&&(!Array.isArray(q.exclusiveCodes)||q.exclusiveCodes.some(v=>!['number','string'].includes(typeof v))))throw new Error('Invalid exclusive codes.');
      if(['sourceRef','beforeScript','participantNote'].some(key=>q[key]!=null&&typeof q[key]!=='string'))throw new Error('Invalid question text.');
      if(q.routing!=null && (typeof q.routing!=='object'||typeof q.routing.source!=='string'||!['equals','not-equals','greater','includes-any'].includes(q.routing.operator)||!['string','number'].includes(typeof q.routing.value)))throw new Error('Invalid routing.');
    }
  }
  if(study.wording!=null && (typeof study.wording!=='object'||Array.isArray(study.wording)||Object.values(study.wording).some(v=>typeof v!=='string')))throw new Error('Invalid screen wording.');
  if(study.ui!=null&&(typeof study.ui!=='object'||Array.isArray(study.ui)||Object.values(study.ui).some(v=>typeof v!=='string')))throw new Error('Invalid workspace text.');
  if(study.theme!=null&&(typeof study.theme!=='object'||Array.isArray(study.theme)||Object.values(study.theme).some(v=>typeof v!=='string'||!/^#[a-f0-9]{6}$/i.test(v))))throw new Error('Invalid theme colours.');
  return study;
}
export function validSessionId(value) {return typeof value==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}
export function validateInterview(record) {
  if(!record||!validSessionId(record.id)||!['completed','partial','declined'].includes(record.status)||typeof record.completedAt!=='string'||!Number.isFinite(Date.parse(record.completedAt)))throw new Error('Invalid interview record.');
  if(record.isTest!=null&&typeof record.isTest!=='boolean')throw new Error('Invalid practice flag.');
  validateDraft(record.study);
  if(!record.answers||typeof record.answers!=='object'||Array.isArray(record.answers))throw new Error('Invalid answers.');
  const codes=new Set(record.study.sections.flatMap(s=>s.questions.map(q=>q.code)));
  if(Object.entries(record.answers).some(([key,value])=>!codes.has(key)||!(value===null||['string','number'].includes(typeof value)||(Array.isArray(value)&&value.every(v=>['string','number'].includes(typeof v))))))throw new Error('Invalid answer value.');
  if(record.status==='declined'&&Object.keys(record.answers).length)throw new Error('Declined interviews must not include answers.');
  return record;
}
