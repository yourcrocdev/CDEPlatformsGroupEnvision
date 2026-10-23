import localFont from 'next/font/local';
import { ClerkProvider } from '@clerk/nextjs';
import { authConfigured } from '../lib/owner.js';
import '../epq-survey-studio/src/styles.css';
import './auth.css';
const font=localFont({src:[{path:'./fonts/BricolageGrotesque-Regular.ttf',weight:'400',style:'normal'},{path:'./fonts/BricolageGrotesque-Semibold.ttf',weight:'600',style:'normal'}],display:'swap',variable:'--font-bricolage'});
export const metadata = { title: 'CDE Survey Workspace', robots: { index: false, follow: false } };
export default function RootLayout({children}) {
  return <html lang="en"><body className={font.variable}>{authConfigured() ? <ClerkProvider signInUrl="/sign-in" signInForceRedirectUrl="/" signUpForceRedirectUrl="/">{children}</ClerkProvider> : children}</body></html>;
}
