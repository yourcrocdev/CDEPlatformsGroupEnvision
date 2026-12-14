'use client';
import { useEffect,useRef } from 'react';
import { launchInterview } from '../../epq-survey-studio/src/interview.js';
import { submitted } from '../../epq-survey-studio/src/sync.js';
import { brand as siteBrand } from '../../epq-survey-studio/src/brand.js';
export default function PrivateQuestionnaire(){
  const target=useRef(null);
  useEffect(()=>{
    let disposed=false,stop,queue=Promise.resolve(),info,revision,token,key,state;
    const root=target.current;
    const message=(title,text)=>{if(disposed)return;root.replaceChildren();const main=document.createElement('main');main.className='auth-page';const h=document.createElement('h1'),p=document.createElement('p');h.textContent=title;p.textContent=text;main.append(h,p);root.append(main);};
    const write=()=>localStorage.setItem(key,JSON.stringify(state));
    const request=async body=>{const response=await fetch('/api/participant',{method:'POST',signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/json'},body:JSON.stringify({token,...body})});const result=await response.json();if(!response.ok)throw Object.assign(new Error(result.error??`Could not connect to ${siteBrand.sync}.`),{status:response.status});return result;};
    const progress=session=>({answers:session.answers,index:session.index,input:session.input,updatedAt:session.updatedAt});
    const checkpoint=(session,remote=true)=>{
      const snapshot=progress(session);state={...state,progress:snapshot,info,revision,dirty:true};write();if(!remote)return Promise.resolve({queued:true});
      const run=async()=>{const sent=state.progress;try{const result=await request({action:'save',progress:sent,revision});if(result.completed){stop?.();message('Already submitted',submitted(result.savedAt));return result;}revision=result.revision;state={...state,revision,dirty:JSON.stringify(state.progress)!==JSON.stringify(sent)};write();return result;}catch(error){return {queued:true,conflict:error.status===409,error:error.message};}};
      queue=queue.then(run,run);return queue;
    };
    const submit=async(record,raw)=>{await queue;state={...state,final:{answers:raw.answers,index:0,input:null,updatedAt:record.completedAt}};write();const result=await request({action:'submit',progress:state.final,revision});state={submittedAt:result.savedAt,dirty:false,final:null,progress:null};write();return result;};
    const showPaused=()=>{if(state?.submittedAt){message('Thank you',submitted(state.submittedAt));return;}message('Progress saved on this device',`Use this same link to continue. Progress that has reached ${siteBrand.sync} can also be continued on another device.`);const button=document.createElement('button');button.className='button primary';button.textContent='Continue questionnaire';button.onclick=()=>start(state.progress);root.querySelector('main').append(button);};
    const start=saved=>{if(disposed)return;stop=launchInterview(root,info.study,showPaused,submit,{remoteParticipant:true,practice:info.isTest,resume:{id:info.sessionId,participantCode:info.participantCode,isTest:info.isTest,study:info.study,phase:'participant',index:saved?.index??0,answers:saved?.answers??{},input:saved?.input},onCheckpoint:checkpoint});};
    const finishPending=async()=>{if(!state?.final)return;try{await queue;const result=await request({action:'submit',progress:state.final,revision});state={submittedAt:result.savedAt,dirty:false,final:null,progress:null};write();stop?.();message('Thank you',submitted(result.savedAt));}catch(error){const status=root.querySelector('#session-save-state');if(status)status.textContent='Submission is kept on this device. Reopen this link when online. '+error.message;}};
    const init=async()=>{token=new URLSearchParams(location.hash.slice(1)).get('token');if(!token||!/^[a-f0-9]{64}$/.test(token)){message('Link not valid','Please use the complete private questionnaire link supplied by the researcher.');return;}
      key='cde-private-progress:'+token;try{state=JSON.parse(localStorage.getItem(key)||'{}');}catch{state={};}
      try{const result=await request({action:'load'});if(disposed)return;if(result.completed){state={};write();message('Thank you',submitted(result.savedAt));return;}info=result;revision=result.revision;
        if(state.dirty&&state.revision!==revision&&JSON.stringify(state.progress)!==JSON.stringify(result.progress)){
          message('Two saved versions found','Your device copy has been kept. Continue the cloud version, or download the device copy before continuing.');const download=document.createElement('button');download.className='button';download.textContent='Download device recovery copy';download.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='private-questionnaire-recovery.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};const cloud=document.createElement('button');cloud.className='button primary';cloud.textContent='Continue cloud version';cloud.onclick=()=>{localStorage.setItem(key+':recovery',JSON.stringify(state));state={info,revision,progress:result.progress,dirty:false};write();start(result.progress);};root.querySelector('main').append(download,cloud);return;
        }
        const saved=state.dirty?state.progress:result.progress;state={...state,info,revision,progress:saved};write();if(state.final){await finishPending();return;}start(saved);
      }catch(error){if(disposed)return;if(error.status===409||error.status===410||error.status===404){message('Private questionnaire unavailable',error.message);return;}if(state.info){info=state.info;revision=state.revision;start(state.progress);}else message('Cannot connect','Please reconnect and reopen this link. '+error.message);}
    };
    window.addEventListener('online',finishPending);init();
    return()=>{disposed=true;stop?.();window.removeEventListener('online',finishPending);};
  },[]);
  return <div ref={target}><p className="auth-page">Loading private questionnaire…</p></div>;
}
