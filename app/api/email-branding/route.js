import { ownerId, json, readJSON } from '../../../lib/api.js';
import { readPrivate, writePrivate } from '../../../lib/cloud-storage.js';
import { readEmailBranding, saveEmailBranding } from '../../../lib/email-branding.js';
export const dynamic = 'force-dynamic';
export async function GET(request) { try { return json(await readEmailBranding(readPrivate, await ownerId(request))); } catch (error) { return json({ code: error.code ?? 'brandingUnavailable' }, error.status ?? 503); } }
export async function PUT(request) { try { const owner = await ownerId(request, true); return json(await saveEmailBranding(readPrivate, writePrivate, owner, await readJSON(request))); } catch (error) { return json({ code: error.code ?? 'brandingUnavailable' }, error.status ?? 503); } }
