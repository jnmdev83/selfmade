import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { Skeleton } from '../../components/Skeleton';
import styles from './page.module.css';

export default function AboutLoading() {
  return (
    <div className={styles.page} data-page-loading="true" role="status" aria-busy="true" aria-label="Loading about page">
      <TopBar />
      <main id="main-content" style={{ flex: 1 }}>
        <section className={styles.hero}>
          <div className={styles.wrap}>
            <div className={styles.heroInner} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <Skeleton dark width={170} height={26} radius={999} />
              <Skeleton dark width="90%" height={48} radius={10} />
              <Skeleton dark width="68%" height={48} radius={10} />
              <Skeleton dark width="76%" height={20} radius={6} />
            </div>
          </div>
        </section>
        <section className={styles.letterSection}>
          <div className={styles.letterWrap} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {[100, 96, 88, 94, 72].map((w, i) => (
              <Skeleton key={i} width={`${w}%`} height={18} radius={6} />
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
