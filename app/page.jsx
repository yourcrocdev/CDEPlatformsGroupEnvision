import { auth, currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { isOwner, authConfigured } from '../lib/owner.js';
import Workspace from './workspace.jsx';
export const dynamic = 'force-dynamic';
export default async function Home() {
  if (!authConfigured()) return <main className="auth-page"><h1>Workspace locked</h1><p>Sign-in is being configured. The questionnaire workspace is unavailable until setup is complete.</p></main>;
  const {userId} = await auth();
  if (!userId) redirect('/sign-in');
  const user = await currentUser();
  if (!isOwner(user)) redirect('/denied');
  return <Workspace />;
}
