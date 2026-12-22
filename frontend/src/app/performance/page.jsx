'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import TopBar from '../../components/TopBar';
import LoopBar from '../../components/LoopBar';
import Footer from '../../components/Footer';
import { DashboardSkeleton } from '../../components/Skeleton';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache } from '../../lib/api-client';
import ui from '../../styles/ui.module.css';

/**
 * 7-Competency Student Performance Report (/performance).
 * Never ranks students by financial profit.
 */
export default function PerformanceReportPage() {
  const { user, loading } = useAuth();
  const [report, setReport] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user) {
      if (!loading) setFetching(false);
      return;
    }
    let active = true;
    const cached = peekApiCache('/performance');
    if (cached) {
      setReport(cached);
      setFetching(false);
    } else {
      setFetching(true);
    }
    apiRequest('/performance')
      .then((res) => {
        if (active) setReport(res);
      })
      .catch((err) => {
        if (active && !cached) setErrorMsg(err.message || 'Could not load performance report.');
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [user, loading]);

  return (
    <>
      <TopBar />
      <LoopBar
        activeStep="improve"
        statusSummary={{
          improve: report ? `${report.summary.lessonCompletionPct}% lessons` : '7-skill mastery',
        }}
      />

      <main
        id="main-content"
        className={ui.wideShell}
        style={{ paddingBottom: '56px' }}
        data-page-loading={loading || fetching ? 'true' : undefined}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '14px', flexWrap: 'wrap', marginBottom: '18px' }}>
          <div>
            <h1 style={{ fontSize: '2.1rem', marginBottom: '4px' }}>Performance &amp; Mastery</h1>
            <p className={ui.muted} style={{ marginBottom: 0 }}>
              Skill readiness across fundamentals, technical analysis, chart reading, risk
              management, trade planning, psychology, and trade review.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link href="/practice" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
              Practice Lab
            </Link>
            <Link href="/journal" className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}>
              Trading Journal
            </Link>
          </div>
        </div>

        {loading || fetching ? (
          <DashboardSkeleton panels={2} />
        ) : !user ? (
          <div className={ui.cardBox}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '8px' }}>Sign in required</h2>
            <p className={ui.muted}>Sign in to inspect your personal competency breakdown.</p>
            <Link href="/login" className={`${ui.btn} ${ui.btnPrimary}`}>
              Sign in
            </Link>
          </div>
        ) : errorMsg ? (
          <div className={ui.errorBox} role="alert">
            {errorMsg}
          </div>
        ) : report ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className={ui.noticeBox} role="note">
              {report.policyNotice}
            </div>

            <section
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '12px',
              }}
            >
              <div className={ui.cardBox}>
                <span className={ui.muted} style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Lessons completed
                </span>
                <div className="tabular" style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                  {report.summary.lessonCompletionPct}%
                </div>
                <span className={ui.muted} style={{ fontSize: '0.78rem' }}>
                  {report.summary.completedLessons}/{report.summary.totalLessons} lessons
                </span>
              </div>
              <div className={ui.cardBox}>
                <span className={ui.muted} style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Assignments / Quizzes
                </span>
                <div className="tabular" style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                  {report.summary.avgAssignmentPct ?? '—'}% / {report.summary.avgQuizPct ?? '—'}%
                </div>
                <span className={ui.muted} style={{ fontSize: '0.78rem' }}>
                  Educator rubrics &amp; timed tests
                </span>
              </div>
              <div className={ui.cardBox}>
                <span className={ui.muted} style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Practice Lab &amp; Attendance
                </span>
                <div className="tabular" style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                  {report.summary.avgPracticePct ?? '—'}% / {report.summary.attendancePct ?? '—'}%
                </div>
                <span className={ui.muted} style={{ fontSize: '0.78rem' }}>
                  30d+ charts &amp; live classes
                </span>
              </div>
              <div className={ui.cardBox}>
                <span className={ui.muted} style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Journal consistency
                </span>
                <div className="tabular" style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                  {report.summary.journalClosedWithLessons}/{report.summary.journalTotal}
                </div>
                <span className={ui.muted} style={{ fontSize: '0.78rem' }}>
                  Avg planned R:R {report.summary.avgPlannedRR ? `1:${report.summary.avgPlannedRR}` : '—'}
                </span>
              </div>
            </section>

            <section className={ui.cardBox}>
              <h2 style={{ fontSize: '1.25rem', marginBottom: '14px' }}>
                7 Core Trading Competencies
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {report.competencies.map((comp) => (
                  <div key={comp.key}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', gap: '10px', flexWrap: 'wrap' }}>
                      <strong>{comp.label}</strong>
                      <span className="tabular">
                        <strong>{comp.scorePct}%</strong>{' '}
                        <span className={ui.muted} style={{ fontSize: '0.82rem' }}>
                          ({comp.evidence})
                        </span>
                      </span>
                    </div>
                    <div
                      style={{
                        height: '10px',
                        width: '100%',
                        backgroundColor: 'var(--color-surface-container)',
                        borderRadius: 'var(--radius-full)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${comp.scorePct}%`,
                          height: '100%',
                          backgroundColor:
                            comp.scorePct >= 70 ? 'var(--color-primary)' : 'var(--color-accent)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : null}
      </main>
      <Footer />
    </>
  );
}
