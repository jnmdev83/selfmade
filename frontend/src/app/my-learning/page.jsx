'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Calendar, Certificate, ClipboardText, PlayCircle } from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import LoopBar from '../../components/LoopBar';
import Footer from '../../components/Footer';
import { DashboardSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache } from '../../lib/api-client';
import ui from '../../styles/ui.module.css';
import learn from './page.module.css';

/**
 * Practice Desk Student Study Home (/my-learning) displaying ordered study agenda,
 * enrolled courses, upcoming live classes, due assignments, Rani-pink educator feedback,
 * and earned completion certificates.
 */
export default function MyLearningPage() {
  const { user, loading } = useAuth();
  const [homeData, setHomeData] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user) {
      if (!loading) setFetching(false);
      return;
    }
    let active = true;
    async function load() {
      const cached = peekApiCache('/learning/home');
      if (cached) {
        setHomeData(cached);
        setFetching(false);
      } else {
        setFetching(true);
      }
      setErrorMsg('');
      try {
        const res = await apiRequest('/learning/home');
        if (active) setHomeData(res);
      } catch (err) {
        if (active && !cached) setErrorMsg(err.message || 'Could not load your study desk.');
      } finally {
        if (active) setFetching(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user, loading]);

  const courses = homeData?.courses || [];
  const upcomingSessions = homeData?.upcomingSessions || [];
  const pendingAssignments = homeData?.pendingAssignments || [];
  const recentFeedback = homeData?.recentFeedback || [];
  const certificates = homeData?.certificates || [];

  const coursesPg = usePagination(courses, { initialPageSize: 5 });
  const feedbackPg = usePagination(recentFeedback, { initialPageSize: 4 });
  const certsPg = usePagination(certificates, { initialPageSize: 4 });
  const unreadNotifications = homeData?.unreadNotifications || 0;

  const primaryCourse = courses[0] || null;
  const primaryResumeHref = primaryCourse?.progress?.resumeLessonId
    ? `/learn/${primaryCourse.course.slug}?lesson=${primaryCourse.progress.resumeLessonId}`
    : primaryCourse
    ? `/learn/${primaryCourse.course.slug}`
    : '/programmes';

  return (
    <>
      <TopBar />
      <LoopBar
        activeStep="learn"
        statusSummary={{
          learn: `${courses.length} ${courses.length === 1 ? 'programme' : 'programmes'}`,
          practise: `${pendingAssignments.length} due`,
          review: `${recentFeedback.length} feedback`,
          improve: `${certificates.length} cert(s)`,
        }}
      />

      <main
        id="main-content"
        className={learn.mainSection}
        data-page-loading={loading || fetching ? 'true' : undefined}
      >
        <div className={learn.header}>
          <div>
            <h1 className={learn.title}>My Study Desk</h1>
            <p className={ui.muted} style={{ marginBottom: 0 }}>
              An ordered agenda across lessons, live classes, rubric assignments, and feedback.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link href="/practice" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
              Practice Lab
            </Link>
            <Link href="/journal" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
              Trading Journal
            </Link>
            <Link href="/performance" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
              Performance
            </Link>
            <Link href="/mentorship" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
              Mentorship
            </Link>
            <Link href="/notifications" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
              <Bell size={16} aria-hidden="true" />
              <span>Inbox ({unreadNotifications})</span>
            </Link>
            <Link href="/programmes" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
              Programmes
            </Link>
          </div>
        </div>

        {loading || fetching ? (
          <DashboardSkeleton panels={2} />
        ) : !user ? (
          <div className={ui.cardBox}>
            <h2 style={{ fontSize: '1.3rem', marginBottom: '8px' }}>Sign in to view your study desk</h2>
            <p className={ui.muted}>
              Your enrolled programmes, live classes, assignment submissions, and certificates live here.
            </p>
            <Link href="/login" className={`${ui.btn} ${ui.btnPrimary}`}>
              Sign in
            </Link>
          </div>
        ) : errorMsg ? (
          <div className={ui.errorBox} role="alert">
            {errorMsg}
          </div>
        ) : courses.length === 0 ? (
          <div className={ui.cardBox}>
            <h2 style={{ fontSize: '1.3rem', marginBottom: '8px' }}>No active enrolments yet</h2>
            <p className={ui.muted}>
              Enrol in our free NSE Candlesticks starter course or Practical Equity Trading to begin.
            </p>
            <Link href="/programmes" className={`${ui.btn} ${ui.btnPrimary}`}>
              Explore Programmes
            </Link>
          </div>
        ) : (
          <div className={learn.agendaGrid}>
            {/* Left Ordered Agenda */}
            <div className={learn.leftStack}>
              {primaryCourse && (
                <section className={learn.nextUpCard} aria-label="Next action">
                  <span className={learn.kicker}>NEXT ON YOUR DESK</span>
                  <h2 style={{ fontSize: '1.35rem', marginBottom: '6px' }}>
                    {primaryCourse.progress.resumeLessonTitle
                      ? `Finish lesson: ${primaryCourse.progress.resumeLessonTitle}`
                      : `Open ${primaryCourse.course.title}`}
                  </h2>
                  <p className={ui.muted} style={{ marginBottom: '14px' }}>
                    {primaryCourse.course.title} · {primaryCourse.progress.completedLessons}/
                    {primaryCourse.progress.totalLessons} lessons completed (
                    {primaryCourse.progress.completionPct}%)
                  </p>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <Link href={primaryResumeHref} className={`${ui.btn} ${ui.btnPrimary}`}>
                      <PlayCircle size={18} weight="fill" aria-hidden="true" />
                      <span>Continue lesson</span>
                    </Link>
                    {pendingAssignments[0] && (
                      <Link
                        href={`/learn/${pendingAssignments[0].courseSlug}?tab=assignments`}
                        className={`${ui.btn} ${ui.btnSecondary}`}
                      >
                        Then: {pendingAssignments[0].title}
                      </Link>
                    )}
                  </div>
                </section>
              )}

              {/* Enrolled Courses */}
              <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <h2 style={{ fontSize: '1.25rem' }}>Enrolled programmes</h2>
                {coursesPg.pageItems.map((item) => {
                  const resumeHref = item.progress.resumeLessonId
                    ? `/learn/${item.course.slug}?lesson=${item.progress.resumeLessonId}`
                    : `/learn/${item.course.slug}`;
                  return (
                    <article key={item.enrolmentId} className={learn.courseRow}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                          <span className={`${ui.badge} ${ui.badgeSuccess}`}>{item.course.level}</span>
                          <span className={`${ui.badge} ${ui.badgeOutline}`}>{item.course.style}</span>
                          {item.completedAt && (
                            <span className={`${ui.badge} ${ui.badgeBestseller}`}>Completed</span>
                          )}
                        </div>
                        <h3 className={learn.courseTitle}>
                          <Link href={resumeHref}>{item.course.title}</Link>
                        </h3>
                        <p className={ui.muted} style={{ marginBottom: '4px', fontSize: '0.86rem' }}>
                          Educator: {item.course.educatorName}
                          {item.batch ? ` · Cohort: ${item.batch.name} (${item.batch.code})` : ''}
                        </p>
                        <div className={learn.progressTrack} aria-hidden="true">
                          <div
                            className={learn.progressFill}
                            style={{ width: `${item.progress.completionPct}%` }}
                          />
                        </div>
                        <span className={`${ui.muted} tabular`} style={{ fontSize: '0.8rem' }}>
                          {item.progress.completedLessons} of {item.progress.totalLessons} lessons (
                          {item.progress.completionPct}%)
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
                        <Link href={resumeHref} className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}>
                          Open Classroom
                        </Link>
                        <Link
                          href={`/learn/${item.course.slug}?tab=quizzes`}
                          className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                        >
                          Quizzes &amp; Cert
                        </Link>
                      </div>
                    </article>
                  );
                })}
                <Pagination
                  page={coursesPg.page}
                  totalPages={coursesPg.totalPages}
                  totalItems={coursesPg.totalItems}
                  pageSize={coursesPg.pageSize}
                  pageSizeOptions={[5, 10, 20]}
                  onPageChange={coursesPg.setPage}
                  onPageSizeChange={coursesPg.setPageSize}
                  itemLabel="programmes"
                  idPrefix="ml-courses-pg"
                  standalone
                />
              </section>

              {/* Educator Rani-pink Margin Feedback */}
              {recentFeedback.length > 0 && (
                <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h2 style={{ fontSize: '1.25rem' }}>Recent educator margin notes</h2>
                  {feedbackPg.pageItems.map((fb) => (
                    <article key={fb.id} className={learn.feedbackMargin}>
                      <span className={learn.feedbackLabel}>
                        EDUCATOR NOTE · {fb.graderName} · {fb.totalMarks}/{fb.maxMarks}
                        {fb.resubmitRequested ? ' · Resubmission requested' : ''}
                      </span>
                      <strong style={{ display: 'block', marginBottom: '4px', fontSize: '0.95rem' }}>
                        {fb.assignmentTitle} ({fb.courseTitle})
                      </strong>
                      <p style={{ marginBottom: '8px', fontSize: '0.9rem' }}>{fb.marginFeedback}</p>
                      <Link
                        href={`/learn/${fb.courseSlug}?tab=assignments`}
                        style={{ color: 'var(--color-rani)', fontWeight: 700, fontSize: '0.84rem' }}
                      >
                        Inspect full 5×20 rubric →
                      </Link>
                    </article>
                  ))}
                  <Pagination
                    page={feedbackPg.page}
                    totalPages={feedbackPg.totalPages}
                    totalItems={feedbackPg.totalItems}
                    pageSize={feedbackPg.pageSize}
                    onPageChange={feedbackPg.setPage}
                    itemLabel="notes"
                    idPrefix="ml-feedback-pg"
                    standalone
                  />
                </section>
              )}
            </div>

            {/* Right Column: Due This Week & Certificates */}
            <aside className={learn.rightStack}>
              <section className={learn.dueBox}>
                <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>Due &amp; upcoming</h2>

                {upcomingSessions.length === 0 && pendingAssignments.length === 0 ? (
                  <p className={ui.muted} style={{ marginBottom: 0 }}>
                    No pending assignments or upcoming live classes right now.
                  </p>
                ) : (
                  <>
                    {upcomingSessions.map((sess) => (
                      <div key={sess.id} className={learn.dueItem}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                          <Calendar size={15} color="var(--color-primary)" aria-hidden="true" />
                          <strong style={{ fontSize: '0.9rem' }}>{sess.title}</strong>
                        </div>
                        <div className={ui.muted} style={{ fontSize: '0.82rem', marginBottom: '4px' }}>
                          {sess.course.title} · {new Date(sess.startsAt).toLocaleString('en-IN')}
                        </div>
                        <Link
                          href={`/learn/${sess.course.slug}?tab=live`}
                          style={{ fontSize: '0.82rem', fontWeight: 700 }}
                        >
                          Open live class details →
                        </Link>
                      </div>
                    ))}

                    {pendingAssignments.map((asg) => (
                      <div key={asg.id} className={learn.dueItem}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                          <ClipboardText size={15} color="var(--color-primary)" aria-hidden="true" />
                          <strong style={{ fontSize: '0.9rem' }}>{asg.title}</strong>
                        </div>
                        <div className={ui.muted} style={{ fontSize: '0.82rem', marginBottom: '4px' }}>
                          {asg.courseTitle} · {asg.submissionStatus}
                          {asg.dueAt ? ` · Due ${new Date(asg.dueAt).toLocaleDateString('en-IN')}` : ''}
                        </div>
                        <Link
                          href={`/learn/${asg.courseSlug}?tab=assignments`}
                          style={{ fontSize: '0.82rem', fontWeight: 700 }}
                        >
                          Submit work →
                        </Link>
                      </div>
                    ))}
                  </>
                )}
              </section>

              <section className={learn.dueBox}>
                <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>Completion certificates</h2>
                {certificates.length === 0 ? (
                  <p className={ui.muted} style={{ marginBottom: 0 }}>
                    Finish all lessons, quizzes, and graded assignments in a course to claim its
                    verifiable completion certificate.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {certsPg.pageItems.map((cert) => (
                      <div key={cert.id} className={learn.dueItem}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                          <Certificate size={16} color="var(--color-success)" aria-hidden="true" />
                          <strong style={{ fontSize: '0.92rem' }}>{cert.courseTitle}</strong>
                        </div>
                        <div className={ui.mono} style={{ fontSize: '0.76rem', color: 'var(--color-on-surface-variant)', marginBottom: '4px' }}>
                          {cert.certificateCode}
                        </div>
                        <Link
                          href={`/certificates/${cert.certificateCode}`}
                          style={{ fontSize: '0.82rem', fontWeight: 700 }}
                        >
                          View &amp; verify certificate →
                        </Link>
                      </div>
                    ))}
                    <Pagination
                      page={certsPg.page}
                      totalPages={certsPg.totalPages}
                      totalItems={certsPg.totalItems}
                      pageSize={certsPg.pageSize}
                      onPageChange={certsPg.setPage}
                      itemLabel="certificates"
                      idPrefix="ml-certs-pg"
                    />
                  </div>
                )}
              </section>
            </aside>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
