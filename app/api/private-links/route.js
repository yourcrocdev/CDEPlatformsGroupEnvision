import { ownerId,json,apiError,readJSON } from '../../../lib/api.js';
import { readPrivate,writePrivate } from '../../../lib/cloud-storage.js';
import { manageLink } from '../../../lib/private-links.js';
import { validSessionId } from '../../../lib/cloud-schema.js';
export const dynamic='force-dynamic';
export async function POST(request){try{const owner=await ownerId(request,true),body=await readJSON(request);if(!validSessionId(body.id)||!['create','revoke'].includes(body.action))return json({error:'Invalid private link request.'},400);return json(await manageLink(readPrivate,writePrivate,owner,body.id,body.action));}catch(error){return apiError(error);}}
