import { Resend } from 'resend';
import { notifyReviewDecision } from '../../../lib/review-decision-notifications.js';
import { auth, currentUser } from '@clerk/nextjs/server';
import { json, readJSON } from '../../../lib/api.js';
import { readPrivate, writePrivate } from '../../../lib/cloud-storage.js';
import { reviewerRequest } from '../../../lib/questionnaire-reviews.js';
import { authConfigured } from '../../../lib/owner.js';
import { uiDefaults } from '../../../epq-survey-studio/src/appearance.js';
export const dynamic = 'force-dynamic';
export async function POST(request) {
  try {
    if (request.headers.get('origin') !== new URL(request.url).origin) return json({ code: 'testUnavailable' }, 403);
    return json(await reviewerRequest(readPrivate, writePrivate, await readJSON(request), async () => {
      if (!authConfigured()) return null;
      const session = await auth();
      return session.userId ? currentUser() : null;
    },{onDecision:event=>notifyReviewDecision(readPrivate,writePrivate,new Resend(process.env.RESEND_API_KEY),{...event,origin:new URL(request.url).origin})}));
  } catch (error) {
    // UI overrides only; errors never expose a questionnaire, reviewer email, or feedback.
    const ui = Object.fromEntries(Object.entries(error.ui ?? {}).filter(([key]) => key.startsWith('test') && Object.hasOwn(uiDefaults, key)));
    return json({ code: error.code ?? 'testConnectionError', ui }, error.status ?? 503);
  }
}
