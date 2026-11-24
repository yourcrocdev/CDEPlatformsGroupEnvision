import { validateBranding } from '../epq-survey-studio/src/email-branding.js';
import { storageRevision } from './revision.js';
const fail = (code, status = 400) => Object.assign(new Error(code), { code, status });
const brandingPath = owner => `owners/${owner}/email-branding.json`;
// branding is null until the owner saves it; callers then keep the existing email wording and colours.
export async function readEmailBranding(read, owner) {
  const saved = await read(brandingPath(owner));
  return { branding: saved?.document.branding ?? null, revision: saved?.revision ?? null };
}
export async function saveEmailBranding(read, write, owner, body) {
  const branding = validateBranding(body?.branding);
  if (body.revision != null && typeof body.revision !== 'string') throw fail('brandingInvalid');
  const revision = storageRevision(body.revision), current = await readEmailBranding(read, owner);
  if ((current.revision ?? null) !== (revision ?? null)) throw fail('brandingConflict', 409);
  const savedAt = new Date().toISOString();
  try { return { branding, revision: await write(brandingPath(owner), { branding, savedAt }, revision), savedAt }; }
  catch { throw fail('brandingConflict', 409); }
}
