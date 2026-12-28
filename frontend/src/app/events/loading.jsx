import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { Skeleton } from '../../components/Skeleton';
import styles from './page.module.css';

export default function EventsLoading() {
  return (
    <div className={styles.page} role="status" aria-busy="true" aria-label="Loading live events" data-page-loading="true">
      <TopBar />
      <section className={styles.hero}>
        <div className={styles.wrap}>
          <div className={styles.heroInner}>
            <Skeleton width={170} height={26} radius={999} style={{ marginBottom: '16px', opacity: 0.25 }} />
            <Skeleton width="82%" height={42} radius={10} style={{ marginBottom: '12px', opacity: 0.28 }} />
            <Skeleton width="66%" height={18} radius={6} style={{ opacity: 0.22 }} />
          </div>
        </div>
      </section>
      <main className={styles.main}>
        <div className={styles.wrap}>
          <div className={styles.grid}>
            {[0, 1, 2].map((i) => (
              <div key={i} className={styles.card}>
                <Skeleton width="100%" height="auto" radius={0} style={{ aspectRatio: '16 / 9' }} />
                <div className={styles.cardBody}>
                  <Skeleton width="55%" height={14} radius={5} />
                  <Skeleton width="88%" height={20} radius={6} />
                  <Skeleton width="100%" height={14} radius={5} />
                  <Skeleton width="72%" height={14} radius={5} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
