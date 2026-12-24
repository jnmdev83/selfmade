'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import * as Checkbox from '@radix-ui/react-checkbox';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowSquareOut, Check, Image as ImageIcon, MagnifyingGlass, X } from '@phosphor-icons/react';
import { TableSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache, peekMemoryCache } from '../../lib/api-client';
import cms from '../../styles/cms.module.css';

/**
 * Educator & Admin Student Roster, Course Completion & Batch Assignment (/students).
 */
export default function StudioStudentsPage() {
  const { user, loading } = useAuth();
  const roles = user?.roles || [];
  const isAuthor = roles.includes('EDUCATOR') || roles.includes('ADMIN');
  const isAdmin = roles.includes('ADMIN');

  const [students, setStudents] = useState(
    () => peekMemoryCache('/studio/students?')?.students || []
  );
  const [sharedJournals, setSharedJournals] = useState(
    () => peekMemoryCache('/journal/shared')?.entries || []
  );
  const [courses, setCourses] = useState(() => peekMemoryCache('/studio/students?')?.courses || []);
  const [batches, setBatches] = useState(() => peekMemoryCache('/studio/students?')?.batches || []);

  const [courseFilter, setCourseFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [completionFilter, setCompletionFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [adminAllScope, setAdminAllScope] = useState(false);

  const [fetching, setFetching] = useState(() => !peekMemoryCache('/studio/students?'));
  const [hasLoaded, setHasLoaded] = useState(() => Boolean(peekMemoryCache('/studio/students?')));
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [reviewJournal, setReviewJournal] = useState(null);
  const [reviewImages, setReviewImages] = useState([]);
  const [reviewLoading, setReviewLoading] = useState(false);

  async function openJournalReview(journalEntry) {
    setReviewJournal(journalEntry);
    setReviewImages([]);
    const list = journalEntry?.attachments || [];
    if (list.length === 0) {
      setReviewLoading(false);
      return;
    }
    setReviewLoading(true);
    try {
      const resolved = await Promise.all(
        list.map(async (att) => {
          try {
            const res = await apiRequest(
              `/files/presign-download?key=${encodeURIComponent(att.s3Key)}`,
              { fresh: true }
            );
            return { ...att, downloadUrl: res.downloadUrl || '', error: '' };
          } catch (err) {
            return { ...att, downloadUrl: '', error: err.message || 'Could not load image.' };
          }
        })
      );
      setReviewImages(resolved);
    } finally {
      setReviewLoading(false);
    }
  }

  const studentsPg = usePagination(students, {
    initialPageSize: 8,
    resetKey: `${courseFilter}|${batchFilter}|${completionFilter}|${searchQuery}|${adminAllScope}`,
  });
  const journalsPg = usePagination(sharedJournals, { initialPageSize: 6 });

  const loadRoster = useCallback(async () => {
    const qs = new URLSearchParams();
    if (courseFilter) qs.set('courseId', courseFilter);
    if (batchFilter) qs.set('batchId', batchFilter);
    if (completionFilter && completionFilter !== 'ALL') {
      qs.set('completion', completionFilter);
    }
    if (searchQuery.trim()) qs.set('q', searchQuery.trim());
    if (isAdmin && adminAllScope) qs.set('scope', 'all');
    const stuPath = `/studio/students?${qs.toString()}`;
    const cachedStu = peekApiCache(stuPath);
    const cachedJour = peekApiCache('/journal/shared');
    if (cachedStu) {
      setStudents(cachedStu.students || []);
      setSharedJournals(cachedJour?.entries || []);
      setCourses(cachedStu.courses || []);
      setBatches(cachedStu.batches || []);
      setFetching(false);
      setHasLoaded(true);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const [res, jRes] = await Promise.all([
        apiRequest(stuPath),
        apiRequest('/journal/shared').catch(() => ({ entries: [] })),
      ]);
      setStudents(res.students || []);
      setSharedJournals(jRes.entries || []);
      setCourses(res.courses || []);
      setBatches(res.batches || []);
      setHasLoaded(true);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load student roster.');
    } finally {
      setFetching(false);
    }
  }, [courseFilter, batchFilter, completionFilter, searchQuery, isAdmin, adminAllScope]);

  useEffect(() => {
    if (user && isAuthor) {
      loadRoster();
    } else if (!loading) {
      setFetching(false);
    }
  }, [user, loading, isAuthor, loadRoster]);

  async function assignBatch(enrolmentId, batchId) {
    if (!batchId) return;
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/batches/${batchId}/enrolments`, {
        method: 'POST',
        body: { enrolmentId },
      });
      setNotice('Student assigned to batch.');
      await loadRoster();
    } catch (err) {
      setErrorMsg(err.message || 'Could not assign batch.');
    }
  }

  return (
    <div className={cms.container}>
        <div className={cms.pageHead}>
          <div>
            <h1 className={cms.pageTitle}>Students &amp; Progress</h1>
            <p className={cms.muted} style={{ marginBottom: 0 }}>
              Track enrolled learners, lesson completion, assignment averages, certificates, and
              cohort batch membership.
            </p>
          </div>
          {isAuthor && (
            <Link href="/grading" className={`${cms.btn} ${cms.btnSecondary}`}>
              Open Grading Queue
            </Link>
          )}
        </div>

        {loading ? (
          <TableSkeleton showFilter filterCols={3} columns={6} rows={6} />
        ) : !user ? (
          <div className={cms.cardBox}>
            <Link href="/" className={`${cms.btn} ${cms.btnPrimary}`}>
              Sign in to Studio
            </Link>
          </div>
        ) : !isAuthor ? (
          <div className={cms.cardBox}>
            <p className={cms.muted}>Educator or Admin access required to view student progress.</p>
          </div>
        ) : (
          <>
            {errorMsg && (
              <div className={cms.errorBox} role="alert">
                {errorMsg}
              </div>
            )}
            {notice && (
              <div className={cms.noticeBox} role="status">
                {notice}
              </div>
            )}

            <div className={cms.panel} style={{ marginBottom: '20px' }}>
              <div className={cms.gridThree}>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor="st-course">Programme</label>
                  <select
                    id="st-course"
                    value={courseFilter}
                    onChange={(e) => {
                      setCourseFilter(e.target.value);
                      setBatchFilter('');
                    }}
                  >
                    <option value="">All programmes</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor="st-batch">Cohort batch</label>
                  <select
                    id="st-batch"
                    value={batchFilter}
                    onChange={(e) => setBatchFilter(e.target.value)}
                  >
                    <option value="">All batches</option>
                    {batches
                      .filter((b) => !courseFilter || b.courseId === courseFilter)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor="st-completion">Completion status</label>
                  <select
                    id="st-completion"
                    value={completionFilter}
                    onChange={(e) => setCompletionFilter(e.target.value)}
                  >
                    <option value="ALL">All learners</option>
                    <option value="COMPLETED">Completed (100%)</option>
                    <option value="IN_PROGRESS">In progress</option>
                    <option value="NOT_STARTED">Not started</option>
                  </select>
                </div>
              </div>

              <div className={cms.rowBetween} style={{ marginTop: '14px' }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flex: 1, minWidth: '220px' }}>
                  <MagnifyingGlass size={17} color="var(--color-on-surface-variant)" aria-hidden="true" />
                  <input
                    aria-label="Search student name or email"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search learner name or email…"
                    style={{
                      width: '100%',
                      maxWidth: '340px',
                      minHeight: '38px',
                      padding: '6px 12px',
                      border: '1px solid var(--color-outline-variant)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.9rem',
                    }}
                  />
                </div>

                {isAdmin && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem', fontWeight: 600 }}>
                    <Checkbox.Root
                      checked={adminAllScope}
                      onCheckedChange={(v) => setAdminAllScope(Boolean(v))}
                      style={{
                        width: '18px',
                        height: '18px',
                        border: '1px solid var(--color-outline)',
                        borderRadius: '4px',
                        background: adminAllScope ? 'var(--color-primary)' : '#fff',
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Checkbox.Indicator>
                        <Check size={13} weight="bold" />
                      </Checkbox.Indicator>
                    </Checkbox.Root>
                    <span>Show all platform learners (Admin)</span>
                  </label>
                )}
              </div>
            </div>

            {fetching && !hasLoaded ? (
              <TableSkeleton columns={6} rows={6} />
            ) : students.length === 0 ? (
              <div className={cms.panel}>
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  No enrolled learners matched the current filters.
                </p>
              </div>
            ) : (
              <div className={cms.panel}>
                <div className={cms.tableWrap}>
                  <table className={cms.table}>
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Programme</th>
                        <th>Batch</th>
                        <th>Lesson progress</th>
                        <th>Assignments</th>
                        <th>Certificate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentsPg.pageItems.map((st) => {
                        const courseBatches = batches.filter((b) => b.courseId === st.courseId);
                        return (
                          <tr key={st.enrolmentId}>
                            <td>
                              <strong>{st.fullName}</strong>
                              <div className={cms.muted} style={{ fontSize: '0.78rem' }}>
                                {st.email}
                                {st.city ? ` · ${st.city}` : ''}
                              </div>
                              {st.needsHelp && (
                                <span
                                  className={`${cms.badge} ${cms.badgeWarn}`}
                                  style={{ marginTop: '4px' }}
                                >
                                  Needs follow-up
                                </span>
                              )}
                            </td>
                            <td>
                              <Link href={`/courses/${st.courseId}`} style={{ fontWeight: 600 }}>
                                {st.courseTitle}
                              </Link>
                              <div className={cms.muted} style={{ fontSize: '0.75rem' }}>
                                Enrolled {new Date(st.enrolledAt).toLocaleDateString('en-IN')}
                              </div>
                            </td>
                            <td>
                              {courseBatches.length === 0 ? (
                                <span className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                  No batches
                                </span>
                              ) : (
                                <select
                                  aria-label={`Batch for ${st.fullName}`}
                                  value={st.batchId || ''}
                                  onChange={(e) => assignBatch(st.enrolmentId, e.target.value)}
                                  style={{
                                    minHeight: '34px',
                                    padding: '4px 8px',
                                    border: '1px solid var(--color-outline-variant)',
                                    borderRadius: 'var(--radius-sm)',
                                    fontSize: '0.8rem',
                                  }}
                                >
                                  <option value="">Unassigned</option>
                                  {courseBatches.map((b) => (
                                    <option key={b.id} value={b.id}>
                                      {b.code}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </td>
                            <td className="tabular">
                              <strong>{st.progressPct}%</strong> ({st.completedLessons}/
                              {st.totalLessons})
                              <div>
                                <span
                                  className={`${cms.badge} ${
                                    st.completionBucket === 'COMPLETED'
                                      ? cms.badgeSuccess
                                      : st.completionBucket === 'IN_PROGRESS'
                                      ? cms.badgeOutline
                                      : cms.badgeWarn
                                  }`}
                                  style={{ marginTop: '4px' }}
                                >
                                  {st.completionBucket.replace('_', ' ')}
                                </span>
                              </div>
                            </td>
                            <td className="tabular">
                              {st.submissionsCount} submitted
                              {st.avgAssignmentScorePct !== null && (
                                <div className={cms.muted} style={{ fontSize: '0.76rem' }}>
                                  Avg {st.avgAssignmentScorePct}%
                                </div>
                              )}
                            </td>
                            <td className="tabular">
                              {st.certificateCode ? (
                                <span className={`${cms.badge} ${cms.badgeSuccess}`}>
                                  {st.certificateCode}
                                </span>
                              ) : (
                                <span className={cms.muted}>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={studentsPg.page}
                  totalPages={studentsPg.totalPages}
                  totalItems={studentsPg.totalItems}
                  pageSize={studentsPg.pageSize}
                  pageSizeOptions={[8, 16, 30]}
                  onPageChange={studentsPg.setPage}
                  onPageSizeChange={studentsPg.setPageSize}
                  itemLabel="learners"
                  idPrefix="students-pg"
                />
              </div>
            )}

            <section className={cms.panel} style={{ marginTop: '22px' }}>
              <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
                <div>
                  <h2 style={{ fontSize: '1.18rem', marginBottom: '2px' }}>
                    Shared Student Journals (30+ days old)
                  </h2>
                  <span className={cms.muted} style={{ fontSize: '0.82rem' }}>
                    Entries dated within 30 days stay strictly private to the student.
                  </span>
                </div>
                <span className={`${cms.badge} ${cms.badgeOutline} tabular`}>
                  {sharedJournals.length} shared
                </span>
              </div>

              {sharedJournals.length === 0 ? (
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  No 30-day+ journal logs shared by enrolled students yet.
                </p>
              ) : (
                <>
                  <div className={cms.tableWrap}>
                    <table className={cms.table}>
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Date &amp; Symbol</th>
                          <th>Setup &amp; Plan</th>
                          <th>Lessons Learned</th>
                          <th>Screenshots</th>
                        </tr>
                      </thead>
                      <tbody>
                        {journalsPg.pageItems.map((j) => (
                          <tr key={j.id}>
                            <td>
                              <strong>{j.studentName}</strong>
                              <div className={cms.muted} style={{ fontSize: '0.76rem' }}>
                                {j.studentEmail}
                              </div>
                            </td>
                            <td>
                              <strong>
                                {j.exchange}:{j.symbol}
                              </strong>
                              <div className={cms.muted} style={{ fontSize: '0.78rem' }}>
                                {new Date(j.tradeDate).toLocaleDateString('en-IN')} · {j.direction}
                              </div>
                            </td>
                            <td className="tabular">
                              <div>{j.setupName}</div>
                              <span className={cms.muted} style={{ fontSize: '0.78rem' }}>
                                R:R 1:{j.plannedRiskReward} · {j.resultStatus}
                              </span>
                            </td>
                            <td>{j.lessonsLearned || j.entryReason}</td>
                            <td>
                              {j.attachments?.length > 0 ? (
                                <button
                                  type="button"
                                  className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                  onClick={() => openJournalReview(j)}
                                >
                                  <ImageIcon size={14} aria-hidden="true" />
                                  <span>
                                    View {j.attachments.length}{' '}
                                    {j.attachments.length === 1 ? 'chart' : 'charts'}
                                  </span>
                                </button>
                              ) : (
                                <span className={cms.muted}>—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={journalsPg.page}
                    totalPages={journalsPg.totalPages}
                    totalItems={journalsPg.totalItems}
                    pageSize={journalsPg.pageSize}
                    pageSizeOptions={[6, 12, 24]}
                    onPageChange={journalsPg.setPage}
                    onPageSizeChange={journalsPg.setPageSize}
                    itemLabel="journals"
                    idPrefix="shared-journals-pg"
                  />
                </>
              )}
            </section>

            <Dialog.Root
              open={Boolean(reviewJournal)}
              onOpenChange={(open) => {
                if (!open) {
                  setReviewJournal(null);
                  setReviewImages([]);
                }
              }}
            >
              <Dialog.Portal>
                <Dialog.Overlay className={cms.dialogOverlay} />
                <Dialog.Content
                  className={cms.dialogContent}
                  style={{ width: 'min(720px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 48px)', overflowY: 'auto' }}
                >
                  {reviewJournal && (
                    <>
                      <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
                        <div>
                          <Dialog.Title style={{ margin: 0, fontSize: '1.22rem' }}>
                            {reviewJournal.exchange}:{reviewJournal.symbol} — {reviewJournal.studentName}
                          </Dialog.Title>
                          <div className={cms.muted} style={{ fontSize: '0.8rem' }}>
                            {new Date(reviewJournal.tradeDate).toLocaleDateString('en-IN')} ·{' '}
                            {reviewJournal.setupName} · R:R 1:{reviewJournal.plannedRiskReward}
                          </div>
                        </div>
                        <Dialog.Close asChild>
                          <button type="button" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`} aria-label="Close">
                            <X size={15} />
                          </button>
                        </Dialog.Close>
                      </div>

                      <p style={{ fontSize: '0.9rem', marginBottom: '12px' }}>
                        <strong>Entry reason:</strong> {reviewJournal.entryReason}
                        {reviewJournal.lessonsLearned ? (
                          <>
                            <br />
                            <strong>Lessons:</strong> {reviewJournal.lessonsLearned}
                          </>
                        ) : null}
                      </p>

                      {reviewLoading ? (
                        <p className={cms.muted}>Loading screenshots…</p>
                      ) : (
                        <div style={{ display: 'grid', gap: '12px' }}>
                          {reviewImages.map((img) => (
                            <div
                              key={img.s3Key}
                              style={{
                                border: '1px solid var(--color-outline-variant)',
                                borderRadius: 'var(--radius-sm)',
                                overflow: 'hidden',
                              }}
                            >
                              {img.downloadUrl ? (
                                <img
                                  src={img.downloadUrl}
                                  alt="Student trade chart screenshot"
                                  style={{
                                    width: '100%',
                                    maxHeight: '420px',
                                    objectFit: 'contain',
                                    display: 'block',
                                    backgroundColor: 'var(--color-dark-surface)',
                                  }}
                                />
                              ) : (
                                <div style={{ padding: '14px', fontSize: '0.85rem', color: 'var(--color-danger)' }}>
                                  {img.error || 'Screenshot unavailable.'}
                                </div>
                              )}
                              {img.downloadUrl && (
                                <div style={{ padding: '8px 12px', display: 'flex', justifyContent: 'flex-end' }}>
                                  <a
                                    href={img.downloadUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                  >
                                    <span>Open full size</span>
                                    <ArrowSquareOut size={14} aria-hidden="true" />
                                  </a>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </>
        )}
    </div>
  );
}
