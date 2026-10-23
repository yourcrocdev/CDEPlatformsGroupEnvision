import { SignOutButton } from '@clerk/nextjs';
import { authConfigured } from '../../lib/owner.js';
export const dynamic = 'force-dynamic';
export default function Denied() {
  return <main className="auth-page"><h1>Access restricted</h1><p>This account does not have access to the workspace.</p>{authConfigured() && <SignOutButton redirectUrl="/sign-in"><button className="button">Sign out</button></SignOutButton>}</main>;
}
