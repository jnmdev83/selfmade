import { Skeleton } from './Skeleton';
import ui from '../styles/ui.module.css';
import listing from '../app/programmes/page.module.css';

/**
 * Dark slate hero skeleton matching `/programmes` (`listing.hero` proportions).
 */
export function ProgrammesHeroSkeleton() {
  return (
    <section className={listing.hero} aria-hidden="true">
      <div className={listing.heroInner}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Skeleton dark width={156} height={24} radius="var(--radius-xs)" />
            <Skeleton dark width={220} height={14} radius={4} />
          </div>
          <div style={{ margin: '12px 0 14px' }}>
            <Skeleton dark width="78%" height={42} radius="var(--radius-sm)" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: 'var(--gutter-lg)', maxWidth: '520px' }}>
            <Skeleton dark width="100%" height={16} />
            <Skeleton dark width="72%" height={16} />
          </div>

          <div className={listing.metrics}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <Skeleton dark width={66} height={28} radius={4} />
                <Skeleton dark width={96} height={12} radius={4} />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px' }}>
            <Skeleton dark width={206} height={44} radius="var(--radius-sm)" />
            <Skeleton dark width={186} height={14} radius={4} />
          </div>
        </div>

        <div className={listing.heroVisual}>
          <Skeleton dark width={210} height={12} radius={4} style={{ marginBottom: '10px' }} />
          <Skeleton dark width="82%" height={26} radius={4} style={{ marginBottom: '12px' }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '18px' }}>
            <Skeleton dark width="100%" height={14} />
            <Skeleton dark width="94%" height={14} />
            <Skeleton dark width="68%" height={14} />
          </div>
          <Skeleton dark width={224} height={36} radius="var(--radius-sm)" />
        </div>
      </div>
    </section>
  );
}

/**
 * 3-column "What every track builds" step-card skeleton matching `listing.threeGrid`.
 */
export function ProgrammesStepsSkeleton() {
  return (
    <section className={listing.bandWhite} aria-hidden="true">
      <div className={ui.container}>
        <Skeleton width={290} height={34} radius="var(--radius-sm)" style={{ marginBottom: 'var(--gutter-lg)' }} />
        <div className={listing.threeGrid}>
          {[0, 1, 2].map((idx) => (
            <div key={idx} className={listing.stepCard}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <Skeleton width={124} height={22} radius="var(--radius-xs)" />
                <Skeleton width="76%" height={22} radius={4} />
                <Skeleton width="100%" height={14} />
                <Skeleton width="90%" height={14} />
                <Skeleton width="64%" height={14} />
              </div>
              <Skeleton width={118} height={16} radius={4} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * 5-column topic quick-selector strip skeleton matching `listing.fiveGrid`.
 */
export function ProgrammesTopicsSkeleton() {
  return (
    <section className={listing.bandLow} aria-hidden="true">
      <div className={ui.container}>
        <Skeleton width={240} height={26} radius={4} style={{ marginBottom: '18px' }} />
        <div className={listing.fiveGrid}>
          {[0, 1, 2, 3, 4].map((idx) => (
            <div key={idx} className={listing.skillBox}>
              <Skeleton width="74%" height={16} radius={4} />
              <Skeleton width="58%" height={12} radius={4} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * Catalog heading + subheading skeleton shown above `.split` while CMS page config loads.
 */
export function ProgrammesCatalogHeadingSkeleton() {
  return (
    <div style={{ maxWidth: '640px', marginBottom: '26px', display: 'flex', flexDirection: 'column', gap: '10px' }} aria-hidden="true">
      <Skeleton width={320} height={34} radius="var(--radius-sm)" />
      <Skeleton width="78%" height={16} />
    </div>
  );
}

/**
 * Horizontal track-card skeletons matching `listing.courseCard` inside `listing.courseStack`.
 */
export function ProgrammesTrackCardsSkeleton({ count = 4 }) {
  return (
    <div
      className={listing.courseStack}
      role="status"
      aria-busy="true"
      aria-label="Loading programmes"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className={listing.courseCard} aria-hidden="true">
          <div className={listing.courseCardInner}>
            <Skeleton
              width="100%"
              height="100%"
              radius="var(--radius-md)"
              style={{ minHeight: '200px' }}
            />
            <div className={listing.courseBody}>
              <div className={listing.courseKickerRow}>
                <Skeleton width={68} height={14} radius={4} />
                <Skeleton width={76} height={22} radius={999} />
                {idx === 0 && <Skeleton width={64} height={22} radius={999} />}
              </div>
              <Skeleton width="74%" height={24} radius={4} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <Skeleton width="96%" height={14} />
                <Skeleton width="68%" height={14} />
              </div>
              <div className={listing.courseMetaRow}>
                <Skeleton width={118} height={26} radius="var(--radius-xs)" />
                <Skeleton width={82} height={26} radius="var(--radius-xs)" />
                <Skeleton width={86} height={26} radius="var(--radius-xs)" />
                <Skeleton width={78} height={26} radius="var(--radius-xs)" />
              </div>
              <div className={listing.courseFooter}>
                <Skeleton width={92} height={28} radius={4} />
                <div className={listing.courseActions}>
                  <Skeleton width={116} height={36} radius="var(--radius-sm)" />
                  <Skeleton width={124} height={36} radius="var(--radius-sm)" />
                </div>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Sticky filter sidebar skeleton matching `listing.stickyAside`.
 */
export function ProgrammesFilterAsideSkeleton() {
  return (
    <aside className={listing.stickyAside} aria-hidden="true">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Skeleton width={104} height={20} radius={4} />
        <Skeleton width={64} height={14} radius={4} />
      </div>
      {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
        <div key={idx} className={listing.filterField}>
          <Skeleton width="46%" height={12} radius={4} />
          <Skeleton width="100%" height={40} radius="var(--radius-sm)" />
        </div>
      ))}
      <Skeleton width={132} height={36} radius="var(--radius-sm)" />
    </aside>
  );
}

/**
 * Certificate record band skeleton matching `listing.certBand`.
 */
export function ProgrammesCertSkeleton() {
  return (
    <section className={listing.certBand} aria-hidden="true">
      <div className={ui.container}>
        <div className={listing.certSplit}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Skeleton width="76%" height={34} radius="var(--radius-sm)" />
            <Skeleton width="94%" height={16} />
            <Skeleton width="66%" height={16} />
            <Skeleton width={180} height={44} radius="var(--radius-sm)" style={{ marginTop: '6px' }} />
          </div>
          <div className={ui.cardBox} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-outline-variant)', paddingBottom: '10px' }}>
              <Skeleton width={120} height={16} />
              <Skeleton width={76} height={22} radius={999} />
            </div>
            <Skeleton width="68%" height={22} />
            <Skeleton width="86%" height={14} />
            <Skeleton width="92%" height={12} />
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * FAQ band skeleton matching `listing.faqList`.
 */
export function ProgrammesFaqSkeleton() {
  return (
    <section className={listing.bandWhite} style={{ borderBottom: 'none' }} aria-hidden="true">
      <div className={ui.container}>
        <Skeleton width={260} height={34} radius="var(--radius-sm)" style={{ marginBottom: 'var(--gutter-lg)' }} />
        <div className={listing.faqList}>
          {[0, 1, 2].map((idx) => (
            <div key={idx} className={listing.faqRow} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Skeleton width={`${62 - idx * 8}%`} height={18} />
              <Skeleton width={18} height={18} radius={4} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * Full-page `/programmes` skeleton mirroring every real band (dark hero, 3-step cards,
 * 5-topic strip, sticky filter aside + horizontal track cards, certificate band, FAQ).
 */
export function ProgrammesListingSkeleton() {
  return (
    <>
      <ProgrammesHeroSkeleton />
      <ProgrammesStepsSkeleton />
      <ProgrammesTopicsSkeleton />
      <section className={listing.bandWhite}>
        <div className={ui.container}>
          <ProgrammesCatalogHeadingSkeleton />
          <div className={listing.split}>
            <ProgrammesFilterAsideSkeleton />
            <ProgrammesTrackCardsSkeleton count={4} />
          </div>
        </div>
      </section>
      <ProgrammesCertSkeleton />
      <ProgrammesFaqSkeleton />
    </>
  );
}

export default ProgrammesListingSkeleton;
