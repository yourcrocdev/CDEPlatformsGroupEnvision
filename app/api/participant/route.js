import { json,apiError,readJSON } from '../../../lib/api.js';
import { readPrivate,writePrivate } from '../../../lib/cloud-storage.js';
import { participantRequest } from '../../../lib/private-links.js';
export const dynamic='force-dynamic';
export async function POST(request){try{if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Request origin is not allowed.'},403);return json(await participantRequest(readPrivate,writePrivate,await readJSON(request)));}catch(error){return apiError(error);}}
