import TopBar from '../../../components/TopBar';
import Footer from '../../../components/Footer';
import { DetailPageSkeleton } from '../../../components/Skeleton';

export default function Loading() {
  return (
    <>
      <TopBar />
      <main id="main-content" data-page-loading="true">
        <DetailPageSkeleton />
      </main>
      <Footer />
    </>
  );
}
