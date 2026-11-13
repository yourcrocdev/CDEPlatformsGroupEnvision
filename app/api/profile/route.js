import {ownerId,json,readJSON} from '../../../lib/api.js';
import {readPrivate,writePrivate} from '../../../lib/cloud-storage.js';
import {readResearcherProfile,saveResearcherProfile} from '../../../lib/researcher-profile.js';
export const dynamic='force-dynamic';
export async function GET(request){try{return json(await readResearcherProfile(readPrivate,await ownerId(request)));}catch(error){return json({code:error.code??'profileUnavailable'},error.status??503);}}
export async function PUT(request){try{const owner=await ownerId(request,true);return json(await saveResearcherProfile(readPrivate,writePrivate,owner,await readJSON(request)));}catch(error){return json({code:error.code??'profileUnavailable'},error.status??503);}}
