'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { KpiGridSkeleton, TableSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache, peekMemoryCache } from '../../lib/api-client';
import cms from '../../styles/cms.module.css';

function fmtInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN')}`;
}

/**
 * Educator Revenue, Earnings Ledger & Payouts Console (/revenue).
 */
export default function EducatorRevenuePage() {
  const { user, loading } = useAuth();
  const roles = user?.roles || [];
  const isAuthor = roles.includes('EDUCATOR') || roles.includes('ADMIN');

  const [data, setData] = useState(() => peekMemoryCache('/revenue/educator/overview'));
  const [fetching, setFetching] = useState(() => !peekMemoryCache('/revenue/educator/overview'));
  const [errorMsg, setErrorMsg] = useState('');

  const courseRevPg = usePagination(data?.courseBreakdown || [], { initialPageSize: 6 });
  const ledgerPg = usePagination(data?.ledger || [], { initialPageSize: 6 });
  const payoutsPg = usePagination(data?.payouts || [], { initialPageSize: 6 });

  useEffect(() => {
    if (!user || !isAuthor) {
      if (!loading) setFetching(false);
      return;
    }
    let active = true;
    const cached = peekApiCache('/revenue/educator/overview');
    if (cached) {
      setData(cached);
      setFetching(false);
    } else {
      setFetching(true);
    }
    apiRequest('/revenue/educator/overview')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setErrorMsg(err.message || 'Could not load educator revenue.');
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [user, loading, isAuthor]);

  return (
    <div className={cms.container}>
        <div className={cms.pageHead}>
          <div>
            <h1 className={cms.pageTitle}>Educator Revenue &amp; Payouts</h1>
            <p className={cms.muted} style={{ marginBottom: 0 }}>
              Gross course sales, platform commission share, TDS, refunds, pending settlement, and
              settled payout history.
            </p>
          </div>
          {roles.includes('ADMIN') && (
            <Link href="/admin" className={`${cms.btn} ${cms.btnSecondary}`}>
              Admin Fee &amp; Payout Settings
            </Link>
          )}
        </div>

        {loading ? (
          <div className={cms.stack} style={{ gap: '20px' }}>
            <KpiGridSkeleton count={4} />
            <TableSkeleton columns={6} rows={4} />
          </div>
        ) : !user ? (
          <div className={cms.cardBox}>
            <Link href="/" className={`${cms.btn} ${cms.btnPrimary}`}>
              Sign in to Studio
            </Link>
          </div>
        ) : !isAuthor ? (
          <div className={cms.cardBox}>
            <p className={cms.muted}>Verified Educator or Admin role required to view earnings.</p>
          </div>
        ) : fetching && !data ? (
          <div className={cms.stack} style={{ gap: '20px' }}>
            <KpiGridSkeleton count={4} />
            <TableSkeleton columns={6} rows={4} />
          </div>
        ) : errorMsg ? (
          <div className={cms.errorBox} role="alert">
            {errorMsg}
          </div>
        ) : data ? (
          <div className={cms.stack} style={{ gap: '22px' }}>
            <section
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                gap: '14px',
              }}
            >
              <div className={cms.cardBox}>
                <span className={cms.muted} style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Gross sales ({data.summary.salesCount})
                </span>
                <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700 }}>
                  {fmtInr(data.summary.grossInr)}
                </div>
                <span className={cms.muted} style={{ fontSize: '0.76rem' }}>
                  Platform fee: {fmtInr(data.summary.platformFeeInr)} · TDS: {fmtInr(data.summary.tdsInr)}
                </span>
              </div>

              <div className={cms.cardBox}>
                <span className={cms.muted} style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Net educator earnings
                </span>
                <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700 }}>
                  {fmtInr(data.summary.netInr)}
                </div>
                <span className={cms.muted} style={{ fontSize: '0.76rem' }}>
                  Refunds reversed: {fmtInr(data.summary.refundsInr)}
                </span>
              </div>

              <div className={cms.cardBox}>
                <span className={cms.muted} style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Pending payout balance
                </span>
                <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700 }}>
                  {fmtInr(data.summary.pendingPayoutInr)}
                </div>
                <span className={cms.muted} style={{ fontSize: '0.76rem' }}>
                  Awaiting Admin settlement run
                </span>
              </div>

              <div className={cms.cardBox}>
                <span className={cms.muted} style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Total paid out
                </span>
                <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700 }}>
                  {fmtInr(data.summary.paidOutInr)}
                </div>
                <span className={cms.muted} style={{ fontSize: '0.76rem' }}>
                  {data.payouts.length} payout settlement(s)
                </span>
              </div>
            </section>

            <section className={cms.panel}>
              <h2 style={{ fontSize: '1.18rem', marginBottom: '12px' }}>Revenue by Programme</h2>
              {data.courseBreakdown.length === 0 ? (
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  No paid orders settled for your programmes yet.
                </p>
              ) : (
                <div className={cms.tableWrap}>
                  <table className={cms.table}>
                    <thead>
                      <tr>
                        <th>Programme</th>
                        <th>Sales</th>
                        <th>Gross</th>
                        <th>Platform Fee</th>
                        <th>Net Earnings</th>
                        <th>Refunded</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courseRevPg.pageItems.map((c) => (
                        <tr key={c.courseId}>
                          <td><strong>{c.courseTitle}</strong></td>
                          <td className="tabular">{c.salesCount}</td>
                          <td className="tabular">{fmtInr(c.grossInr)}</td>
                          <td className="tabular">{fmtInr(c.platformFeeInr)}</td>
                          <td className="tabular"><strong>{fmtInr(c.netInr)}</strong></td>
                          <td className="tabular">{c.refundedCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Pagination
                page={courseRevPg.page}
                totalPages={courseRevPg.totalPages}
                totalItems={courseRevPg.totalItems}
                pageSize={courseRevPg.pageSize}
                pageSizeOptions={[6, 12, 24]}
                onPageChange={courseRevPg.setPage}
                onPageSizeChange={courseRevPg.setPageSize}
                itemLabel="programmes"
                idPrefix="rev-courses-pg"
              />
            </section>

            <div className={cms.gridTwo}>
              <section className={cms.panel}>
                <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>Recent Earnings Ledger</h2>
                {data.ledger.length === 0 ? (
                  <p className={cms.muted} style={{ marginBottom: 0 }}>No transactions yet.</p>
                ) : (
                  <div className={cms.tableWrap}>
                    <table className={cms.table}>
                      <thead>
                        <tr>
                          <th>Receipt &amp; Learner</th>
                          <th>Programme</th>
                          <th>Net</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledgerPg.pageItems.map((row) => (
                          <tr key={row.id}>
                            <td>
                              <strong>{row.receiptNumber || row.studentName}</strong>
                              <div className={cms.muted} style={{ fontSize: '0.76rem' }}>
                                {row.studentName} · {new Date(row.createdAt).toLocaleDateString('en-IN')}
                              </div>
                            </td>
                            <td>{row.courseTitle}</td>
                            <td className="tabular"><strong>{fmtInr(row.amountInr)}</strong></td>
                            <td>
                              <span
                                className={`${cms.badge} ${
                                  row.status === 'PAID_OUT'
                                    ? cms.badgeSuccess
                                    : row.status === 'REVERSED'
                                    ? cms.badgeDanger
                                    : cms.badgeWarn
                                }`}
                              >
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <Pagination
                  page={ledgerPg.page}
                  totalPages={ledgerPg.totalPages}
                  totalItems={ledgerPg.totalItems}
                  pageSize={ledgerPg.pageSize}
                  pageSizeOptions={[6, 12, 24]}
                  onPageChange={ledgerPg.setPage}
                  onPageSizeChange={ledgerPg.setPageSize}
                  itemLabel="entries"
                  idPrefix="rev-ledger-pg"
                />
              </section>

              <section className={cms.panel}>
                <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>Payout History</h2>
                {data.payouts.length === 0 ? (
                  <p className={cms.muted} style={{ marginBottom: 0 }}>No payouts settled yet.</p>
                ) : (
                  <div className={cms.tableWrap}>
                    <table className={cms.table}>
                      <thead>
                        <tr>
                          <th>Reference</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Paid On</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payoutsPg.pageItems.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <span className={cms.mono}>{p.referenceNumber}</span>
                              {p.notes && (
                                <div className={cms.muted} style={{ fontSize: '0.76rem' }}>
                                  {p.notes}
                                </div>
                              )}
                            </td>
                            <td className="tabular"><strong>{fmtInr(p.amountInr)}</strong></td>
                            <td>
                              <span className={`${cms.badge} ${cms.badgeSuccess}`}>{p.status}</span>
                            </td>
                            <td className="tabular">
                              {p.paidAt ? new Date(p.paidAt).toLocaleDateString('en-IN') : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <Pagination
                  page={payoutsPg.page}
                  totalPages={payoutsPg.totalPages}
                  totalItems={payoutsPg.totalItems}
                  pageSize={payoutsPg.pageSize}
                  pageSizeOptions={[6, 12, 24]}
                  onPageChange={payoutsPg.setPage}
                  onPageSizeChange={payoutsPg.setPageSize}
                  itemLabel="payouts"
                  idPrefix="rev-payouts-pg"
                />
              </section>
            </div>
          </div>
        ) : null}
    </div>
  );
}
