// Best-effort fixed-window limiter. State lives in one server instance, so it slows abuse and runaway
// clients but is not a global guarantee across serverless instances.
const buckets = new Map();
export function rateLimit(key, { limit, windowMs }, now = Date.now()) {
  if (buckets.size > 5000) for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) { buckets.set(key, { count: 1, reset: now + windowMs }); return true; }
  if (bucket.count >= limit) return false;
  bucket.count++; return true;
}
export const clientKey = request => (request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown').split(',')[0].trim().slice(0, 64);
export function limited(request, name, options, scope = '') {
  if (!rateLimit(name + ':' + clientKey(request) + ':' + scope, options)) throw Object.assign(new Error('Too many requests. Please wait a moment and try again.'), { status: 429 });
}
export const resetRateLimits = () => buckets.clear();
