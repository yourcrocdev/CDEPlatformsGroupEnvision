import { ownerId, json, apiError, readJSON } from '../../../../lib/api.js';
import { documentIO as io } from '../../../../lib/document-io.js';
import { getProject, applyAction, deleteProject, exportProject } from '../../../../lib/coding-service.js';
import { agreement, interpretKappa, frequencies } from '../../../../lib/coding-core.js';
const csvName = (title, kind) => { const name = `${String(title).replace(/[^A-Za-z0-9._ -]+/g, '_').trim().slice(0, 80) || 'coding'}-${kind}.csv`; return `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`; };
export const dynamic = 'force-dynamic';
export async function GET(request, { params }) {
  try {
    const owner = await ownerId(request), { id } = await params, url = new URL(request.url);
    const project = await getProject(io, owner, id);
    const kind = url.searchParams.get('export');
    if (kind) {
      const body = exportProject(project, kind);
      return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': csvName(project.title, kind), 'Cache-Control': 'private, no-store' } });
    }
    const pair = url.searchParams.get('agreement');
    if (pair) {
      const [a, b] = pair.split('|');
      const result = agreement(project, a, b);
      return json({ agreement: { ...result, overall: result.overall && { ...result.overall, label: interpretKappa(result.overall.kappa) }, codes: result.codes.map(c => ({ ...c, label: interpretKappa(c.kappa) })) } });
    }
    return json({ project, frequencies: frequencies(project) });
  } catch (error) { return apiError(error); }
}
export async function PATCH(request, { params }) {
  try {
    const owner = await ownerId(request, true), { id } = await params, body = await readJSON(request);
    const { project, result } = await applyAction(io, owner, id, body?.action, body);
    return json({ project, result, frequencies: frequencies(project) });
  } catch (error) { return apiError(error); }
}
export async function DELETE(request, { params }) {
  try { const owner = await ownerId(request, true), { id } = await params; await deleteProject(io, owner, id); return json({ deleted: true }); } catch (error) { return apiError(error); }
}
