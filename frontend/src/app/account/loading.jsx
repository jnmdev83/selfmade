import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { FormSkeleton } from '../../components/Skeleton';
import ui from '../../styles/ui.module.css';

export default function Loading() {
  return (
    <>
      <TopBar />
      <main id="main-content" className={ui.wideShell} data-page-loading="true">
        <FormSkeleton fields={5} />
      </main>
      <Footer />
    </>
  );
}
