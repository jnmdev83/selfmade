import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { Skeleton } from '../../components/Skeleton';
import styles from './page.module.css';

export default function HostWebinarLoading() {
  return (
    <div className={styles.page} data-page-loading="true" role="status" aria-busy="true" aria-label="Loading host webinar page">
      <TopBar />
      <main id="main-content" style={{ flex: 1 }}>
        <section className={styles.hero}>
          <div className={styles.wrap}>
            <div className={styles.heroInner} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <Skeleton dark width={180} height={26} radius={999} />
              <Skeleton dark width="86%" height={48} radius={10} />
              <Skeleton dark width="62%" height={48} radius={10} />
              <Skeleton dark width="74%" height={18} radius={6} />
              <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
                <Skeleton dark width={220} height={50} radius={12} />
                <Skeleton dark width={190} height={50} radius={12} />
              </div>
            </div>
          </div>
        </section>
        <section className={styles.section}>
          <div className={styles.wrap}>
            <div className={styles.benefitsGrid}>
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div key={idx} className={styles.benefitCard} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <Skeleton width={46} height={46} radius={13} />
                  <Skeleton width="66%" height={20} radius={6} />
                  <Skeleton width="100%" height={14} radius={5} />
                  <Skeleton width="84%" height={14} radius={5} />
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
