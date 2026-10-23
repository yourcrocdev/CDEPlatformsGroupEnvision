'use client';
import { useEffect, useRef, useState } from 'react';
import { useClerk, useAuth } from '@clerk/nextjs';
export default function Workspace() {
  const target = useRef(null);
  const { signOut } = useClerk();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false, dispose;
    import('../epq-survey-studio/src/app.js').then(({mountWorkspace}) => { if (!cancelled && target.current) dispose=mountWorkspace(target.current,{owner:userId}); }).catch(() => setFailed(true));
    const onSignOut = () => signOut({redirectUrl:'/sign-in'});
    window.addEventListener('workspace-sign-out', onSignOut);
    return () => {cancelled = true; dispose?.(); window.removeEventListener('workspace-sign-out', onSignOut); if(target.current) target.current.replaceChildren();};
  },[isLoaded,isSignedIn,userId,signOut]);
  if (isLoaded && !isSignedIn) return <main className="auth-page"><h1>Signed out</h1><a href="/sign-in">Sign in again</a></main>;
  if (failed) return <main className="auth-page"><h1>Could not load the workspace</h1><p>Reload this page to try again. Your saved draft has not been changed.</p></main>;
  return <div id="app" ref={target}><p className="auth-page">Loading workspace…</p></div>;
}
