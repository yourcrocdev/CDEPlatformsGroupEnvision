'use client';
import { useEffect, useRef, useState } from 'react';
import { SignIn, useClerk } from '@clerk/nextjs';
import { interfaceText } from '../../epq-survey-studio/src/appearance.js';
import { mountQuestionnaireReview } from '../../epq-survey-studio/src/questionnaire-review-view.js';

export default function QuestionnaireReview({ authAvailable }) {
  const target = useRef(null);
  const [problem, setProblem] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const text = interfaceText({ ui: problem?.ui });
  useEffect(() => {
    let cancelled = false, dispose;
    const controller = new AbortController();
    setProblem(null);
    let token = new URLSearchParams(location.hash.slice(1)).get('token');
    try {
      token ||= sessionStorage.getItem('cde-review-return-token');
      if (token && /^[a-f0-9]{64}$/.test(token)) sessionStorage.setItem('cde-review-return-token', token);
    } catch { /* A complete fragment link still works with browser storage disabled. */ }
    const request = async body => {
      const response = await fetch('/api/questionnaire-review', { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...body }) });
      const result = await response.json();
      if (!response.ok) throw Object.assign(new Error(result.code), { code: result.code, ui: result.ui, status: response.status });
      return result;
    };
    if (!token || !/^[a-f0-9]{64}$/.test(token)) { setProblem({ code: 'testUnavailable' }); return () => controller.abort(); }
    request({ action: 'load' }).then(result => {
      if (!cancelled) dispose = mountQuestionnaireReview(target.current, result.study, { onSubmit: review => request({ action: 'submit', ...review }) });
    }).catch(error => {
      if (!cancelled) {
        // Clerk owns its hash routes while signing in. Keep the invitation token
        // out of that router and restore it explicitly after authentication.
        if (error.status === 401) history.replaceState(null, '', location.pathname + location.search);
        setProblem({ code:error.code, ui:error.ui, status:error.status, returnToken:token });
      }
    });
    return () => { cancelled = true; controller.abort(); dispose?.(); };
  }, [attempt]);
  return <><div ref={target} hidden={Boolean(problem)}><p className="auth-page">{text.testLoading}</p></div>{problem && <main className="auth-page"><h1>{text.testTitle}</h1><p role="alert">{text[problem.code] ?? text.testConnectionError}</p>{problem.status === 401 && authAvailable ? <ReviewerSignIn text={text} token={problem.returnToken} /> : null}{problem.status === 403 ? <ReviewerSignOut text={text} /> : null}<button className="button" onClick={() => setAttempt(value => value + 1)}>{text.testRetry}</button></main>}</>;
}
function ReviewerSignIn({ text, token }) {
  // Uses the existing Clerk instance; the review token remains in tab storage
  // across the provider redirect. Reviewers never enter the owner workspace.
  return <section aria-label={text.testSignInRequired}><SignIn routing="hash" withSignUp={false} transferable={false} forceRedirectUrl={'/review#token=' + token} /></section>;
}
function ReviewerSignOut({ text }) {
  const { signOut } = useClerk();
  return <button className="button" onClick={() => signOut({ redirectUrl: '/review' })}>{text.testSignOut}</button>;
}
