import { ownerId, json, apiError, readJSON } from '../../../lib/api.js';
import { readPrivate, writePrivate } from '../../../lib/cloud-storage.js';
import { manageReview } from '../../../lib/questionnaire-reviews.js';
import { authConfigured } from '../../../lib/owner.js';
export const dynamic = 'force-dynamic';
export async function GET(request) {
  try {
    const owner = await ownerId(request);
    return json(await manageReview(readPrivate, writePrivate, owner, { action: 'load', studyId: new URL(request.url).searchParams.get('studyId') }));
  } catch (error) { return apiError(error); }
}
export async function POST(request) {
  try {
    const owner = await ownerId(request, true);
    return json(await manageReview(readPrivate, writePrivate, owner, await readJSON(request), { authAvailable: authConfigured() }));
  } catch (error) { return apiError(error); }
}
