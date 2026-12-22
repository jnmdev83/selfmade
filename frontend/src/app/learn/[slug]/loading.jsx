import TopBar from '../../../components/TopBar';
import Footer from '../../../components/Footer';
import { PageShellSkeleton } from '../../../components/Skeleton';

export default function Loading() {
  return (
    <>
      <TopBar />
      <main id="main-content" data-page-loading="true">
        <PageShellSkeleton variant="classroom" />
      </main>
      <Footer />
    </>
  );
}
