import './tokens.css';
import './globals.css';
import { AuthProvider } from '../lib/auth-context';
import CmsShell from '../components/CmsShell';

export const metadata = {
  title: 'Practice Desk Studio — Mentor, Quality & Admin CMS',
  description:
    'Standalone management portal for educator verification, course and lesson authoring, quality review, and platform administration.',
};

/**
 * Root layout for the standalone Practice Desk Studio CMS app (port 3001).
 */
export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&family=Red+Hat+Mono:wght@500;600&display=swap"
        />
      </head>
      <body suppressHydrationWarning>
        <AuthProvider>
          <CmsShell>{children}</CmsShell>
        </AuthProvider>
      </body>
    </html>
  );
}
