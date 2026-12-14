// The single account allowed into the workspace is configured per deployment, never committed.
// Without ENVISION_OWNER_EMAIL the workspace stays locked (fail closed).
export function ownerEmail(env = process.env) {
  const email = typeof env.ENVISION_OWNER_EMAIL === 'string' ? env.ENVISION_OWNER_EMAIL.trim().toLowerCase() : '';
  return email || null;
}
export function isOwner(user, env = process.env) {
  const owner = ownerEmail(env);
  if (!owner || !user?.id || user.banned || user.locked) return false;
  return user.emailAddresses?.some(email => email.emailAddress?.trim().toLowerCase() === owner && email.verification?.status === 'verified') === true;
}
export function authConfigured(env = process.env) {
  return Boolean(env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && env.CLERK_SECRET_KEY && ownerEmail(env));
}
