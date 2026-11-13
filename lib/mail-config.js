const fail = (code, status = 400) => Object.assign(new Error(code), {code,status});
export function senderAddress(env = process.env) {
  const domain = env.RESEND_EMAIL_DOMAIN;
  if (!env.RESEND_API_KEY || typeof domain !== 'string' || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(domain)) throw fail('inviteUnavailable', 503);
  return 'emails@' + domain.toLowerCase();
}
export async function invitationStatus(client, env = process.env) {
  const from = senderAddress(env), result = await client.domains.list();
  if (result.error) throw fail('inviteUnavailable', 503);
  const domain = result.data?.data?.find(item => item.name.toLowerCase() === env.RESEND_EMAIL_DOMAIN.toLowerCase());
  return { from, ready: domain?.status === 'verified', domain: env.RESEND_EMAIL_DOMAIN };
}
