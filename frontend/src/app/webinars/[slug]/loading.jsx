import { Skeleton } from '../../../components/Skeleton';
import styles from './page.module.css';

/**
 * Matches the `/webinars/[slug]` frosted top bar, soft-maroon-mesh lobby background,
 * and two-column preview + join card layout so navigation feels seamless.
 */
export default function WebinarLoading() {
  return (
    <div
      className={styles.page}
      role="status"
      aria-busy="true"
      aria-label="Loading live webinar"
      data-page-loading="true"
    >
      <header className={styles.topBar}>
        <div className={styles.roomMeta}>
          <Skeleton width={88} height={34} radius={999} />
          <Skeleton width={240} height={20} radius={6} />
          <Skeleton width={60} height={24} radius={999} />
          <Skeleton width={210} height={24} radius={999} />
        </div>
      </header>

      <main id="main-content" className={styles.lobbyWrap}>
        <section className={styles.previewCard}>
          <div style={{ aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: '24px 24px 0 0', background: '#eaecf4' }}>
            <Skeleton width="100%" height="100%" radius={0} />
          </div>

          <div className={styles.previewBody}>
            <div className={styles.tagRow}>
              <Skeleton width={144} height={26} radius={999} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
              <Skeleton width="78%" height={30} radius={8} />
              <Skeleton width="46%" height={30} radius={8} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '22px' }}>
              <Skeleton width="100%" height={15} radius={6} />
              <Skeleton width="84%" height={15} radius={6} />
            </div>

            <div className={styles.metaList}>
              <Skeleton width={160} height={36} radius={12} />
              <Skeleton width={116} height={36} radius={12} />
              <Skeleton width={164} height={36} radius={12} />
            </div>
          </div>
        </section>

        <aside className={styles.joinCard}>
          <div className={styles.joinAccent} aria-hidden="true" />
          <div className={styles.joinInner}>
            <Skeleton width={120} height={22} radius={999} style={{ marginBottom: '12px' }} />
            <Skeleton width="60%" height={26} radius={8} style={{ marginBottom: '10px' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginBottom: '20px' }}>
              <Skeleton width="100%" height={14} radius={6} />
              <Skeleton width="76%" height={14} radius={6} />
            </div>

            <Skeleton width="62%" height={13} radius={5} style={{ marginBottom: '8px' }} />
            <Skeleton width="100%" height={48} radius={12} style={{ marginBottom: '16px' }} />
            <Skeleton width="100%" height={50} radius={12} />

            <div className={styles.perks}>
              {[86, 92, 74].map((pct) => (
                <div key={pct} className={styles.perkItem}>
                  <Skeleton width={16} height={16} radius={999} style={{ flexShrink: 0 }} />
                  <Skeleton width={`${pct}%`} height={13} radius={5} />
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
