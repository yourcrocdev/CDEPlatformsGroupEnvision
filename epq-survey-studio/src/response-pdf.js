import {identityLabel} from './researcher-profile.js';
import { jsPDF } from 'jspdf';
import { submitted } from './sync.js';
import { brand as siteBrand } from './brand.js';
export async function responsePDF(record) {
  const doc=new jsPDF();
  const font=await fetch('/assets/BricolageGrotesque-Regular.ttf');
  if(!font.ok)throw new Error('PDF font could not be loaded.');
  const bytes=new Uint8Array(await font.arrayBuffer());let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
  doc.addFileToVFS('Bricolage.ttf',btoa(binary));doc.addFont('Bricolage.ttf','Bricolage','normal');doc.setFont('Bricolage');
  let y=22;
  const line=(text,size=11)=>{doc.setFontSize(size);for(const row of doc.splitTextToSize(String(text),170)){if(y>275){doc.addPage();y=22;}doc.text(row,20,y);y+=size*0.45+2;}y+=3;};
  doc.setTextColor('#008638');line(siteBrand.heading,16);doc.setTextColor('#303433');
  line(record.study.title,18);
  if(record.study.researcher||record.interviewer)line(record.study.researcher?identityLabel(record.study.researcher):record.interviewer,11);
  line('Version '+record.study.version+' | '+record.status+(record.isTest?' | Practice':''));
  line('Participant code: '+(record.participantCode??record.id),11);line('Session: '+record.id,9);line(submitted(record.savedAt??record.completedAt),9);
  for(const section of record.study.sections){line(section.title,14);for(const question of section.questions){line((question.sourceRef?question.sourceRef+' · ':'')+question.code+' · '+question.text,12);const answer=record.answers[question.code];const values=Array.isArray(answer)?answer:[answer];line('Response: '+values.map(value=>{if(value==null)return 'Not answered';const option=question.options.find(option=>String(option.code)===String(value));return option?value+' — '+option.label:({96:'96 — Not applicable',97:'97 — Prefer not to say',98:'98 — Don’t know',99:'99 — Not answered'}[value]??String(value));}).join('; '));}}
  for(let page=1;page<=doc.getNumberOfPages();page++){doc.setPage(page);doc.setFontSize(8);doc.text('Private interview record · '+page+' / '+doc.getNumberOfPages(),20,290);}
  return doc;
}
