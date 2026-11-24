import { ownerId, json, apiError, readJSON } from '../../../lib/api.js';
import { documentIO as io } from '../../../lib/document-io.js';
import { listConnections, createConnection, deleteConnection, resetConnection, syncPage } from '../../../lib/tally-service.js';
import { limited } from '../../../lib/rate-limit.js';
export const dynamic = 'force-dynamic';
export async function GET(request) {
  try { const owner = await ownerId(request); return json({ connections: await listConnections(io, owner) }); } catch (error) { return apiError(error); }
}
export async function POST(request) {
  try {
    const owner = await ownerId(request, true), body = await readJSON(request);
    if (body?.action === 'sync') {
      limited(request, 'tally-sync', { limit: 60, windowMs: 60000 });
      return json(await syncPage(io, { owner, connectionId: String(body.id ?? ''), formId: body.formId, apiKey: process.env.TALLY_API_KEY, page: Number.isInteger(body.page) && body.page > 0 && body.page < 200 ? body.page : 1 }));
    }
    const result = await createConnection(io, { owner, name: body?.name, study: body?.study, build: body?.build === true });
    const origin = new URL(request.url).origin;
    return json({ connection: result.connection, webhookUrl: `${origin}/api/tally/webhook/${result.token}`, signingSecret: result.secret }, 201);
  } catch (error) { return apiError(error); }
}
export async function DELETE(request) {
  try { const owner = await ownerId(request, true), id = new URL(request.url).searchParams.get('id'); await deleteConnection(io, owner, String(id ?? '')); return json({ deleted: true }); } catch (error) { return apiError(error); }
}
export async function PATCH(request) {
  try {
    const owner = await ownerId(request, true), id = new URL(request.url).searchParams.get('id'), body = await readJSON(request);
    if (body?.action !== 'reset') return json({ error: 'Unknown action.' }, 400);
    await resetConnection(io, owner, String(id ?? '')); return json({ reset: true });
  } catch (error) { return apiError(error); }
}
