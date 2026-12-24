import styles from './Skeleton.module.css';

const CHART_BAR_HEIGHTS = [34, 48, 42, 61, 55, 72, 64, 80, 68, 76, 86, 74, 90, 82, 70, 88];

/**
 * Reusable shimmering skeleton primitive matching Practice Desk design tokens.
 * Use `dark` on dark navy hero/header surfaces.
 */
export function Skeleton({
  width = '100%',
  height = 16,
  radius,
  dark = false,
  className = '',
  style,
}) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.skeleton} ${dark ? styles.dark : ''} ${className}`}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        height: typeof height === 'number' ? `${height}px` : height,
        ...(radius !== undefined
          ? { borderRadius: typeof radius === 'number' ? `${radius}px` : radius }
          : {}),
        ...style,
      }}
    />
  );
}

/**
 * Matches the TopBar right-side auth buttons (`Log in` / `Start practising` or `User` / `Sign out`).
 */
export function TopBarAuthSkeleton() {
  return (
    <div className={styles.authCluster} aria-hidden="true">
      <Skeleton dark width={74} height={40} radius="var(--radius-sm)" />
      <Skeleton dark width={98} height={40} radius="var(--radius-sm)" />
    </div>
  );
}

/**
 * Dark candlestick chart skeleton shown inside the Hero card until Lightweight Charts mounts.
 */
export function ChartSkeleton() {
  return (
    <div className={styles.chartFrame} aria-hidden="true">
      <div className={styles.chartGrid}>
        {[0, 1, 2, 3, 4].map((row) => (
          <span key={row} className={styles.chartGridLine} />
        ))}
      </div>
      <div className={styles.chartBars}>
        {CHART_BAR_HEIGHTS.map((pct, i) => (
          <Skeleton
            key={i}
            dark
            width="100%"
            height={`${pct}%`}
            radius={3}
            style={{ maxWidth: '10px', opacity: i % 3 === 0 ? 0.55 : 0.9 }}
          />
        ))}
      </div>
      <div className={styles.chartPriceAxis}>
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} dark width={36} height={10} radius={3} />
        ))}
      </div>
      <div className={styles.chartTimeAxis}>
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} dark width={34} height={10} radius={3} />
        ))}
      </div>
    </div>
  );
}

/**
 * Shared section/page header skeleton (eyebrow + headline + description).
 */
export function PageHeaderSkeleton({ dark = false }) {
  return (
    <div className={styles.stack} style={{ gap: '10px' }} aria-hidden="true">
      <Skeleton dark={dark} width={110} height={12} radius={999} />
      <Skeleton dark={dark} width="52%" height={36} radius="var(--radius-sm)" />
      <Skeleton dark={dark} width="38%" height={16} />
    </div>
  );
}

/**
 * Card grid skeleton matching programme, mentor, and drill cards.
 */
export function CardGridSkeleton({ count = 6, columns = 3, withImage = true }) {
  const gridClass =
    columns === 4 ? styles.cardGrid4 : columns === 2 ? styles.cardGrid2 : styles.cardGrid3;
  return (
    <div className={gridClass} role="status" aria-busy="true" aria-label="Loading items">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className={styles.cardBox}>
          {withImage && <Skeleton width="100%" height={172} radius={0} />}
          <div className={styles.cardBody}>
            <Skeleton width="34%" height={12} radius={999} />
            <Skeleton width="82%" height={20} />
            <Skeleton width="100%" height={13} />
            <Skeleton width="72%" height={13} />
            <div className={styles.rowBetween} style={{ marginTop: '8px' }}>
              <Skeleton width={88} height={14} />
              <Skeleton width={96} height={36} radius="var(--radius-sm)" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Stacked list rows skeleton for My Learning, Notifications, Mentorship, and Journal pages.
 */
export function ListRowsSkeleton({ count = 4, withAvatar = false }) {
  return (
    <div className={styles.stack} role="status" aria-busy="true" aria-label="Loading list">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className={styles.listRow}>
          <div className={styles.rowFlex} style={{ flex: 1, minWidth: 0 }}>
            {withAvatar && <Skeleton width={46} height={46} radius={999} />}
            <div className={styles.stack} style={{ gap: '8px', flex: 1 }}>
              <Skeleton width="44%" height={18} />
              <Skeleton width="72%" height={13} />
            </div>
          </div>
          <Skeleton width={112} height={36} radius="var(--radius-sm)" />
        </div>
      ))}
    </div>
  );
}

/**
 * Two-column detail page skeleton for `/programmes/[slug]` and `/educators/[id]`.
 */
export function DetailPageSkeleton() {
  return (
    <div className={styles.pageWrap} role="status" aria-busy="true" aria-label="Loading details">
      <div className={styles.panel} style={{ background: 'var(--color-dark-surface)', borderColor: 'var(--color-dark-surface-elevated)' }}>
        <PageHeaderSkeleton dark />
        <div className={styles.rowFlex} style={{ marginTop: '6px' }}>
          <Skeleton dark width={120} height={28} radius={999} />
          <Skeleton dark width={96} height={28} radius={999} />
          <Skeleton dark width={140} height={28} radius={999} />
        </div>
      </div>

      <div className={styles.detailGrid}>
        <div className={styles.stack}>
          <div className={styles.panel}>
            <Skeleton width="35%" height={22} />
            <Skeleton width="100%" height={14} />
            <Skeleton width="92%" height={14} />
            <Skeleton width="78%" height={14} />
          </div>
          <ListRowsSkeleton count={4} />
        </div>
        <div className={styles.panel}>
          <Skeleton width="100%" height={180} radius="var(--radius-sm)" />
          <Skeleton width="48%" height={28} />
          <Skeleton width="100%" height={44} radius="var(--radius-sm)" />
          <Skeleton width="100%" height={40} radius="var(--radius-sm)" />
          <Skeleton width="72%" height={13} />
        </div>
      </div>
    </div>
  );
}

/**
 * Two-column classroom skeleton for `/learn/[slug]` (sidebar syllabus + 16:9 video stage).
 */
export function ClassroomSkeleton() {
  return (
    <div
      className={styles.classroomGrid}
      role="status"
      aria-busy="true"
      aria-label="Loading classroom"
    >
      <div className={styles.panel}>
        <Skeleton width="62%" height={20} />
        <Skeleton width="42%" height={12} />
        <div className={styles.stack} style={{ gap: '10px', marginTop: '8px' }}>
          {Array.from({ length: 7 }).map((_, idx) => (
            <Skeleton key={idx} width="100%" height={40} radius="var(--radius-sm)" />
          ))}
        </div>
      </div>

      <div className={styles.panel} style={{ background: 'var(--color-dark-surface)', borderColor: 'var(--color-dark-surface-elevated)' }}>
        <div className={styles.rowBetween}>
          <Skeleton dark width="46%" height={18} />
          <Skeleton dark width={92} height={24} radius={999} />
        </div>
        <Skeleton dark width="100%" height={420} radius="var(--radius-md)" />
        <div className={styles.rowBetween}>
          <Skeleton dark width={132} height={36} radius="var(--radius-sm)" />
          <div className={styles.rowFlex}>
            <Skeleton dark width={88} height={36} radius="var(--radius-sm)" />
            <Skeleton dark width={116} height={36} radius="var(--radius-sm)" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Dashboard skeleton (KPI cards + panels) for `/performance`, `/account`, `/certificates/[code]`, `/cart`.
 */
export function DashboardSkeleton({ panels = 2 }) {
  return (
    <div className={styles.stack} role="status" aria-busy="true" aria-label="Loading dashboard">
      <div className={styles.kpiGrid}>
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className={styles.panel} style={{ padding: '18px' }}>
            <Skeleton width="52%" height={12} />
            <Skeleton width="64%" height={30} />
            <Skeleton width="40%" height={12} />
          </div>
        ))}
      </div>
      {Array.from({ length: panels }).map((_, idx) => (
        <div key={idx} className={styles.panel}>
          <Skeleton width="32%" height={20} />
          <Skeleton width="100%" height={14} />
          <Skeleton width="88%" height={14} />
          <Skeleton width="100%" height={120} radius="var(--radius-sm)" />
        </div>
      ))}
    </div>
  );
}

/**
 * Compact form box skeleton for auth/registration Suspense fallbacks and Account loading.
 */
export function FormSkeleton({ fields = 4 }) {
  return (
    <div className={styles.panel} role="status" aria-busy="true" aria-label="Loading form">
      <Skeleton width="48%" height={24} />
      {Array.from({ length: fields }).map((_, idx) => (
        <div key={idx} className={styles.stack} style={{ gap: '6px' }}>
          <Skeleton width="28%" height={12} />
          <Skeleton width="100%" height={42} radius="var(--radius-sm)" />
        </div>
      ))}
      <Skeleton width={148} height={42} radius="var(--radius-sm)" />
    </div>
  );
}

/**
 * Generic full-page shell skeleton used by Next.js App Router `loading.jsx` boundaries.
 */
export function PageShellSkeleton({ variant = 'cards' }) {
  return (
    <div className={styles.pageWrap}>
      {variant === 'detail' ? (
        <DetailPageSkeleton />
      ) : variant === 'classroom' ? (
        <ClassroomSkeleton />
      ) : variant === 'list' ? (
        <>
          <PageHeaderSkeleton />
          <ListRowsSkeleton count={4} />
        </>
      ) : variant === 'dashboard' ? (
        <>
          <PageHeaderSkeleton />
          <DashboardSkeleton />
        </>
      ) : (
        <>
          <PageHeaderSkeleton />
          <CardGridSkeleton count={6} columns={3} />
        </>
      )}
    </div>
  );
}

export default Skeleton;
