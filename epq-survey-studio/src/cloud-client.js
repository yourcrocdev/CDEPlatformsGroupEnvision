export class CloudDraft {
  constructor(fetcher=(...args)=>globalThis.fetch(...args)) {this.fetcher=fetcher;this.revision=null;this.conflict=false;this.queue=Promise.resolve();}
  async load() {const response=await this.fetcher('/api/workspace',{cache:'no-store'});const body=await response.json();if(!response.ok)throw new Error(body.error??'Could not load the cloud draft.');this.revision=body.revision;return body;}
  save(study,library) {
    const snapshot=structuredClone(study),savedLibrary=library==null?undefined:structuredClone(library);
    const run=async()=>{
      if(this.conflict)throw new Error('Resolve the other-device conflict before saving.');
      const response=await this.fetcher('/api/workspace',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({study:snapshot,...(savedLibrary?{library:savedLibrary}:{}),revision:this.revision})});
      const body=await response.json();
      if(!response.ok){if(response.status===409)this.conflict=true;throw new Error(body.error??'Could not save.');}
      this.revision=body.revision;return {...body,study:snapshot};
    };
    this.queue=this.queue.then(run,run);return this.queue;
  }
}
export function responseCSV(record) {
  const refs=Object.fromEntries(record.study.sections?.flatMap(s=>s.questions.map(q=>[q.code,q.sourceRef??'']))??[]);
  const rows=[['Session','Participant code','Completed','Status','Study','Version','Original reference','Variable','Answer']];
  for(const [code,value] of Object.entries(record.answers))rows.push([record.id,record.participantCode??'',record.completedAt,record.status,record.study.title,record.study.version,refs[code]??'',code,Array.isArray(value)?value.join(';'):value]);
  return '\uFEFF'+rows.map(row=>row.map(value=>{const text=String(value??'');return '"'+(/^[=+@\-\t\r]/.test(text)?"'"+text:text).replaceAll('"','""')+'"';}).join(',')).join('\r\n');
}
