import { brand as siteBrand } from './brand.js';
export const submitted = time => `Submitted to ${siteBrand.sync} - `+new Date(time).toLocaleString('en-GB');
export class InterviewOutbox {
  constructor(storage, owner, send) {this.storage=storage;this.key='cde-sync-outbox:'+owner;this.send=send;this.queue=Promise.resolve();}
  pending(){const value=JSON.parse(this.storage.getItem(this.key)||'[]');if(!Array.isArray(value))throw new Error('Device queue could not be read.');return value;}
  keep(records){this.storage.setItem(this.key,JSON.stringify(records));}
  async save(record){this.keep([...this.pending().filter(r=>r.id!==record.id),record]);try{return await this.flush();}catch{return {queued:true};}}
  flush(){const run=async()=>{let last;for(const record of this.pending()){last=await this.send(record);this.keep(this.pending().filter(r=>r.id!==record.id));}return last??{};};this.queue=this.queue.then(run,run);return this.queue;}
}
