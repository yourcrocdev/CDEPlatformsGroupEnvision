import { auth, currentUser } from '@clerk/nextjs/server';
import { authConfigured, isOwner } from './owner.js';
export async function ownerId(request, write = false) {
  if (write && request.headers.get('origin') !== new URL(request.url).origin) throw Object.assign(new Error('Request origin is not allowed.'), {status:403});
  if (!authConfigured()) throw Object.assign(new Error('Sign-in is not configured.'), {status:503});
  const session = await auth();
  if (!session.userId) throw Object.assign(new Error('Sign in to continue.'), {status:401});
  if (!isOwner(await currentUser())) throw Object.assign(new Error('Access restricted.'), {status:403});
  return session.userId;
}
export function json(value, status=200) { return Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}}); }
export function apiError(error) { return json({error: error.status ? error.message : 'Cloud storage is unavailable. Your local draft has been kept.'},error.status??503); }
export async function readJSON(request) {
  const text = await request.text();
  if (Buffer.byteLength(text,'utf8') > 1024*1024) throw Object.assign(new Error('This document is too large (maximum 1 MB).'),{status:413});
  try {return JSON.parse(text);} catch {throw Object.assign(new Error('Invalid JSON document.'),{status:400});}
}
