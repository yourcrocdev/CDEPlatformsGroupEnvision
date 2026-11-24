import { documentIO as io } from '../../../../../lib/document-io.js';
import { receive } from '../../../../../lib/tally-service.js';
import { rateLimit, clientKey } from '../../../../../lib/rate-limit.js';
export const dynamic = 'force-dynamic';
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
// Public endpoint for Tally. It is protected by an unguessable URL token and an HMAC signature, not by sign-in.
export async function POST(request, { params }) {
  try {
    const { token } = await params;
    if (!rateLimit('tally:' + clientKey(request) + ':' + String(token).slice(0, 8), { limit: 120, windowMs: 60000 })) return reply({ error: 'Too many requests.' }, 429);
    const rawBody = await request.text();
    if (rawBody.length > 1_000_000) return reply({ error: 'Payload too large.' }, 413);
    const result = await receive(io, { token, rawBody, signature: request.headers.get('tally-signature') });
    return reply({ received: true, ...result });
  } catch (error) {
    if (error.status === 202) return reply({ ignored: true });
    if (error.status && error.status < 500) return reply({ error: error.message }, error.status);
    return reply({ error: 'Temporarily unavailable.' }, 503);
  }
}
