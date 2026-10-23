import { ClerkProvider } from '@clerk/nextjs';
import { authConfigured } from '../lib/owner.js';
import '../epq-survey-studio/src/styles.css';
import './auth.css';
export const metadata = { title: 'CDE Survey Workspace', robots: { index: false, follow: false } };
export default function RootLayout({children}) {
  return <html lang="en"><body>{authConfigured() ? <ClerkProvider signInUrl="/sign-in" signInForceRedirectUrl="/" signUpForceRedirectUrl="/">{children}</ClerkProvider> : children}</body></html>;
}
