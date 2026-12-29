'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import * as Dialog from '@radix-ui/react-dialog';
import { CalendarCheck, Plus, VideoCamera, X } from '@phosphor-icons/react';
import { TableSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import DatePicker from '../../components/DatePicker';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache, peekMemoryCache } from '../../lib/api-client';
import cms from '../../styles/cms.module.css';
import styles from './page.module.css';

function formatShortDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Educator & Admin Cohort / Batch Management (/batches).
 */
export default function BatchesPage() {
  const { user, loading } = useAuth();
  const roles = user?.roles || [];
  const isAuthor = roles.includes('EDUCATOR') || roles.includes('ADMIN');

  const [batches, setBatches] = useState(() => peekMemoryCache('/batches?')?.batches || []);
  const [courses, setCourses] = useState(() => peekMemoryCache('/courses/mine')?.courses || []);
  const [courseFilter, setCourseFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fetching, setFetching] = useState(
    () => !(peekMemoryCache('/batches?') && peekMemoryCache('/courses/mine'))
  );
  const [hasLoaded, setHasLoaded] = useState(
    () => Boolean(peekMemoryCache('/batches?') && peekMemoryCache('/courses/mine'))
  );
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Create batch modal
  const [createOpen, setCreateOpen] = useState(false);
  const [courseId, setCourseId] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [maxStudents, setMaxStudents] = useState('40');
  const [scheduleNote, setScheduleNote] = useState('');
  const [batchStatus, setBatchStatus] = useState('UPCOMING');
  const [submitting, setSubmitting] = useState(false);

  // Quick live class modal bound to a batch
  const [liveBatch, setLiveBatch] = useState(null);
  const [liveTitle, setLiveTitle] = useState('');
  const [liveAgenda, setLiveAgenda] = useState('');
  const [livePlatform, setLivePlatform] = useState('GOOGLE_MEET');
  const [liveUrl, setLiveUrl] = useState('');
  const [liveStartsAt, setLiveStartsAt] = useState('');
  const [liveDuration, setLiveDuration] = useState('60');

  const batchPg = usePagination(batches, {
    initialPageSize: 6,
    resetKey: `${courseFilter}|${statusFilter}`,
  });

  const loadData = useCallback(async () => {
    const qs = new URLSearchParams();
    if (courseFilter) qs.set('courseId', courseFilter);
    if (statusFilter) qs.set('status', statusFilter);
    const batchPath = `/batches?${qs.toString()}`;
    const cachedBatches = peekApiCache(batchPath);
    const cachedCourses = peekApiCache('/courses/mine');
    if (cachedBatches && cachedCourses) {
      setBatches(cachedBatches.batches || []);
      const owned = cachedCourses.courses || [];
      setCourses(owned);
      setCourseId((prev) => prev || owned[0]?.id || '');
      setFetching(false);
      setHasLoaded(true);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const [bRes, cRes] = await Promise.all([
        apiRequest(batchPath),
        apiRequest('/courses/mine'),
      ]);
      setBatches(bRes.batches || []);
      const ownedCourses = cRes.courses || [];
      setCourses(ownedCourses);
      setCourseId((prev) => prev || ownedCourses[0]?.id || '');
      setHasLoaded(true);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load batches.');
    } finally {
      setFetching(false);
    }
  }, [courseFilter, statusFilter]);

  useEffect(() => {
    if (user && isAuthor) {
      loadData();
    } else if (!loading) {
      setFetching(false);
    }
  }, [user, loading, isAuthor, loadData]);

  async function handleCreateBatch(e) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest('/batches', {
        method: 'POST',
        body: {
          courseId,
          name,
          code,
          startDate: new Date(startDate).toISOString(),
          endDate: endDate ? new Date(endDate).toISOString() : null,
          maxStudents: maxStudents ? Number(maxStudents) : null,
          scheduleNote: scheduleNote || null,
          status: batchStatus,
        },
      });
      setCreateOpen(false);
      setName('');
      setCode('');
      setScheduleNote('');
      setNotice('Batch created.');
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not create batch.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(batchId, nextStatus) {
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/batches/${batchId}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setNotice(`Batch status updated to ${nextStatus}.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update batch.');
    }
  }

  async function handleScheduleBatchSession(e) {
    e.preventDefault();
    if (!liveBatch) return;
    setSubmitting(true);
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/live/courses/${liveBatch.courseId}/sessions`, {
        method: 'POST',
        body: {
          title: liveTitle,
          agenda: liveAgenda,
          platform: livePlatform,
          meetingUrl: liveUrl,
          startsAt: new Date(liveStartsAt).toISOString(),
          durationMin: Number(liveDuration),
          batchId: liveBatch.id,
        },
      });
      setLiveBatch(null);
      setLiveTitle('');
      setLiveAgenda('');
      setLiveUrl('');
      setNotice('Live session scheduled for batch.');
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not schedule live session.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={cms.container}>
        <div className={cms.pageHead}>
          <div>
            <h1 className={cms.pageTitle}>Batches &amp; Cohorts</h1>
            <p className={cms.muted} style={{ marginBottom: 0 }}>
              Launch scheduled cohorts, monitor seat capacity &amp; completion rates, and bind
              live classes to each batch.
            </p>
          </div>
          {isAuthor && courses.length > 0 && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className={`${cms.btn} ${cms.btnPrimary}`}
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span>Create Batch</span>
            </button>
          )}
        </div>

        {loading ? (
          <TableSkeleton showFilter filterCols={2} showSummary columns={7} rows={6} />
        ) : !user ? (
          <div className={cms.cardBox}>
            <Link href="/" className={`${cms.btn} ${cms.btnPrimary}`}>
              Sign in to Studio
            </Link>
          </div>
        ) : !isAuthor ? (
          <div className={cms.cardBox}>
            <p className={cms.muted}>Educator or Admin access required to manage batches.</p>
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

            <div className={`${cms.panel} ${styles.filterPanel}`}>
              <div className={cms.gridTwo}>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor="batch-course-filter">Filter by programme</label>
                  <select
                    id="batch-course-filter"
                    value={courseFilter}
                    onChange={(e) => setCourseFilter(e.target.value)}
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
                  <label htmlFor="batch-status-filter">Batch status</label>
                  <select
                    id="batch-status-filter"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="">All statuses</option>
                    <option value="UPCOMING">UPCOMING</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>
              </div>
            </div>

            {fetching && !hasLoaded ? (
              <TableSkeleton showSummary columns={7} rows={6} />
            ) : batches.length === 0 ? (
              <div className={cms.panel}>
                <p className={cms.muted} style={{ marginBottom: '12px' }}>
                  No batches found for the selected filter.
                </p>
                {courses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className={`${cms.btn} ${cms.btnPrimary}`}
                  >
                    <CalendarCheck size={16} aria-hidden="true" />
                    <span>Create First Batch</span>
                  </button>
                )}
              </div>
            ) : (
              <div className={`${cms.panel} ${styles.tableCard}`}>
                <div className={styles.tableFooterBar}>
                  <span>
                    Showing <strong>{batches.length}</strong>{' '}
                    {batches.length === 1 ? 'cohort' : 'cohorts'}
                  </span>
                  <span className={cms.mono}>
                    {batches.filter((b) => b.status === 'ACTIVE').length} active ·{' '}
                    {batches.filter((b) => b.status === 'UPCOMING').length} upcoming
                  </span>
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th className={styles.colBatch}>Code &amp; Batch</th>
                        <th className={styles.colProgramme}>Programme</th>
                        <th className={styles.colDates}>Dates &amp; Schedule</th>
                        <th className={styles.numHead}>Seats</th>
                        <th className={styles.numHead}>Completion</th>
                        <th className={styles.numHead}>Live</th>
                        <th className={styles.colActions} style={{ textAlign: 'right' }}>
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {batchPg.pageItems.map((b) => (
                        <tr key={b.id}>
                          <td className={styles.colBatch}>
                            <div className={styles.batchTopRow}>
                              <span className={cms.mono}>{b.code}</span>
                              <span
                                className={`${cms.badge} ${
                                  b.status === 'ACTIVE'
                                    ? cms.badgeSuccess
                                    : b.status === 'UPCOMING'
                                    ? cms.badgeWarn
                                    : cms.badgeOutline
                                }`}
                              >
                                {b.status}
                              </span>
                            </div>
                            <strong className={styles.batchName}>{b.name}</strong>
                          </td>
                          <td className={styles.colProgramme}>
                            <Link href={`/courses/${b.courseId}`} className={styles.programmeLink}>
                              {b.courseTitle}
                            </Link>
                          </td>
                          <td className={styles.colDates}>
                            <div className={styles.dateRange}>
                              {formatShortDate(b.startDate)}
                              {b.endDate ? ` → ${formatShortDate(b.endDate)}` : ''}
                            </div>
                            {b.scheduleNote && (
                              <span className={styles.subMeta}>{b.scheduleNote}</span>
                            )}
                          </td>
                          <td className={styles.numRight}>
                            <span className={styles.seatPrimary}>{b.enrolledCount}</span>
                            {b.maxStudents ? (
                              <span className={styles.seatTotal}> / {b.maxStudents}</span>
                            ) : (
                              <span className={styles.subMeta}>open seats</span>
                            )}
                          </td>
                          <td className={styles.numRight}>
                            <div>
                              <strong>{b.completionRatePct}%</strong>{' '}
                              <span className={styles.seatTotal}>({b.completedCount} done)</span>
                            </div>
                            <span className={styles.subMeta}>Avg {b.avgProgressPct}%</span>
                          </td>
                          <td className={styles.numRight}>
                            <div>
                              <strong>{b.liveSessionsCount}</strong>{' '}
                              <span className={styles.seatTotal}>
                                {b.liveSessionsCount === 1 ? 'session' : 'sessions'}
                              </span>
                            </div>
                            <span className={styles.subMeta}>
                              {b.upcomingSessionsCount} upcoming
                            </span>
                          </td>
                          <td className={styles.colActions}>
                            <div className={styles.actionsStack}>
                              <button
                                type="button"
                                onClick={() => setLiveBatch(b)}
                                className={`${cms.btn} ${cms.btnSecondary} ${styles.actionBtn}`}
                              >
                                <VideoCamera size={14} aria-hidden="true" />
                                <span>Add Live</span>
                              </button>
                              <select
                                aria-label={`Status for ${b.name}`}
                                value={b.status}
                                onChange={(e) => handleStatusChange(b.id, e.target.value)}
                                className={styles.statusSelect}
                              >
                                <option value="UPCOMING">UPCOMING</option>
                                <option value="ACTIVE">ACTIVE</option>
                                <option value="COMPLETED">COMPLETED</option>
                                <option value="ARCHIVED">ARCHIVED</option>
                              </select>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={batchPg.page}
                  totalPages={batchPg.totalPages}
                  totalItems={batchPg.totalItems}
                  pageSize={batchPg.pageSize}
                  pageSizeOptions={[6, 12, 24]}
                  onPageChange={batchPg.setPage}
                  onPageSizeChange={batchPg.setPageSize}
                  itemLabel="cohorts"
                  idPrefix="batches-pg"
                />
              </div>
            )}

            {/* Create Batch Dialog */}
            <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
              <Dialog.Portal>
                <Dialog.Overlay className={cms.dialogOverlay} />
                <Dialog.Content className={cms.dialogContent}>
                  <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
                    <Dialog.Title style={{ margin: 0, fontSize: '1.3rem' }}>
                      Create Cohort Batch
                    </Dialog.Title>
                    <Dialog.Close asChild>
                      <button type="button" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}>
                        <X size={15} />
                      </button>
                    </Dialog.Close>
                  </div>

                  <form onSubmit={handleCreateBatch}>
                    <div className={cms.field}>
                      <label htmlFor="nb-course">Programme</label>
                      <select
                        id="nb-course"
                        value={courseId}
                        onChange={(e) => setCourseId(e.target.value)}
                        required
                      >
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={cms.gridTwo}>
                      <div className={cms.field}>
                        <label htmlFor="nb-name">Batch name</label>
                        <input
                          id="nb-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="February 2027 Morning Cohort"
                          required
                        />
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="nb-code">Batch code</label>
                        <input
                          id="nb-code"
                          type="text"
                          value={code}
                          onChange={(e) => setCode(e.target.value)}
                          placeholder="PET-FEB27"
                          required
                        />
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="nb-start">Start date &amp; time</label>
                        <DatePicker
                          id="nb-start"
                          withTime
                          value={startDate}
                          onChange={setStartDate}
                          placeholder="Select start date & time"
                          required
                        />
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="nb-end">End date (optional)</label>
                        <DatePicker
                          id="nb-end"
                          withTime
                          value={endDate}
                          onChange={setEndDate}
                          placeholder="Select end date & time"
                        />
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="nb-cap">Max seats (optional)</label>
                        <input
                          id="nb-cap"
                          type="number"
                          min="1"
                          value={maxStudents}
                          onChange={(e) => setMaxStudents(e.target.value)}
                        />
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="nb-status">Initial status</label>
                        <select
                          id="nb-status"
                          value={batchStatus}
                          onChange={(e) => setBatchStatus(e.target.value)}
                        >
                          <option value="UPCOMING">UPCOMING</option>
                          <option value="ACTIVE">ACTIVE</option>
                        </select>
                      </div>
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="nb-sched">Weekly live timing note</label>
                      <input
                        id="nb-sched"
                        type="text"
                        value={scheduleNote}
                        onChange={(e) => setScheduleNote(e.target.value)}
                        placeholder="Tue & Fri · 19:30 IST live chart clinic"
                      />
                    </div>
                    <button type="submit" className={`${cms.btn} ${cms.btnPrimary}`} disabled={submitting}>
                      {submitting ? 'Creating…' : 'Create Batch'}
                    </button>
                  </form>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>

            {/* Schedule Live Class for Batch */}
            <Dialog.Root open={Boolean(liveBatch)} onOpenChange={(o) => !o && setLiveBatch(null)}>
              <Dialog.Portal>
                <Dialog.Overlay className={cms.dialogOverlay} />
                <Dialog.Content className={cms.dialogContent}>
                  <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
                    <Dialog.Title style={{ margin: 0, fontSize: '1.25rem' }}>
                      Schedule Live Class — {liveBatch?.code}
                    </Dialog.Title>
                    <Dialog.Close asChild>
                      <button type="button" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}>
                        <X size={15} />
                      </button>
                    </Dialog.Close>
                  </div>
                  <form onSubmit={handleScheduleBatchSession}>
                    <div className={cms.field}>
                      <label htmlFor="bl-title">Session title</label>
                      <input
                        id="bl-title"
                        type="text"
                        value={liveTitle}
                        onChange={(e) => setLiveTitle(e.target.value)}
                        placeholder="Week 1 Live Candlestick Drill"
                        required
                      />
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="bl-agenda">Agenda</label>
                      <textarea
                        id="bl-agenda"
                        rows={2}
                        value={liveAgenda}
                        onChange={(e) => setLiveAgenda(e.target.value)}
                        required
                      />
                    </div>
                    <div className={cms.gridTwo}>
                      <div className={cms.field}>
                        <label htmlFor="bl-platform">Platform</label>
                        <select
                          id="bl-platform"
                          value={livePlatform}
                          onChange={(e) => setLivePlatform(e.target.value)}
                        >
                          <option value="GOOGLE_MEET">Google Meet</option>
                          <option value="ZOOM">Zoom</option>
                        </select>
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="bl-dur">Duration (min)</label>
                        <input
                          id="bl-dur"
                          type="number"
                          min="10"
                          max="480"
                          value={liveDuration}
                          onChange={(e) => setLiveDuration(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="bl-url">Meeting URL</label>
                      <input
                        id="bl-url"
                        type="url"
                        value={liveUrl}
                        onChange={(e) => setLiveUrl(e.target.value)}
                        placeholder="https://meet.google.com/abc-defg-hij"
                        required
                      />
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="bl-starts">Starts at</label>
                      <DatePicker
                        id="bl-starts"
                        withTime
                        value={liveStartsAt}
                        onChange={setLiveStartsAt}
                        placeholder="Select class date & time"
                        required
                      />
                    </div>
                    <button type="submit" className={`${cms.btn} ${cms.btnPrimary}`} disabled={submitting}>
                      {submitting ? 'Scheduling…' : 'Schedule Batch Live Class'}
                    </button>
                  </form>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </>
        )}
    </div>
  );
}
