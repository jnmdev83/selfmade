'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import * as Tabs from '@radix-ui/react-tabs';
import * as Dialog from '@radix-ui/react-dialog';
import { FileText, X } from '@phosphor-icons/react';
import { PageHeaderSkeleton, TableSkeleton, TabsSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache, peekMemoryCache } from '../../lib/api-client';
import cms from '../../styles/cms.module.css';

/**
 * Quality Manager Audit Desk (/quality) for reviewing educator applications
 * and submitted courses end-to-end against /api/v1/quality/*.
 */
export default function QualityDeskPage() {
  const { user, loading } = useAuth();
  const roles = user?.roles || [];
  const isQuality = roles.includes('QUALITY_MANAGER') || roles.includes('ADMIN');

  const [appStatusFilter, setAppStatusFilter] = useState('');
  const [applications, setApplications] = useState(
    () => peekMemoryCache('/quality/educator-applications')?.applications || []
  );
  const [selectedApp, setSelectedApp] = useState(null);
  const [appNotes, setAppNotes] = useState('');

  const [courseStatusFilter, setCourseStatusFilter] = useState('');
  const [courses, setCourses] = useState(() => peekMemoryCache('/quality/courses')?.courses || []);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [courseNotes, setCourseNotes] = useState('');

  const [fetching, setFetching] = useState(
    () => !(peekMemoryCache('/quality/educator-applications') && peekMemoryCache('/quality/courses'))
  );
  const [hasLoaded, setHasLoaded] = useState(
    () => Boolean(peekMemoryCache('/quality/educator-applications') && peekMemoryCache('/quality/courses'))
  );
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const appsPg = usePagination(applications, { initialPageSize: 6, resetKey: appStatusFilter });
  const coursesPg = usePagination(courses, { initialPageSize: 6, resetKey: courseStatusFilter });

  const loadQueues = useCallback(async () => {
    const appQs = appStatusFilter ? `?status=${appStatusFilter}` : '';
    const courseQs = courseStatusFilter ? `?status=${courseStatusFilter}` : '';
    const appPath = `/quality/educator-applications${appQs}`;
    const coursePath = `/quality/courses${courseQs}`;
    const cachedApps = peekApiCache(appPath);
    const cachedCourses = peekApiCache(coursePath);
    if (cachedApps && cachedCourses) {
      setApplications(cachedApps.applications || []);
      setCourses(cachedCourses.courses || []);
      setFetching(false);
      setHasLoaded(true);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const [appRes, courseRes] = await Promise.all([
        apiRequest(appPath),
        apiRequest(coursePath),
      ]);
      setApplications(appRes.applications || []);
      setCourses(courseRes.courses || []);
      setHasLoaded(true);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load quality queues.');
    } finally {
      setFetching(false);
    }
  }, [appStatusFilter, courseStatusFilter]);

  useEffect(() => {
    if (user && isQuality) {
      loadQueues();
    } else if (!loading) {
      setFetching(false);
    }
  }, [user, isQuality, loading, loadQueues]);

  async function inspectApplication(id) {
    setErrorMsg('');
    try {
      const res = await apiRequest(`/quality/educator-applications/${id}`);
      setSelectedApp(res.application);
      setAppNotes('');
    } catch (err) {
      setErrorMsg(err.message || 'Could not open application.');
    }
  }

  async function submitApplicationDecision(decision) {
    if (!selectedApp) return;
    setSubmittingDecision(true);
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/quality/educator-applications/${selectedApp.id}/decision`, {
        method: 'POST',
        body: { decision, notes: appNotes.trim() || undefined },
      });
      setNotice(`Application marked ${decision}.`);
      setSelectedApp(null);
      await loadQueues();
    } catch (err) {
      setErrorMsg(err.message || 'Decision failed.');
    } finally {
      setSubmittingDecision(false);
    }
  }

  async function inspectCourse(id) {
    setErrorMsg('');
    try {
      const res = await apiRequest(`/quality/courses/${id}`);
      setSelectedCourse(res.course);
      setCourseNotes('');
    } catch (err) {
      setErrorMsg(err.message || 'Could not load course details.');
    }
  }

  async function submitCourseDecision(decision) {
    if (!selectedCourse) return;
    setSubmittingDecision(true);
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/quality/courses/${selectedCourse.id}/decision`, {
        method: 'POST',
        body: { decision, notes: courseNotes.trim() || undefined },
      });
      setNotice(`Course "${selectedCourse.title}" marked ${decision}.`);
      setSelectedCourse(null);
      await loadQueues();
    } catch (err) {
      setErrorMsg(err.message || 'Decision failed.');
    } finally {
      setSubmittingDecision(false);
    }
  }

  return (
    <div className={cms.container}>
        {loading || (fetching && !hasLoaded) ? (
          <div className={cms.stack}>
            <PageHeaderSkeleton withAction={false} />
            <TabsSkeleton count={2} />
            <TableSkeleton columns={5} rows={5} />
          </div>
        ) : !user || !isQuality ? (
          <div className={cms.cardBox}>
            <h1 className={cms.pageTitle}>Quality Manager access required</h1>
            <p className={cms.muted}>
              Sign in with a <code>QUALITY_MANAGER</code> or <code>ADMIN</code> account to audit
              educator applications and submitted courses.
            </p>
            <Link href="/" className={`${cms.btn} ${cms.btnPrimary}`}>
              Go to Studio Overview
            </Link>
          </div>
        ) : (
          <div className={cms.stack}>
            <div className={cms.pageHead}>
              <div>
                <h1 className={cms.pageTitle}>Quality Manager Audit Desk</h1>
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  Verify educator identities &amp; documents, audit curriculum compliance, and
                  publish reviewed courses.
                </p>
              </div>
            </div>

            {notice && (
              <div className={cms.noticeBox} role="status">
                {notice}
              </div>
            )}
            {errorMsg && (
              <div className={cms.errorBox} role="alert">
                {errorMsg}
              </div>
            )}

            <Tabs.Root defaultValue="educators">
              <Tabs.List className={cms.tabsList}>
                <Tabs.Trigger value="educators" className={cms.tabTrigger}>
                  Educator Applications ({applications.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="courses" className={cms.tabTrigger}>
                  Course Review Queue ({courses.length})
                </Tabs.Trigger>
              </Tabs.List>

              <Tabs.Content value="educators">
                <div className={cms.panel}>
                  <div className={cms.rowBetween} style={{ marginBottom: '14px' }}>
                    <h2 style={{ fontSize: '1.15rem' }}>Educator Verification Applications</h2>
                    <div style={{ minWidth: '210px' }}>
                      <select
                        aria-label="Filter applications by status"
                        value={appStatusFilter}
                        onChange={(e) => setAppStatusFilter(e.target.value)}
                        style={{
                          width: '100%',
                          minHeight: '38px',
                          padding: '6px 10px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--color-outline-variant)',
                        }}
                      >
                        <option value="">All statuses</option>
                        <option value="PENDING">PENDING</option>
                        <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                        <option value="CHANGES_REQUESTED">CHANGES_REQUESTED</option>
                        <option value="VERIFIED">VERIFIED</option>
                        <option value="REJECTED">REJECTED</option>
                        <option value="SUSPENDED">SUSPENDED</option>
                      </select>
                    </div>
                  </div>

                  <div className={cms.tableWrap}>
                    <table className={cms.table}>
                      <thead>
                        <tr>
                          <th>Applicant</th>
                          <th>Experience &amp; SEBI</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {appsPg.pageItems.map((app) => (
                          <tr key={app.id}>
                            <td>
                              <strong>{app.user?.profile?.fullName || app.user?.email}</strong>
                              <div className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                {app.user?.email} · {app.headline}
                              </div>
                            </td>
                            <td>
                              <div>{app.tradingExperienceYears} yrs</div>
                              <span className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                {app.sebiRegistered
                                  ? `SEBI: ${app.sebiRegistrationNo || 'Declared'}`
                                  : 'Educator only'}
                              </span>
                            </td>
                            <td>
                              <span
                                className={`${cms.badge} ${
                                  app.verificationStatus === 'VERIFIED'
                                    ? cms.badgeSuccess
                                    : app.verificationStatus === 'PENDING'
                                    ? cms.badgeWarn
                                    : cms.badgeOutline
                                }`}
                              >
                                {app.verificationStatus}
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                onClick={() => inspectApplication(app.id)}
                                className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                              >
                                Inspect &amp; Decide
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={appsPg.page}
                    totalPages={appsPg.totalPages}
                    totalItems={appsPg.totalItems}
                    pageSize={appsPg.pageSize}
                    pageSizeOptions={[6, 12, 24]}
                    onPageChange={appsPg.setPage}
                    onPageSizeChange={appsPg.setPageSize}
                    itemLabel="applications"
                    idPrefix="quality-apps-pg"
                  />
                </div>
              </Tabs.Content>

              <Tabs.Content value="courses">
                <div className={cms.panel}>
                  <div className={cms.rowBetween} style={{ marginBottom: '14px' }}>
                    <h2 style={{ fontSize: '1.15rem' }}>Submitted &amp; Audited Courses</h2>
                    <div style={{ minWidth: '210px' }}>
                      <select
                        aria-label="Filter courses by status"
                        value={courseStatusFilter}
                        onChange={(e) => setCourseStatusFilter(e.target.value)}
                        style={{
                          width: '100%',
                          minHeight: '38px',
                          padding: '6px 10px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--color-outline-variant)',
                        }}
                      >
                        <option value="">All review states</option>
                        <option value="SUBMITTED">SUBMITTED</option>
                        <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                        <option value="CHANGES_REQUESTED">CHANGES_REQUESTED</option>
                        <option value="APPROVED">APPROVED</option>
                        <option value="PUBLISHED">PUBLISHED</option>
                        <option value="SUSPENDED">SUSPENDED</option>
                      </select>
                    </div>
                  </div>

                  <div className={cms.tableWrap}>
                    <table className={cms.table}>
                      <thead>
                        <tr>
                          <th>Course</th>
                          <th>Author</th>
                          <th>Modules</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {coursesPg.pageItems.map((course) => (
                          <tr key={course.id}>
                            <td>
                              <strong>{course.title}</strong>
                              <div className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                {course.category?.name} · {course.level} · {course.priceInr === 0 ? 'Free' : `₹${Number(course.priceInr).toLocaleString('en-IN')}`}
                              </div>
                            </td>
                            <td>{course.educator?.profile?.fullName || course.educator?.email}</td>
                            <td className="tabular">{course.modules?.length || 0}</td>
                            <td>
                              <span
                                className={`${cms.badge} ${
                                  course.status === 'PUBLISHED'
                                    ? cms.badgeSuccess
                                    : course.status === 'SUBMITTED'
                                    ? cms.badgeWarn
                                    : cms.badgeOutline
                                }`}
                              >
                                {course.status}
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                onClick={() => inspectCourse(course.id)}
                                className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                              >
                                Audit Course
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={coursesPg.page}
                    totalPages={coursesPg.totalPages}
                    totalItems={coursesPg.totalItems}
                    pageSize={coursesPg.pageSize}
                    pageSizeOptions={[6, 12, 24]}
                    onPageChange={coursesPg.setPage}
                    onPageSizeChange={coursesPg.setPageSize}
                    itemLabel="courses"
                    idPrefix="quality-courses-pg"
                  />
                </div>
              </Tabs.Content>
            </Tabs.Root>

            {/* Educator Application Modal */}
            <Dialog.Root
              open={Boolean(selectedApp)}
              onOpenChange={(open) => {
                if (!open) setSelectedApp(null);
              }}
            >
              <Dialog.Portal>
                <Dialog.Overlay className={cms.dialogOverlay} />
                <Dialog.Content className={cms.dialogContent}>
                  {selectedApp && (
                    <>
                      <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
                        <Dialog.Title asChild>
                          <h2 style={{ fontSize: '1.25rem' }}>
                            {selectedApp.user?.profile?.fullName || selectedApp.user?.email}
                          </h2>
                        </Dialog.Title>
                        <Dialog.Close asChild>
                          <button
                            type="button"
                            aria-label="Close"
                            style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                          >
                            <X size={18} />
                          </button>
                        </Dialog.Close>
                      </div>

                      <div className={cms.stack} style={{ gap: '10px', marginBottom: '16px', fontSize: '0.9rem' }}>
                        <div>
                          <strong>Headline:</strong> {selectedApp.headline}
                        </div>
                        <div>
                          <strong>Biography:</strong> {selectedApp.biography}
                        </div>
                        <div>
                          <strong>Method:</strong> {selectedApp.methodSummary}
                        </div>
                        <div>
                          <strong>Specialisations:</strong>{' '}
                          {(selectedApp.specialisations || []).join(', ')}
                        </div>
                        {selectedApp.education?.length > 0 && (
                          <div>
                            <strong>Education:</strong>{' '}
                            {selectedApp.education.join(', ')}
                          </div>
                        )}
                        {selectedApp.certifications?.length > 0 && (
                          <div>
                            <strong>Certifications:</strong>{' '}
                            {selectedApp.certifications.join(', ')}
                          </div>
                        )}
                        {selectedApp.teachingExperience && (
                          <div>
                            <strong>Teaching experience:</strong>{' '}
                            {selectedApp.teachingExperience}
                          </div>
                        )}
                        <div>
                          <strong>SEBI:</strong>{' '}
                          {selectedApp.sebiRegistered
                            ? `Registered (${selectedApp.sebiRegistrationNo})`
                            : 'Educator only'}
                        </div>

                        {selectedApp.documentLinks?.length > 0 && (
                          <div>
                            <strong style={{ display: 'block', marginBottom: '4px' }}>
                              Uploaded verification documents:
                            </strong>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                              {selectedApp.documentLinks.map((doc) => (
                                <a
                                  key={doc.key}
                                  href={doc.downloadUrl || '#'}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                >
                                  <FileText size={14} />
                                  <span>{doc.key.split('/').pop()}</span>
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className={cms.field}>
                        <label htmlFor="qm-app-notes">
                          Reviewer notes (required for Changes Requested / Rejected / Suspended)
                        </label>
                        <textarea
                          id="qm-app-notes"
                          rows={3}
                          value={appNotes}
                          onChange={(e) => setAppNotes(e.target.value)}
                        />
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        <button
                          type="button"
                          disabled={submittingDecision}
                          onClick={() => submitApplicationDecision('VERIFIED')}
                          className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                        >
                          Verify &amp; Grant EDUCATOR
                        </button>
                        <button
                          type="button"
                          disabled={submittingDecision}
                          onClick={() => submitApplicationDecision('UNDER_REVIEW')}
                          className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                        >
                          Mark Under Review
                        </button>
                        <button
                          type="button"
                          disabled={submittingDecision}
                          onClick={() => submitApplicationDecision('CHANGES_REQUESTED')}
                          className={`${cms.btn} ${cms.btnAccent} ${cms.btnSm}`}
                        >
                          Request Changes
                        </button>
                        <button
                          type="button"
                          disabled={submittingDecision}
                          onClick={() => submitApplicationDecision('REJECTED')}
                          className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                        >
                          Reject
                        </button>
                      </div>
                    </>
                  )}
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>

            {/* Course Audit Modal */}
            <Dialog.Root
              open={Boolean(selectedCourse)}
              onOpenChange={(open) => {
                if (!open) setSelectedCourse(null);
              }}
            >
              <Dialog.Portal>
                <Dialog.Overlay className={cms.dialogOverlay} />
                <Dialog.Content className={cms.dialogContent}>
                  {selectedCourse && (
                    <>
                      <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
                        <Dialog.Title asChild>
                          <h2 style={{ fontSize: '1.25rem' }}>{selectedCourse.title}</h2>
                        </Dialog.Title>
                        <Dialog.Close asChild>
                          <button
                            type="button"
                            aria-label="Close"
                            style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                          >
                            <X size={18} />
                          </button>
                        </Dialog.Close>
                      </div>

                      <div className={cms.stack} style={{ gap: '8px', marginBottom: '16px', fontSize: '0.9rem' }}>
                        <div>
                          <strong>Educator:</strong>{' '}
                          {selectedCourse.educator?.profile?.fullName ||
                            selectedCourse.educator?.email}
                        </div>
                        <div>
                          <strong>Description:</strong> {selectedCourse.description}
                        </div>
                        <div>
                          <strong>Modules ({selectedCourse.modules?.length || 0}):</strong>
                          <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                            {(selectedCourse.modules || []).map((m) => (
                              <li key={m.id}>
                                <strong>{m.title}</strong> ({m.lessons?.length || 0} lessons)
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className={cms.field}>
                        <label htmlFor="qm-course-notes">
                          Audit notes (required for Changes Requested / Suspended)
                        </label>
                        <textarea
                          id="qm-course-notes"
                          rows={3}
                          value={courseNotes}
                          onChange={(e) => setCourseNotes(e.target.value)}
                        />
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        <button
                          type="button"
                          disabled={submittingDecision}
                          onClick={() => submitCourseDecision('PUBLISHED')}
                          className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                        >
                          Approve &amp; Publish
                        </button>
                        <button
                          type="button"
                          disabled={submittingDecision}
                          onClick={() => submitCourseDecision('UNDER_REVIEW')}
                          className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                        >
                          Under Review
                        </button>
                        <button
                          type="button"
                          disabled={submittingDecision}
                          onClick={() => submitCourseDecision('CHANGES_REQUESTED')}
                          className={`${cms.btn} ${cms.btnAccent} ${cms.btnSm}`}
                        >
                          Request Changes
                        </button>
                        <button
                          type="button"
                          disabled={submittingDecision}
                          onClick={() => submitCourseDecision('SUSPENDED')}
                          className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                        >
                          Suspend
                        </button>
                      </div>
                    </>
                  )}
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        )}
    </div>
  );
}
