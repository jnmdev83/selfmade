import styles from './Skeleton.module.css';

/**
 * Reusable shimmering skeleton primitive for Practice Desk Studio CMS.
 * Use `dark` on the dark navy header and sidebar.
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
 * Dark-surface role badge placeholders shown in CmsShell header while auth restores.
 */
export function CmsRoleStripSkeleton() {
  return (
    <div className={styles.rolePills} aria-hidden="true">
      <Skeleton dark width={52} height={20} radius={999} />
      <Skeleton dark width={104} height={20} radius={999} />
    </div>
  );
}

/**
 * Dark-surface user name + Sign out placeholders shown in CmsShell header while auth restores.
 */
export function CmsTopbarAuthSkeleton() {
  return (
    <div className={styles.authCluster} aria-hidden="true">
      <Skeleton dark width={112} height={16} radius={4} />
      <Skeleton dark width={74} height={34} radius="var(--radius-sm)" />
    </div>
  );
}

/**
 * Mirrors the Studio flush-left sidebar groups while session auth restores.
 */
export function CmsSidebarSkeleton() {
  const groups = [
    { titleWidth: 46, items: [132] },
    { titleWidth: 118, items: [128, 108, 136, 130, 140, 126] },
    { titleWidth: 56, items: [142] },
    { titleWidth: 74, items: [106, 114] },
  ];

  return (
    <div className={styles.sidebarSkeleton} aria-hidden="true">
      {groups.map((group, gIdx) => (
        <div key={gIdx} className={styles.sidebarGroup}>
          <div style={{ padding: '0 11px' }}>
            <Skeleton dark width={group.titleWidth} height={10} radius={3} />
          </div>
          {group.items.map((w, iIdx) => (
            <div key={iIdx} className={styles.sidebarItem}>
              <Skeleton dark width={18} height={18} radius={4} />
              <Skeleton dark width={w} height={14} radius={4} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Standard CMS page heading skeleton (title + subtitle + optional primary action).
 */
export function PageHeaderSkeleton({ withAction = true }) {
  return (
    <div className={styles.pageHead} aria-hidden="true">
      <div className={styles.pageHeadText}>
        <Skeleton width={260} height={34} radius="var(--radius-sm)" />
        <Skeleton width="58%" height={15} radius={4} />
      </div>
      {withAction && <Skeleton width={144} height={42} radius="var(--radius-md)" />}
    </div>
  );
}

/**
 * Horizontal KPI cards skeleton for `/` Analytics Overview and `/revenue`.
 */
export function KpiGridSkeleton({ count = 4 }) {
  return (
    <div className={styles.kpiGrid} aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className={styles.cardBox}>
          <Skeleton width="56%" height={12} radius={4} />
          <Skeleton width="64%" height={30} radius={4} />
          <Skeleton width="72%" height={12} radius={4} />
        </div>
      ))}
    </div>
  );
}

/**
 * Pill tabs skeleton matching `cms.tabsList`.
 */
export function TabsSkeleton({ count = 3 }) {
  const widths = [180, 160, 150, 170, 140];
  return (
    <div className={styles.tabsRow} aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <Skeleton key={idx} width={widths[idx % widths.length]} height={36} radius={999} />
      ))}
    </div>
  );
}

/**
 * Filter bar + data table skeleton matching `/batches`, `/students`, `/courses`, `/quality`, `/admin`.
 */
export function TableSkeleton({
  rows = 6,
  columns = 6,
  showHeader = false,
  showFilter = false,
  filterCols = 2,
  showSummary = false,
  withAction = true,
}) {
  const gridTemplate = `repeat(${columns}, minmax(0, 1fr))`;

  return (
    <div role="status" aria-busy="true" aria-label="Loading table">
      {showHeader && <PageHeaderSkeleton withAction={withAction} />}

      {showFilter && (
        <div className={styles.panel} style={{ marginBottom: '18px' }} aria-hidden="true">
          <div className={filterCols === 3 ? styles.filterGrid3 : styles.filterGrid2}>
            {Array.from({ length: filterCols }).map((_, idx) => (
              <div key={idx} className={styles.stack} style={{ gap: '6px' }}>
                <Skeleton width={112} height={12} radius={4} />
                <Skeleton width="100%" height={42} radius="var(--radius-sm)" />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={styles.tableCard} aria-hidden="true">
        {showSummary && (
          <div className={styles.summaryBar}>
            <Skeleton width={128} height={14} radius={4} />
            <Skeleton width={144} height={14} radius={4} />
          </div>
        )}
        <div className={styles.tableHeader} style={{ gridTemplateColumns: gridTemplate }}>
          {Array.from({ length: columns }).map((_, cIdx) => (
            <Skeleton key={cIdx} width={cIdx === 0 ? '72%' : '58%'} height={11} radius={3} />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            className={styles.tableRow}
            style={{ gridTemplateColumns: gridTemplate }}
          >
            {Array.from({ length: columns }).map((_, cIdx) =>
              cIdx === 0 ? (
                <div key={cIdx} className={styles.stack} style={{ gap: '6px' }}>
                  <div className={styles.rowFlex} style={{ gap: '6px' }}>
                    <Skeleton width={68} height={12} radius={3} />
                    <Skeleton width={62} height={18} radius={999} />
                  </div>
                  <Skeleton width="86%" height={15} radius={4} />
                </div>
              ) : cIdx === columns - 1 ? (
                <div
                  key={cIdx}
                  className={styles.stack}
                  style={{ gap: '6px', alignItems: 'flex-end' }}
                >
                  <Skeleton width={110} height={30} radius="var(--radius-sm)" />
                  <Skeleton width={110} height={30} radius="var(--radius-sm)" />
                </div>
              ) : (
                <div key={cIdx} className={styles.stack} style={{ gap: '6px' }}>
                  <Skeleton width="82%" height={14} radius={4} />
                  <Skeleton width="56%" height={11} radius={3} />
                </div>
              )
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Form panel skeleton for `/mentor-profile` and `/mentorship`.
 */
export function FormSkeleton({ fields = 6, columns = 2 }) {
  return (
    <div className={styles.cardBox} aria-hidden="true">
      <Skeleton width={220} height={22} radius={4} />
      <div className={columns === 2 ? styles.filterGrid2 : styles.stack}>
        {Array.from({ length: fields }).map((_, idx) => (
          <div key={idx} className={styles.stack} style={{ gap: '6px' }}>
            <Skeleton width="38%" height={12} radius={4} />
            <Skeleton width="100%" height={42} radius="var(--radius-sm)" />
          </div>
        ))}
      </div>
      <Skeleton width={154} height={42} radius="var(--radius-md)" style={{ marginTop: '4px' }} />
    </div>
  );
}

/**
 * Stacked card list skeleton for Mentorship slots & secondary lists.
 */
export function CardsSkeleton({ count = 2 }) {
  return (
    <div className={styles.stack} aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className={styles.cardBox}>
          <div className={styles.rowBetween}>
            <div className={styles.rowFlex}>
              <Skeleton width={76} height={22} radius={999} />
              <Skeleton width={88} height={22} radius={999} />
            </div>
            <Skeleton width={96} height={32} radius="var(--radius-sm)" />
          </div>
          <Skeleton width="52%" height={20} radius={4} />
          <Skeleton width="78%" height={13} radius={4} />
        </div>
      ))}
    </div>
  );
}

/**
 * Full Studio Analytics Overview dashboard skeleton (`/`).
 */
export function DashboardSkeleton({ showHeader = true }) {
  return (
    <div className={styles.stack} style={{ gap: '20px' }} role="status" aria-busy="true" aria-label="Loading analytics overview">
      {showHeader && (
        <div className={styles.pageHead} style={{ marginBottom: 0 }} aria-hidden="true">
          <div className={styles.rowFlex} style={{ gap: '14px' }}>
            <Skeleton width={52} height={52} radius={999} />
            <div className={styles.stack} style={{ gap: '8px' }}>
              <Skeleton width={230} height={28} radius={4} />
              <Skeleton width={320} height={14} radius={4} />
            </div>
          </div>
          <div className={styles.rowFlex}>
            <Skeleton width={132} height={38} radius="var(--radius-md)" />
            <Skeleton width={144} height={38} radius="var(--radius-md)" />
          </div>
        </div>
      )}

      <KpiGridSkeleton count={4} />

      <div className={styles.twoCol} aria-hidden="true">
        <div className={styles.cardBox}>
          <Skeleton width={180} height={20} radius={4} />
          <Skeleton width="100%" height={190} radius="var(--radius-sm)" />
        </div>
        <div className={styles.cardBox}>
          <Skeleton width={180} height={20} radius={4} />
          <div className={styles.stack} style={{ gap: '12px' }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={styles.rowBetween}>
                <Skeleton width="54%" height={14} radius={4} />
                <Skeleton width={74} height={20} radius={999} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <TableSkeleton rows={4} columns={5} />
    </div>
  );
}

/**
 * Course Builder detail page skeleton (`/courses/[id]`).
 */
export function CourseBuilderSkeleton() {
  return (
    <div className={styles.stack} style={{ gap: '18px' }} role="status" aria-busy="true" aria-label="Loading course builder">
      <div className={styles.pageHead} style={{ marginBottom: 0 }} aria-hidden="true">
        <div className={styles.pageHeadText}>
          <div className={styles.rowFlex}>
            <Skeleton width={120} height={14} radius={4} />
            <Skeleton width={78} height={22} radius={999} />
          </div>
          <Skeleton width="56%" height={34} radius="var(--radius-sm)" />
          <Skeleton width="42%" height={15} radius={4} />
        </div>
        <div className={styles.rowFlex}>
          <Skeleton width={118} height={38} radius="var(--radius-md)" />
          <Skeleton width={144} height={38} radius="var(--radius-md)" />
        </div>
      </div>

      <TabsSkeleton count={6} />

      <div className={styles.cardBox} aria-hidden="true">
        <div className={styles.rowBetween}>
          <Skeleton width={230} height={22} radius={4} />
          <Skeleton width={132} height={34} radius="var(--radius-sm)" />
        </div>
        {[0, 1, 2].map((mod) => (
          <div
            key={mod}
            style={{
              border: '1px solid var(--color-outline-variant)',
              borderRadius: 'var(--radius-sm)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div className={styles.rowBetween}>
              <Skeleton width="42%" height={18} radius={4} />
              <Skeleton width={96} height={32} radius="var(--radius-sm)" />
            </div>
            <Skeleton width="100%" height={38} radius="var(--radius-sm)" />
            <Skeleton width="100%" height={38} radius="var(--radius-sm)" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Full-page content skeleton switch used by CMS `loading.jsx` route boundaries.
 */
export function PageContentSkeleton({ variant = 'table' }) {
  switch (variant) {
    case 'dashboard':
      return <DashboardSkeleton />;
    case 'batches':
      return (
        <TableSkeleton
          showHeader
          showFilter
          filterCols={2}
          showSummary
          columns={7}
          rows={6}
        />
      );
    case 'students':
      return <TableSkeleton showHeader showFilter filterCols={3} columns={6} rows={6} />;
    case 'courses':
      return <TableSkeleton showHeader showSummary columns={6} rows={6} />;
    case 'builder':
      return <CourseBuilderSkeleton />;
    case 'revenue':
      return (
        <div className={styles.stack} style={{ gap: '20px' }}>
          <PageHeaderSkeleton />
          <KpiGridSkeleton count={4} />
          <TableSkeleton columns={6} rows={4} />
        </div>
      );
    case 'tabs':
      return (
        <div className={styles.stack}>
          <PageHeaderSkeleton withAction={false} />
          <TabsSkeleton count={3} />
          <TableSkeleton columns={5} rows={5} />
        </div>
      );
    case 'form':
      return (
        <div className={styles.stack}>
          <PageHeaderSkeleton withAction={false} />
          <FormSkeleton fields={8} />
        </div>
      );
    case 'mentorship':
      return (
        <div className={styles.stack} style={{ gap: '20px' }}>
          <PageHeaderSkeleton withAction={false} />
          <FormSkeleton fields={6} />
          <CardsSkeleton count={2} />
        </div>
      );
    default:
      return <TableSkeleton showHeader columns={6} rows={6} />;
  }
}

export default Skeleton;
