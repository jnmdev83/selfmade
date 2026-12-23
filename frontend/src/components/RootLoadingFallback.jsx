'use client';

import { usePathname } from 'next/navigation';
import TopBar from './TopBar';
import Footer from './Footer';
import { PageShellSkeleton } from './Skeleton';
import WebinarLoading from '../app/webinars/[slug]/loading';

/**
 * Route-aware root Suspense fallback so standalone routes like `/webinars/[slug]`
 * never flash the generic dark TopBar + 6-card listing skeleton while streaming.
 */
export default function RootLoadingFallback() {
  const pathname = usePathname();

  if (pathname?.startsWith('/webinars/')) {
    return <WebinarLoading />;
  }

  return (
    <>
      <TopBar />
      <main id="main-content" data-page-loading="true">
        <PageShellSkeleton variant="cards" />
      </main>
      <Footer />
    </>
  );
}
