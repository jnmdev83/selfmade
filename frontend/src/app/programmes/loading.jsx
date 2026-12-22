import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { ProgrammesListingSkeleton } from '../../components/ProgrammesSkeleton';

export default function Loading() {
  return (
    <>
      <TopBar />
      <main id="main-content" data-page-loading="true">
        <ProgrammesListingSkeleton />
      </main>
      <Footer />
    </>
  );
}
