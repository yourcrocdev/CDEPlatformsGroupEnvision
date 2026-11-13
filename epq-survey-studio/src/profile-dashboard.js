import {interfaceText} from './appearance.js';
import {defaultIdentity,publicIdentity,identityLabel,validNotificationEmail} from './researcher-profile.js';
import {escapeReview as esc} from './questionnaire-review-tools.js';

export function profileDashboard({getStudy,render}) {
  let saved={...defaultIdentity,notificationEmail:''},draft={...saved},revision=null,busy=false,dirty=false,message='',loaded=false,sequence=0;
  const text=key=>interfaceText(getStudy())[key],t=key=>esc(text(key));
  function markup(){return `<div class="page-heading"><h1>${t('profileTitle')}</h1><p>${t('profileDescription')}</p></div><section class="panel profile-settings"><p><strong>${esc(identityLabel(draft))}</strong></p><label>${t('profileName')}<input data-profile-field="displayName" value="${esc(draft.displayName)}" maxlength="120" autocomplete="name" ${busy?'disabled':''}></label><label>${t('profileRole')}<input data-profile-field="role" value="${esc(draft.role)}" maxlength="120" autocomplete="organization-title" ${busy?'disabled':''}></label><label>${t('profileEmail')}<input data-profile-field="notificationEmail" type="email" value="${esc(draft.notificationEmail)}" maxlength="254" autocomplete="email" ${busy?'disabled':''}></label><p class="muted small">${t('profileEmailHelp')}</p><div class="review-controls"><button class="button primary" data-profile-action="save" ${busy?'disabled':''}>${t('profileSave')}</button><button class="button" data-profile-action="reload" ${busy?'disabled':''}>${t('profileReload')}</button></div><p role="status">${busy?t('testBusy'):esc(message)}</p></section>`;}
  async function request(method,body){const response=await fetch('/api/profile',{method,cache:'no-store',signal:AbortSignal.timeout(12000),...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw Object.assign(new Error(result.code),{code:result.code});return result;}
  async function load({discard=false}={}){
    if(busy)return;const operation=++sequence;
    try{const result=await request('GET');
      if(operation!==sequence)return;
      if(dirty&&!discard){if(revision!==result.revision)message=text('profileConflict');return;}
      saved=result.profile;draft={...saved};revision=result.revision;dirty=false;message='';loaded=true;
    }catch(error){message=text(error.code)??text('profileUnavailable');}
    finally{if(operation===sequence)render();}
  }
  function bind(root){
    root.querySelectorAll('[data-profile-field]').forEach(input=>input.addEventListener('input',()=>{draft[input.dataset.profileField]=input.value;dirty=true;}));
    root.querySelectorAll('[data-profile-action]').forEach(button=>{button.onclick=async()=>{
      if(busy)return;
      if(button.dataset.profileAction==='reload')return load({discard:true});
      const email=draft.notificationEmail.trim();
      if(!draft.displayName.trim()||!validNotificationEmail(email)){message=text('profileInvalid');render();return;}
      busy=true;const operation=++sequence;message='';render();
      try{const result=await request('PUT',{profile:{...draft,notificationEmail:email},revision});saved=result.profile;draft={...saved};revision=result.revision;dirty=false;message=text('profileSaved');loaded=true;}
      catch(error){message=text(error.code)??text('profileUnavailable');}
      finally{busy=false;if(operation===sequence)render();}
    };});
  }
  return {markup,bind,load,ensure:async()=>{if(!loaded)await load();if(!loaded)throw new Error(text('profileUnavailable'));},get:()=>({...saved}),identity:()=>publicIdentity(saved)};
}
