import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { authConfigured } from './lib/owner.js';
const clerk = clerkMiddleware();
export default function proxy(request, event) {
  // Never invoke Clerk's keyless setup or pass through an unconfigured session.
  if (!authConfigured()) return NextResponse.next();
  return clerk(request,event);
}
export const config = {matcher: ['/((?!_next/static|_next/image|assets/|favicon.ico).*)']};
