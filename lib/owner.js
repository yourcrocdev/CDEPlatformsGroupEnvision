export const OWNER_EMAIL = 'ryan@cdeplatforms.com';
export function isOwner(user) {
  if (!user?.id || user.banned || user.locked) return false;
  return user.emailAddresses?.some(email => email.emailAddress?.trim().toLowerCase() === OWNER_EMAIL && email.verification?.status === 'verified') === true;
}
export function authConfigured(env = process.env) {
  return Boolean(env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && env.CLERK_SECRET_KEY);
}
