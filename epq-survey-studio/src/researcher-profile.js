export const defaultIdentity = {displayName:'Mr R Inglis',role:'Researcher Access Role'};
export function publicIdentity(profile={}) {
  return {displayName:profile.displayName??defaultIdentity.displayName,role:profile.role??defaultIdentity.role};
}
export function identityLabel(profile={}) {
  const identity=publicIdentity(profile);
  return identity.role ? `${identity.displayName} (${identity.role})` : identity.displayName;
}
export function studyWithIdentity(study,profile) {
  return {...study,researcher:publicIdentity(profile)};
}

export function validNotificationEmail(value) {return typeof value==='string'&&value.length<=254&&/^[^\s@<>,;:"()]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(value.trim());}
