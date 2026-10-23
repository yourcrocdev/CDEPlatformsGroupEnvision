export class SessionDrafts {
  constructor(storage,owner,fetcher=(...args)=>globalThis.fetch(...args)){this.storage=storage;this.key='cde-session-drafts:'+owner;this.fetcher=fetcher;this.queues=new Map();}
  entries(){return JSON.parse(this.storage.getItem(this.key)||'{}');}
  put(id,entry){const entries=this.entries();entries[id]=entry;this.storage.setItem(this.key,JSON.stringify(entries));}
  remove(id){const entries=this.entries();delete entries[id];this.storage.setItem(this.key,JSON.stringify(entries));}
  capture(session){const previous=this.entries()[session.id];if(JSON.stringify(previous?.session)!==JSON.stringify(session))this.put(session.id,{...previous,session:structuredClone(session),dirty:true});}
  async checkpoint(session,remote=true){this.capture(session);if(!remote)return {queued:true};return this.sync(session.id);}
  sync(id){const run=async()=>{const entry=this.entries()[id];if(!entry||!entry.dirty)return {savedAt:entry?.savedAt};
    try{const response=await this.fetcher('/api/interview-drafts/'+encodeURIComponent(id),{method:'PUT',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json'},body:JSON.stringify({session:entry.session,revision:entry.revision??null})});const body=await response.json();if(!response.ok){if(response.status===410){this.remove(id);throw Object.assign(new Error(body.error),{submitted:true});}throw Object.assign(new Error(body.error??'Draft save failed.'),{conflict:response.status===409});}
      const current=this.entries()[id];if(current)this.put(id,{...current,revision:body.revision,savedAt:body.savedAt,dirty:JSON.stringify(current.session)!==JSON.stringify(entry.session)});return body;
    }catch(error){if(error.submitted)throw error;return {queued:true,conflict:error.conflict,error:error.message};}};
    const queue=(this.queues.get(id)??Promise.resolve()).then(run,run);this.queues.set(id,queue);return queue;
  }
  async load(id,cloudOnly=false){const local=this.entries()[id];try{const response=await this.fetcher('/api/interview-drafts/'+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(10000)});const body=await response.json();if(response.status===410){this.remove(id);throw Object.assign(new Error(body.error),{submitted:true});}if(!response.ok){if(response.status===404&&local?.dirty&&local.revision==null)return local.session;throw new Error(body.error??'Could not load interview.');}
      if(cloudOnly&&local?.dirty)this.storage.setItem(this.key+':recovery:'+id,JSON.stringify(local));
      if(local?.dirty&&!cloudOnly){if((local.revision??null)!==body.revision)throw Object.assign(new Error('This interview has newer changes in the cloud. Download the device recovery copy before choosing which version to continue.'),{conflict:true});return local.session;}
      this.put(id,{session:body.session,revision:body.revision,savedAt:body.savedAt,dirty:false});return body.session;
    }catch(error){if(local&&!cloudOnly&&!error.conflict&&!error.submitted)return local.session;throw error;}}
  async flush(){return Promise.all(Object.entries(this.entries()).filter(([,entry])=>entry.dirty).map(([id])=>this.sync(id)));}
}
