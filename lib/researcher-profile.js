import {OWNER_EMAIL} from './owner.js';
import {defaultIdentity,publicIdentity,validNotificationEmail} from '../epq-survey-studio/src/researcher-profile.js';
import {storageRevision} from './revision.js';
const fail=(code,status=400)=>Object.assign(new Error(code),{code,status});
const profilePath=owner=>`owners/${owner}/profile.json`;
export async function readResearcherProfile(read,owner) {
  const saved=await read(profilePath(owner));
  return {profile:{...defaultIdentity,notificationEmail:OWNER_EMAIL,...saved?.document.profile},revision:saved?.revision??null};
}
export function validateResearcherProfile(profile) {
  if(!profile||typeof profile!=='object'||Array.isArray(profile))throw fail('profileInvalid');
  if(typeof profile.displayName!=='string'||!profile.displayName.trim()||profile.displayName.length>120||/[\r\n]/.test(profile.displayName))throw fail('profileInvalid');
  if(typeof profile.role!=='string'||profile.role.length>120||/[\r\n]/.test(profile.role))throw fail('profileInvalid');
  if(!validNotificationEmail(profile.notificationEmail))throw fail('profileInvalid');
  return {...publicIdentity({displayName:profile.displayName.trim(),role:profile.role.trim()}),notificationEmail:profile.notificationEmail.trim().toLowerCase()};
}
export async function saveResearcherProfile(read,write,owner,body) {
  const profile=validateResearcherProfile(body?.profile);
  if(body.revision!=null&&typeof body.revision!=='string')throw fail('profileInvalid');
  const revision=storageRevision(body.revision),current=await readResearcherProfile(read,owner);
  if((current.revision??null)!==(revision??null))throw fail('profileConflict',409);
  const savedAt=new Date().toISOString();
  try{return {profile,revision:await write(profilePath(owner),{profile,savedAt},revision),savedAt};}
  catch{throw fail('profileConflict',409);}
}
