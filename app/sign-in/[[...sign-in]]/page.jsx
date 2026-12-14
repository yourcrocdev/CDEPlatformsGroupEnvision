import { SignIn } from '@clerk/nextjs';
import { authConfigured } from '../../../lib/owner.js';
import { brand as siteBrand } from '../../../epq-survey-studio/src/brand.js';
export const dynamic = 'force-dynamic';
export default function SignInPage() {
  if (!authConfigured()) return <main className="auth-page"><h1>Sign-in setup incomplete</h1><p>This workspace is locked until Clerk is configured.</p></main>;
  return <main className="auth-page"><img src={siteBrand.logo} alt={siteBrand.logoAlt} width="500" height="40"/><h1>Survey workspace</h1><p>Sign in with the workspace owner’s account.</p><SignIn path="/sign-in" routing="path" withSignUp={false} transferable={false} forceRedirectUrl="/" /></main>;
}
