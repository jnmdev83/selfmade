'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import * as Tabs from '@radix-ui/react-tabs';
import * as Checkbox from '@radix-ui/react-checkbox';
import {
  ArrowRight,
  ArrowSquareOut,
  CalendarCheck,
  Check,
  ClipboardText,
  Plus,
  UserCircleGear,
  UsersThree,
} from '@phosphor-icons/react';
import { DashboardSkeleton } from '../components/Skeleton';
import MobileCarousel from '../components/MobileCarousel';
import PasswordInput from '../components/PasswordInput';
import DatePicker from '../components/DatePicker';
import Pagination, { usePagination } from '../components/Pagination';
import { useAuth } from '../lib/auth-context';
import { apiRequest, peekApiCache, peekMemoryCache, setAccessToken } from '../lib/api-client';
import { createClient as createSupabaseBrowserClient } from '../lib/supabase/client';
import { isSupabaseConfigured, sanitizeNextPath } from '../lib/supabase/config';
import { prefetchCourseBuilderData } from '../lib/route-prefetch';
import cms from '../styles/cms.module.css';
import desk from './page.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';

function getInitials(name) {
  return (name || 'PD')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

/**
 * LearnNEarn Studio CMS Entry Auth & Role-Tailored Analytics Overview (/).
 */
function readNextCookie() {
  if (typeof document === 'undefined') return '/';
  const pair = document.cookie
    .split('; ')
    .find((row) => row.startsWith('pd_cms_next='));
  if (!pair) return '/';
  try {
    return sanitizeNextPath(decodeURIComponent(pair.slice('pd_cms_next='.length)), '/');
  } catch {
    return '/';
  }
}

function writeNextCookie(value) {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  if (!value || value === '/') {
    document.cookie = `pd_cms_next=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  } else {
    document.cookie = `pd_cms_next=${encodeURIComponent(value)}; Path=/; Max-Age=600; SameSite=Lax${secure}`;
  }
}

function StudioHomePageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading, login, refreshMe } = useAuth();

  const tabParam = (searchParams.get('tab') || searchParams.get('mode') || '').toLowerCase();
  const isSignupLink = tabParam === 'signup' || tabParam === 'register';
  const urlAuthTab = isSignupLink ? 'signup' : 'signin';
  const queryNext = searchParams.get('next');

  // Auth tab & clean redirect target (stored in short-lived cookie to keep URLs free of %2F)
  const [authTab, setAuthTab] = useState(urlAuthTab);
  const [nextTarget, setNextTarget] = useState(() =>
    queryNext ? sanitizeNextPath(queryNext, '/') : isSignupLink ? '/mentor-profile' : '/'
  );

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');

  // Signup form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regDob, setRegDob] = useState('');
  const [regLanguage, setRegLanguage] = useState('English');
  const [regPassword, setRegPassword] = useState('');
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [riskAccepted, setRiskAccepted] = useState(false);
  const [regSuccessEmail, setRegSuccessEmail] = useState('');

  // Studio overview data (hydrate immediately from in-memory cache on SPA switches)
  const [overview, setOverview] = useState(() => peekMemoryCache('/studio/overview'));
  const [educatorProfile, setEducatorProfile] = useState(
    () => peekMemoryCache('/educators/me/profile')?.educatorProfile || null
  );
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState('');
  const [overviewRetryTick, setOverviewRetryTick] = useState(0);

  const roles = user?.roles || [];
  const isAuthor = roles.includes('EDUCATOR') || roles.includes('ADMIN');
  const isQuality = roles.includes('QUALITY_MANAGER') || roles.includes('ADMIN');
  const isAdmin = roles.includes('ADMIN');
  const displayName = user?.profile?.fullName || user?.fullName || user?.email || '';

  const defaultViewTab = isAuthor ? 'educator' : isQuality ? 'quality' : 'educator';

  useEffect(() => {
    setAuthTab(urlAuthTab);
  }, [urlAuthTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (queryNext) {
      const safe = sanitizeNextPath(queryNext, '/');
      setNextTarget(safe);
      writeNextCookie(safe);
      // Strip ugly ?next=%2F... from the address bar while preserving ?tab=signup if present.
      const cleanUrl = isSignupLink ? '/?tab=signup' : '/';
      window.history.replaceState(null, '', cleanUrl);
      return;
    }
    const fromCookie = readNextCookie();
    if (fromCookie !== '/') {
      setNextTarget(fromCookie);
    } else if (isSignupLink) {
      setNextTarget('/mentor-profile');
      writeNextCookie('/mentor-profile');
    }
  }, [queryNext, isSignupLink]);

  useEffect(() => {
    if (!user || nextTarget === '/') return;
    writeNextCookie('');
    router.replace(nextTarget);
  }, [user, nextTarget, router]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    async function loadOverview() {
      const cachedOv = peekApiCache('/studio/overview');
      const cachedEp = peekApiCache('/educators/me/profile');
      if (cachedOv) {
        setOverview(cachedOv);
        if (cachedEp) setEducatorProfile(cachedEp.educatorProfile || null);
        setOverviewLoading(false);
      } else {
        setOverviewLoading(true);
      }
      setOverviewError('');
      try {
        const [ovRes, epRes] = await Promise.all([
          apiRequest('/studio/overview').catch((err) => {
            if (active) setOverviewError(err?.message || 'Unable to reach Studio API server.');
            return null;
          }),
          apiRequest('/educators/me/profile').catch(() => ({ educatorProfile: null })),
        ]);
        if (!active) return;
        if (ovRes) {
          setOverview(ovRes);
          setOverviewError('');
        }
        setEducatorProfile(epRes?.educatorProfile || null);
      } finally {
        if (active) setOverviewLoading(false);
      }
    }

    loadOverview();
    return () => {
      active = false;
    };
  }, [user, overviewRetryTick]);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError('');
    try {
      const account = await login(loginEmail, loginPassword);
      if (!account) {
        setAuthError(
          'Your Supabase account needs an 18+ DPDP profile first. Complete signup on the main LearnNEarn site.'
        );
        return;
      }
      if (nextTarget && nextTarget !== '/') {
        writeNextCookie('');
        router.push(nextTarget);
      }
    } catch (err) {
      setAuthError(err.message || 'Sign in failed.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError('');
    try {
      if (isSupabaseConfigured()) {
        if (!dpdpConsent || !riskAccepted) {
          setAuthError('Confirm both 18+ DPDP consent and the educational compliance policy.');
          return;
        }
        const supabase = createSupabaseBrowserClient();
        const nextParam = nextTarget || '/';
        const { data, error } = await supabase.auth.signUp({
          email: regEmail.trim(),
          password: regPassword,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextParam)}`,
            data: {
              full_name: regName.trim(),
              date_of_birth: regDob,
              preferred_language: regLanguage,
              dpdp_consent: true,
              risk_disclaimer_accepted: true,
            },
          },
        });
        if (error) {
          setAuthError(error.message || 'Registration failed.');
          return;
        }
        if (data.session?.access_token) {
          setAccessToken(data.session.access_token);
          await apiRequest('/auth/supabase/sync', {
            method: 'POST',
            body: {
              fullName: regName.trim(),
              dateOfBirth: regDob,
              preferredLanguage: regLanguage,
              dpdpConsent,
              riskDisclaimerAccepted: riskAccepted,
            },
          });
          await refreshMe();
          if (nextParam !== '/') {
            writeNextCookie('');
            router.push(nextParam);
          }
          return;
        }
        setRegSuccessEmail(regEmail.trim());
        return;
      }

      const res = await apiRequest('/auth/register', {
        method: 'POST',
        body: {
          fullName: regName,
          email: regEmail,
          dateOfBirth: regDob,
          preferredLanguage: regLanguage,
          password: regPassword,
          dpdpConsent,
          riskDisclaimerAccepted: riskAccepted,
        },
        skipAuthRefresh: true,
      });
      if (res.accessToken) {
        setAccessToken(res.accessToken);
        await refreshMe();
        const nextParam = nextTarget || '/';
        if (nextParam !== '/') {
          writeNextCookie('');
          router.push(nextParam);
        }
        return;
      }
      setRegSuccessEmail(res.user.email);
    } catch (err) {
      setAuthError(err.message || 'Registration failed.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  const ed = overview?.educatorOverview;
  const qu = overview?.qualityOverview;
  const ad = overview?.adminOverview;

  const edCoursesPg = usePagination(ed?.courses || [], { initialPageSize: 5 });
  const edBatchesPg = usePagination(ed?.batches || [], { initialPageSize: 5 });
  const edSessionsPg = usePagination(ed?.upcomingSessions || [], { initialPageSize: 5 });
  const quAppsPg = usePagination(qu?.recentApplications || [], { initialPageSize: 5 });
  const quCoursesPg = usePagination(qu?.recentCourses || [], { initialPageSize: 5 });
  const adTopCoursesPg = usePagination(ad?.topCourses || [], { initialPageSize: 6 });

  const changesRequestedCourses = (ed?.courses || []).filter(
    (c) => c.status === 'CHANGES_REQUESTED'
  );
  const availableTabs = [
    ...(ed ? [{ id: 'educator', label: 'Teaching & Cohorts' }] : []),
    ...(qu ? [{ id: 'quality', label: 'Quality & Audits' }] : []),
    ...(ad ? [{ id: 'admin', label: 'Platform Governance' }] : []),
  ];

  function renderEducatorView() {
    if (!ed) return null;
    const s = ed.summary;
    return (
      <>
        <MobileCarousel gridClassName={desk.kpiStrip} label="Key Metrics" slideWidth="86%">
          <div className={desk.kpiTile}>
            <span className={desk.kpiLabel}>Total enrolled learners</span>
            <span className={desk.kpiValue}>{s.totalEnrolled}</span>
            <span className={desk.kpiHint}>
              {s.inProgressCount} active · {s.notStartedCount} not started
            </span>
          </div>
          <div className={desk.kpiTile}>
            <span className={desk.kpiLabel}>Course completion rate</span>
            <span className={desk.kpiValue}>{s.completionRatePct}%</span>
            <span className={desk.kpiHint}>
              {s.completedCount} completed · {s.certificatesIssued} certificates
            </span>
          </div>
          <div className={`${desk.kpiTile} ${desk.kpiTileAccent}`}>
            <span className={desk.kpiLabel}>Cohorts &amp; live classes</span>
            <span className={desk.kpiValue}>{s.activeBatchesCount}</span>
            <span className={desk.kpiHint}>
              active batches · {s.upcomingLiveSessionsCount} upcoming sessions
            </span>
          </div>
          <div className={`${desk.kpiTile} ${s.pendingGradingCount > 0 ? desk.kpiTileAccent : ''}`}>
            <span className={desk.kpiLabel}>Grading &amp; earnings</span>
            <span className={desk.kpiValue}>{s.pendingGradingCount}</span>
            <span className={desk.kpiHint}>
              awaiting review · {formatInr(s.educatorNetInr)} net
            </span>
          </div>
        </MobileCarousel>

        <div className={desk.workspaceGrid}>
          <div className={desk.railStack}>
            <section className={desk.sectionPanel} aria-labelledby="course-analytics-heading">
              <div className={desk.panelHead}>
                <div>
                  <h2 id="course-analytics-heading" className={desk.panelTitle}>
                    Programme Enrolment &amp; Completion
                  </h2>
                  <span className={cms.muted} style={{ fontSize: '0.84rem' }}>
                    Live PostgreSQL enrolment headcount, lesson progress, and batch counts
                  </span>
                </div>
                <Link href="/students" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}>
                  <UsersThree size={15} aria-hidden="true" />
                  <span>Student Roster</span>
                </Link>
              </div>

              {ed.courses.length === 0 ? (
                <div>
                  <p className={cms.muted}>
                    No courses drafted yet. Create your first structured curriculum to track
                    enrolments and completions.
                  </p>
                  <Link href="/courses" className={`${cms.btn} ${cms.btnPrimary}`}>
                    Create Draft Programme
                  </Link>
                </div>
              ) : (
                <div className={cms.tableWrap}>
                  <table className={cms.table}>
                    <thead>
                      <tr>
                        <th>Programme</th>
                        <th>Enrolled</th>
                        <th>Completed</th>
                        <th>Avg progress</th>
                        <th>Batches</th>
                        <th>Grading</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {edCoursesPg.pageItems.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <Link
                              href={`/courses/${c.id}`}
                              onMouseEnter={() => prefetchCourseBuilderData(c.id)}
                              onFocus={() => prefetchCourseBuilderData(c.id)}
                              style={{ fontWeight: 700, display: 'block', marginBottom: '3px' }}
                            >
                              {c.title}
                            </Link>
                            <span
                              className={`${cms.badge} ${
                                c.status === 'PUBLISHED'
                                  ? cms.badgeSuccess
                                  : c.status === 'CHANGES_REQUESTED'
                                  ? cms.badgeWarn
                                  : cms.badgeOutline
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="tabular">
                            <strong>{c.enrolledCount}</strong>
                            <div className={cms.muted} style={{ fontSize: '0.75rem' }}>
                              {c.inProgressCount} learning
                            </div>
                          </td>
                          <td className="tabular">
                            <strong>{c.completedCount}</strong> ({c.completionRatePct}%)
                            <div className={cms.muted} style={{ fontSize: '0.75rem' }}>
                              {c.certificatesCount} certs
                            </div>
                          </td>
                          <td className="tabular">
                            <span className={desk.progressTrack} aria-hidden="true">
                              <span
                                className={desk.progressFill}
                                style={{ width: `${c.avgProgressPct}%`, display: 'block' }}
                              />
                            </span>
                            <span>{c.avgProgressPct}%</span>
                          </td>
                          <td className="tabular">{c.batchCount}</td>
                          <td className="tabular">{c.pendingGradingCount}</td>
                          <td>
                            <Link
                              href={`/courses/${c.id}`}
                              onMouseEnter={() => prefetchCourseBuilderData(c.id)}
                              onFocus={() => prefetchCourseBuilderData(c.id)}
                              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                            >
                              Builder
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Pagination
                page={edCoursesPg.page}
                totalPages={edCoursesPg.totalPages}
                totalItems={edCoursesPg.totalItems}
                pageSize={edCoursesPg.pageSize}
                pageSizeOptions={[5, 10, 20]}
                onPageChange={edCoursesPg.setPage}
                onPageSizeChange={edCoursesPg.setPageSize}
                itemLabel="programmes"
                idPrefix="ov-ed-courses-pg"
                standalone
              />
            </section>

            <section className={desk.sectionPanel} aria-labelledby="batches-overview-heading">
              <div className={desk.panelHead}>
                <div>
                  <h2 id="batches-overview-heading" className={desk.panelTitle}>
                    Batches &amp; Cohort Capacity
                  </h2>
                  <span className={cms.muted} style={{ fontSize: '0.84rem' }}>
                    Scheduled cohorts, enrolled seats, and completion across batches
                  </span>
                </div>
                <Link href="/batches" className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}>
                  <CalendarCheck size={15} aria-hidden="true" />
                  <span>Manage Batches</span>
                </Link>
              </div>

              {ed.batches.length === 0 ? (
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  No cohorts created yet. Open Batches &amp; Live from the left sidebar to launch
                  a scheduled cohort.
                </p>
              ) : (
                <div className={cms.stack} style={{ gap: '10px' }}>
                  {edBatchesPg.pageItems.map((b) => (
                    <div key={b.id} className={desk.batchRow}>
                      <div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '3px', flexWrap: 'wrap' }}>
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
                        <strong style={{ display: 'block', fontSize: '0.95rem' }}>{b.name}</strong>
                        <span className={cms.muted} style={{ fontSize: '0.8rem' }}>
                          {b.courseTitle} · Starts {new Date(b.startDate).toLocaleDateString('en-IN')}
                          {b.scheduleNote ? ` · ${b.scheduleNote}` : ''}
                        </span>
                      </div>

                      <div style={{ textAlign: 'right' }} className="tabular">
                        <strong style={{ display: 'block', fontSize: '0.92rem' }}>
                          {b.enrolledCount}
                          {b.maxStudents ? ` / ${b.maxStudents}` : ''} learners
                        </strong>
                        <span className={cms.muted} style={{ fontSize: '0.78rem' }}>
                          Avg {b.avgProgressPct}% · {b.completedCount} completed
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <Pagination
                page={edBatchesPg.page}
                totalPages={edBatchesPg.totalPages}
                totalItems={edBatchesPg.totalItems}
                pageSize={edBatchesPg.pageSize}
                pageSizeOptions={[5, 10, 20]}
                onPageChange={edBatchesPg.setPage}
                onPageSizeChange={edBatchesPg.setPageSize}
                itemLabel="batches"
                idPrefix="ov-ed-batches-pg"
                standalone
              />
            </section>
          </div>

          <aside className={desk.railStack}>
            <section className={desk.sectionPanel} aria-labelledby="upcoming-live-heading">
              <div className={desk.panelHead}>
                <h2 id="upcoming-live-heading" className={desk.panelTitle}>
                  Upcoming Live Classes
                </h2>
                <Link href="/batches" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}>
                  Schedule
                </Link>
              </div>
              {ed.upcomingSessions.length === 0 ? (
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  No upcoming Google Meet or Zoom classes scheduled.
                </p>
              ) : (
                <div>
                  {edSessionsPg.pageItems.map((sess) => (
                    <div key={sess.id} className={desk.ledgerRow}>
                      <div>
                        <strong style={{ display: 'block', fontSize: '0.88rem' }}>{sess.title}</strong>
                        <span className={cms.muted} style={{ fontSize: '0.78rem' }}>
                          {sess.courseTitle}
                          {sess.batch ? ` (${sess.batch.code})` : ''} ·{' '}
                          {new Date(sess.startsAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <span className={`${cms.badge} ${cms.badgeOutline} tabular`}>
                        {sess.attendeeCount} RSVP
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <Pagination
                page={edSessionsPg.page}
                totalPages={edSessionsPg.totalPages}
                totalItems={edSessionsPg.totalItems}
                pageSize={edSessionsPg.pageSize}
                pageSizeOptions={[5, 10, 20]}
                onPageChange={edSessionsPg.setPage}
                onPageSizeChange={edSessionsPg.setPageSize}
                itemLabel="sessions"
                idPrefix="ov-ed-sessions-pg"
                standalone
              />
            </section>

            <section className={desk.sectionPanel} aria-labelledby="mentor-card-heading">
              <div className={desk.panelHead}>
                <h2 id="mentor-card-heading" className={desk.panelTitle}>
                  Mentor Identity
                </h2>
                <span
                  className={`${cms.badge} ${
                    educatorProfile?.verificationStatus === 'VERIFIED'
                      ? cms.badgeSuccess
                      : educatorProfile?.verificationStatus === 'CHANGES_REQUESTED'
                      ? cms.badgeWarn
                      : cms.badgeOutline
                  }`}
                >
                  {educatorProfile?.verificationStatus || 'NOT APPLIED'}
                </span>
              </div>

              {!educatorProfile ? (
                <>
                  <p className={cms.muted}>
                    Complete your educator biography and KYC documents to earn the verified badge.
                  </p>
                  <Link href="/mentor-profile" className={`${cms.btn} ${cms.btnPrimary}`}>
                    Start Educator Application
                  </Link>
                </>
              ) : (
                <>
                  <div className={desk.mentorIdentityRow}>
                    <div className={desk.avatarSquare}>{getInitials(displayName)}</div>
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ display: 'block', fontSize: '0.96rem' }}>
                        {displayName}
                      </strong>
                      <span className={cms.muted} style={{ fontSize: '0.8rem' }}>
                        {educatorProfile.tradingExperienceYears} yrs experience ·{' '}
                        {(educatorProfile.languages || []).join(', ')}
                      </span>
                    </div>
                  </div>
                  <p style={{ fontSize: '0.86rem', lineHeight: 1.45, marginBottom: '8px' }}>
                    {educatorProfile.headline}
                  </p>
                  {educatorProfile.specialisations?.length > 0 && (
                    <div className={desk.specPills}>
                      {educatorProfile.specialisations.map((sp) => (
                        <span key={sp} className={desk.specPill}>
                          {sp}
                        </span>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    <Link
                      href="/mentor-profile"
                      className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                    >
                      Edit Profile &amp; KYC
                    </Link>
                    {educatorProfile.verificationStatus === 'VERIFIED' && (
                      <a
                        href={`${PUBLIC_WEB_URL}/educators/${educatorProfile.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                      >
                        <span>Public Page</span>
                        <ArrowSquareOut size={14} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </>
              )}
            </section>
          </aside>
        </div>
      </>
    );
  }

  function renderQualityView() {
    if (!qu) return null;
    const appsPending = qu.applications.pending + qu.applications.underReview;
    const coursesPending = qu.courses.submitted + qu.courses.underReview;
    return (
      <>
        <MobileCarousel gridClassName={desk.kpiStrip} label="Quality Metrics" slideWidth="86%">
          <div className={`${desk.kpiTile} ${appsPending > 0 ? desk.kpiTileAccent : ''}`}>
            <span className={desk.kpiLabel}>Educator KYC queue</span>
            <span className={desk.kpiValue}>{appsPending}</span>
            <span className={desk.kpiHint}>
              {qu.applications.changesRequested} changes requested
            </span>
          </div>
          <div className={desk.kpiTile}>
            <span className={desk.kpiLabel}>Verified mentors</span>
            <span className={desk.kpiValue}>{qu.applications.verified}</span>
            <span className={desk.kpiHint}>out of {qu.applications.total} applications</span>
          </div>
          <div className={`${desk.kpiTile} ${coursesPending > 0 ? desk.kpiTileAccent : ''}`}>
            <span className={desk.kpiLabel}>Programmes in audit</span>
            <span className={desk.kpiValue}>{coursesPending}</span>
            <span className={desk.kpiHint}>
              {qu.courses.changesRequested} revision requests
            </span>
          </div>
          <div className={desk.kpiTile}>
            <span className={desk.kpiLabel}>Published catalog</span>
            <span className={desk.kpiValue}>{qu.courses.published}</span>
            <span className={desk.kpiHint}>
              {qu.courses.draft} drafts · {qu.courses.suspended} suspended
            </span>
          </div>
        </MobileCarousel>

        <div className={cms.gridTwo}>
          <section className={desk.sectionPanel}>
            <div className={desk.panelHead}>
              <h2 className={desk.panelTitle}>Pending Educator Applications</h2>
              <Link href="/quality" className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}>
                Open Quality Queue
              </Link>
            </div>
            {qu.recentApplications.length === 0 ? (
              <p className={cms.muted} style={{ marginBottom: 0 }}>
                All educator applications have been reviewed.
              </p>
            ) : (
              <div>
                {quAppsPg.pageItems.map((app) => (
                  <div key={app.id} className={desk.ledgerRow}>
                    <div>
                      <strong style={{ display: 'block', fontSize: '0.9rem' }}>{app.fullName}</strong>
                      <span className={cms.muted} style={{ fontSize: '0.8rem' }}>
                        {app.tradingExperienceYears} yrs exp · {app.headline}
                      </span>
                    </div>
                    <span className={`${cms.badge} ${cms.badgeWarn}`}>
                      {app.verificationStatus}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <Pagination
              page={quAppsPg.page}
              totalPages={quAppsPg.totalPages}
              totalItems={quAppsPg.totalItems}
              pageSize={quAppsPg.pageSize}
              pageSizeOptions={[5, 10, 20]}
              onPageChange={quAppsPg.setPage}
              onPageSizeChange={quAppsPg.setPageSize}
              itemLabel="applications"
              idPrefix="ov-qu-apps-pg"
              standalone
            />
          </section>

          <section className={desk.sectionPanel}>
            <div className={desk.panelHead}>
              <h2 className={desk.panelTitle}>Submitted Courses Awaiting Review</h2>
              <Link href="/quality" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}>
                Audit Courses
              </Link>
            </div>
            {qu.recentCourses.length === 0 ? (
              <p className={cms.muted} style={{ marginBottom: 0 }}>
                No submitted courses currently waiting in audit queue.
              </p>
            ) : (
              <div>
                {quCoursesPg.pageItems.map((c) => (
                  <div key={c.id} className={desk.ledgerRow}>
                    <div>
                      <strong style={{ display: 'block', fontSize: '0.9rem' }}>{c.title}</strong>
                      <span className={cms.muted} style={{ fontSize: '0.8rem' }}>
                        By {c.educatorName} · {c.categoryName} · {c.format}
                      </span>
                    </div>
                    <span className={`${cms.badge} ${cms.badgeWarn}`}>{c.status}</span>
                  </div>
                ))}
              </div>
            )}
            <Pagination
              page={quCoursesPg.page}
              totalPages={quCoursesPg.totalPages}
              totalItems={quCoursesPg.totalItems}
              pageSize={quCoursesPg.pageSize}
              pageSizeOptions={[5, 10, 20]}
              onPageChange={quCoursesPg.setPage}
              onPageSizeChange={quCoursesPg.setPageSize}
              itemLabel="courses"
              idPrefix="ov-qu-courses-pg"
              standalone
            />
          </section>
        </div>
      </>
    );
  }

  function renderAdminView() {
    if (!ad) return null;
    return (
      <>
        <MobileCarousel gridClassName={desk.kpiStrip} label="Platform Metrics" slideWidth="86%">
          <div className={desk.kpiTile}>
            <span className={desk.kpiLabel}>Registered accounts</span>
            <span className={desk.kpiValue}>{ad.users.total}</span>
            <span className={desk.kpiHint}>
              {ad.users.students} students · {ad.users.educators} educators
            </span>
          </div>
          <div className={desk.kpiTile}>
            <span className={desk.kpiLabel}>Active &amp; completed enrolments</span>
            <span className={desk.kpiValue}>{ad.enrolments.active}</span>
            <span className={desk.kpiHint}>
              {ad.enrolments.completed} completed · {ad.enrolments.refunded} refunded
            </span>
          </div>
          <div className={`${desk.kpiTile} ${desk.kpiTileAccent}`}>
            <span className={desk.kpiLabel}>Gross platform revenue</span>
            <span className={desk.kpiValue}>{formatInr(ad.finance.grossRevenueInr)}</span>
            <span className={desk.kpiHint}>
              Fee {formatInr(ad.finance.platformFeeInr)} · Refunds{' '}
              {formatInr(ad.finance.refundedInr)}
            </span>
          </div>
          <div className={desk.kpiTile}>
            <span className={desk.kpiLabel}>Cohorts &amp; certificates</span>
            <span className={desk.kpiValue}>{ad.batches.active}</span>
            <span className={desk.kpiHint}>
              active batches · {ad.operations.certificatesIssued} certificates
            </span>
          </div>
        </MobileCarousel>

        <section className={desk.sectionPanel}>
          <div className={desk.panelHead}>
            <div>
              <h2 className={desk.panelTitle}>Platform Programme Performance</h2>
              <span className={cms.muted} style={{ fontSize: '0.84rem' }}>
                Enrolments, completion rates, batches, and certificates across all educators
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Link href="/admin" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}>
                Users &amp; Refunds
              </Link>
              <Link href="/students" className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}>
                All Students
              </Link>
            </div>
          </div>

          <div className={cms.tableWrap}>
            <table className={cms.table}>
              <thead>
                <tr>
                  <th>Programme</th>
                  <th>Educator</th>
                  <th>Status</th>
                  <th>Enrolled</th>
                  <th>Completion</th>
                  <th>Batches</th>
                  <th>Certificates</th>
                </tr>
              </thead>
              <tbody>
                {adTopCoursesPg.pageItems.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/courses/${c.id}`} style={{ fontWeight: 700 }}>
                        {c.title}
                      </Link>
                    </td>
                    <td>{c.educatorName}</td>
                    <td>
                      <span
                        className={`${cms.badge} ${
                          c.status === 'PUBLISHED' ? cms.badgeSuccess : cms.badgeOutline
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="tabular">{c.enrolledCount}</td>
                    <td className="tabular">
                      {c.completedCount} ({c.completionRatePct}%) · avg {c.avgProgressPct}%
                    </td>
                    <td className="tabular">{c.batchCount}</td>
                    <td className="tabular">{c.certificatesCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={adTopCoursesPg.page}
            totalPages={adTopCoursesPg.totalPages}
            totalItems={adTopCoursesPg.totalItems}
            pageSize={adTopCoursesPg.pageSize}
            pageSizeOptions={[6, 12, 24]}
            onPageChange={adTopCoursesPg.setPage}
            onPageSizeChange={adTopCoursesPg.setPageSize}
            itemLabel="programmes"
            idPrefix="ov-ad-courses-pg"
            standalone
          />
        </section>
      </>
    );
  }

  return (
    <div className={cms.container}>
        {loading ? (
          <div key="loading" style={{ maxWidth: '580px', margin: '48px auto', textAlign: 'center' }}>
            <p className={cms.muted}>Loading Studio…</p>
          </div>
        ) : !user ? (
          <div
            key="auth"
            style={{
              maxWidth: authTab === 'signup' ? '580px' : '460px',
              margin: '44px auto',
              transition: 'max-width 180ms ease',
            }}
          >
            <div style={{ textAlign: 'center', marginBottom: '26px' }}>
              <h1
                className={cms.pageTitle}
                style={{
                  fontSize: 'clamp(1.75rem, 3vw, 2.2rem)',
                  letterSpacing: '-0.025em',
                  color: 'var(--color-dark-surface)',
                  marginBottom: '8px',
                }}
              >
                LearnNEarn Studio
              </h1>
              <p
                className={cms.muted}
                style={{
                  margin: '0 auto',
                  maxWidth: '400px',
                  fontSize: '0.94rem',
                  lineHeight: 1.55,
                }}
              >
                Sign in or create an 18+ account to manage programmes, live clinics, and learner
                progress.
              </p>
            </div>

            <div
              className={cms.cardBox}
              style={{
                padding: '28px 26px',
                borderTop: '3px solid var(--color-primary)',
                boxShadow: '0 22px 48px -28px rgba(38, 15, 24, 0.28)',
              }}
            >
              {authError && (
                <div className={cms.errorBox} role="alert">
                  {authError}
                </div>
              )}

              {regSuccessEmail ? (
                <div style={{ textAlign: 'center', padding: '12px 0' }}>
                  <h2 style={{ fontSize: '1.3rem', marginBottom: '8px' }}>Verify your email</h2>
                  <p className={cms.muted} style={{ marginBottom: '18px' }}>
                    A verification link was sent to <strong>{regSuccessEmail}</strong>. Open it on
                    the verification page, then sign in here to submit your educator application.
                  </p>
                  <button
                    type="button"
                    className={`${cms.btn} ${cms.btnPrimary}`}
                    onClick={() => setRegSuccessEmail('')}
                  >
                    Return to sign in
                  </button>
                </div>
              ) : (
                <Tabs.Root value={authTab} onValueChange={setAuthTab}>
                  {nextTarget.startsWith('/webinars') && (
                    <div
                      style={{
                        marginBottom: '16px',
                        padding: '10px 13px',
                        borderRadius: '10px',
                        background: 'var(--color-primary-container)',
                        color: 'var(--color-on-primary-container)',
                        border: '1px solid rgba(168, 59, 84, 0.24)',
                        fontSize: '0.84rem',
                      }}
                    >
                      Sign in to continue directly to <strong>Live Webinars</strong> and schedule
                      your session.
                    </div>
                  )}
                  {nextTarget.startsWith('/mentor-profile') && (
                    <div
                      style={{
                        marginBottom: '16px',
                        padding: '10px 13px',
                        borderRadius: '10px',
                        background: 'var(--color-primary-container)',
                        color: 'var(--color-on-primary-container)',
                        border: '1px solid rgba(168, 59, 84, 0.24)',
                        fontSize: '0.84rem',
                      }}
                    >
                      Create a new account or sign in to continue to your{' '}
                      <strong>Verified Mentor Application</strong>.
                    </div>
                  )}
                  <Tabs.List
                    className={cms.tabsList}
                    aria-label="Studio access mode"
                    style={{ justifyContent: 'center', marginBottom: '22px' }}
                  >
                    <Tabs.Trigger value="signin" className={cms.tabTrigger}>
                      Sign in
                    </Tabs.Trigger>
                    <Tabs.Trigger value="signup" className={cms.tabTrigger}>
                      Create account
                    </Tabs.Trigger>
                  </Tabs.List>

                  <Tabs.Content value="signin">
                    <form onSubmit={handleLogin}>
                      <div className={cms.field}>
                        <label htmlFor="cms-login-email">Email address</label>
                        <input
                          id="cms-login-email"
                          type="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="you@example.com"
                          autoComplete="email"
                          required
                        />
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="cms-login-password">Password</label>
                        <PasswordInput
                          id="cms-login-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          autoComplete="current-password"
                          required
                        />
                      </div>
                      <button
                        type="submit"
                        className={`${cms.btn} ${cms.btnPrimary}`}
                        disabled={authSubmitting}
                        style={{ width: '100%', marginTop: '6px' }}
                      >
                        {authSubmitting ? 'Signing in…' : 'Sign in to Studio'}
                      </button>
                    </form>
                  </Tabs.Content>

                  <Tabs.Content value="signup">
                    <form onSubmit={handleRegister}>
                      <div className={cms.gridTwo}>
                        <div className={cms.field}>
                          <label htmlFor="cms-reg-name">Full legal name</label>
                          <input
                            id="cms-reg-name"
                            type="text"
                            value={regName}
                            onChange={(e) => setRegName(e.target.value)}
                            required
                          />
                        </div>
                        <div className={cms.field}>
                          <label htmlFor="cms-reg-email">Email address</label>
                          <input
                            id="cms-reg-email"
                            type="email"
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            required
                          />
                        </div>
                        <div className={cms.field}>
                          <label htmlFor="cms-reg-dob">Date of birth (18+ required)</label>
                          <DatePicker
                            id="cms-reg-dob"
                            mode="dob"
                            value={regDob}
                            onChange={setRegDob}
                            placeholder="Select your birth date"
                            required
                          />
                        </div>
                        <div className={cms.field}>
                          <label htmlFor="cms-reg-lang">Preferred language</label>
                          <input
                            id="cms-reg-lang"
                            type="text"
                            value={regLanguage}
                            onChange={(e) => setRegLanguage(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      <div className={cms.field}>
                        <label htmlFor="cms-reg-pass">
                          Password (min 8 chars, mixed case + digit)
                        </label>
                        <PasswordInput
                          id="cms-reg-pass"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          autoComplete="new-password"
                          required
                        />
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.88rem' }}>
                          <Checkbox.Root
                            checked={dpdpConsent}
                            onCheckedChange={(v) => setDpdpConsent(Boolean(v))}
                            style={{
                              width: '20px',
                              height: '20px',
                              border: '1px solid var(--color-outline)',
                              borderRadius: '4px',
                              background: dpdpConsent ? 'var(--color-primary)' : '#fff',
                              color: '#fff',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Checkbox.Indicator>
                              <Check size={14} weight="bold" />
                            </Checkbox.Indicator>
                          </Checkbox.Root>
                          <span>I confirm I am 18+ and give DPDP data consent.</span>
                        </label>

                        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.88rem' }}>
                          <Checkbox.Root
                            checked={riskAccepted}
                            onCheckedChange={(v) => setRiskAccepted(Boolean(v))}
                            style={{
                              width: '20px',
                              height: '20px',
                              border: '1px solid var(--color-outline)',
                              borderRadius: '4px',
                              background: riskAccepted ? 'var(--color-primary)' : '#fff',
                              color: '#fff',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Checkbox.Indicator>
                              <Check size={14} weight="bold" />
                            </Checkbox.Indicator>
                          </Checkbox.Root>
                          <span>
                            I accept the educational-only compliance policy (no stock tips, profit
                            claims, or live market data).
                          </span>
                        </label>
                      </div>

                      <button
                        type="submit"
                        className={`${cms.btn} ${cms.btnPrimary}`}
                        disabled={authSubmitting}
                      >
                        {authSubmitting ? 'Creating account…' : 'Create Studio Account'}
                      </button>
                    </form>
                  </Tabs.Content>
                </Tabs.Root>
              )}
            </div>
          </div>
        ) : (
          <div key="overview">
            <header className={desk.deskHeader}>
              <div>
                <h1 className={desk.greeting}>{displayName} — Analytics Overview</h1>
                <div className={desk.identityMeta}>
                  <span>{user.email}</span>
                  <span>·</span>
                  {roles
                    .filter((r) => r !== 'STUDENT' || roles.length === 1)
                    .map((r) => (
                      <span key={r} className={`${cms.badge} ${cms.badgeOutline}`}>
                        {r.replace('_', ' ')}
                      </span>
                    ))}
                </div>
              </div>

              <div className={desk.headerActions}>
                {!educatorProfile && (
                  <Link href="/mentor-profile" className={`${cms.btn} ${cms.btnSecondary}`}>
                    <UserCircleGear size={17} aria-hidden="true" />
                    <span>Apply as Mentor</span>
                  </Link>
                )}
                {isAuthor && (
                  <>
                    <Link href="/batches" className={`${cms.btn} ${cms.btnSecondary}`}>
                      <CalendarCheck size={16} aria-hidden="true" />
                      <span>Batches</span>
                    </Link>
                    <Link href="/grading" className={`${cms.btn} ${cms.btnSecondary}`}>
                      <ClipboardText size={16} aria-hidden="true" />
                      <span>Grading Queue</span>
                    </Link>
                    <Link href="/courses" className={`${cms.btn} ${cms.btnPrimary}`}>
                      <Plus size={16} weight="bold" aria-hidden="true" />
                      <span>New Course</span>
                    </Link>
                  </>
                )}
              </div>
            </header>

            {overviewLoading ? (
              <DashboardSkeleton showHeader={false} />
            ) : (
              <>
                {isQuality &&
                  (qu?.applications?.pending + qu?.applications?.underReview > 0 ||
                    qu?.courses?.submitted + qu?.courses?.underReview > 0) && (
                    <div className={desk.agendaBanner} role="status">
                      <p className={desk.agendaText}>
                        <strong>Attention needed in Quality Queue:</strong>{' '}
                        <span className="tabular">
                          {(qu?.applications?.pending || 0) + (qu?.applications?.underReview || 0)}
                        </span>{' '}
                        pending educator application(s) and{' '}
                        <span className="tabular">
                          {(qu?.courses?.submitted || 0) + (qu?.courses?.underReview || 0)}
                        </span>{' '}
                        submitted programme(s) awaiting review.
                      </p>
                      <Link href="/quality" className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}>
                        <span>Open Quality Queue</span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    </div>
                  )}

                {changesRequestedCourses.length > 0 && (
                  <div className={desk.agendaBanner} role="alert">
                    <p className={desk.agendaText}>
                      <strong>{changesRequestedCourses.length} programme</strong> has Quality
                      revision feedback waiting in the Course Builder.
                    </p>
                    <Link
                      href={`/courses/${changesRequestedCourses[0].id}`}
                      className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                    >
                      Open Builder
                    </Link>
                  </div>
                )}

                {availableTabs.length === 0 ? (
                  isAuthor || isQuality || isAdmin ? (
                    <div className={desk.sectionPanel} role="alert">
                      <h2 className={desk.panelTitle} style={{ marginBottom: '8px' }}>
                        Could not load Studio Analytics
                      </h2>
                      <p className={cms.muted}>
                        {overviewError || 'The backend API did not respond in time. Please retry.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setOverviewRetryTick((t) => t + 1)}
                        className={`${cms.btn} ${cms.btnPrimary}`}
                      >
                        Retry Loading Overview
                      </button>
                    </div>
                  ) : (
                    <div className={desk.sectionPanel}>
                      <h2 className={desk.panelTitle} style={{ marginBottom: '8px' }}>
                        Student Account Signed In
                      </h2>
                      <p className={cms.muted}>
                        You are signed in as a student. Submit an educator KYC application to unlock
                        course creation, batch analytics, and grading, or return to the Student Study
                        Desk.
                      </p>
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <Link href="/mentor-profile" className={`${cms.btn} ${cms.btnPrimary}`}>
                          Apply as Mentor
                        </Link>
                        <a
                          href={`${PUBLIC_WEB_URL}/my-learning`}
                          className={`${cms.btn} ${cms.btnSecondary}`}
                        >
                          Open Student Study Desk
                        </a>
                      </div>
                    </div>
                  )
                ) : availableTabs.length === 1 ? (
                  availableTabs[0].id === 'educator' ? (
                    renderEducatorView()
                  ) : availableTabs[0].id === 'quality' ? (
                    renderQualityView()
                  ) : (
                    renderAdminView()
                  )
                ) : (
                  <Tabs.Root defaultValue={defaultViewTab}>
                    <Tabs.List className={cms.tabsList} aria-label="Role analytics view">
                      {availableTabs.map((t) => (
                        <Tabs.Trigger key={t.id} value={t.id} className={cms.tabTrigger}>
                          {t.label}
                        </Tabs.Trigger>
                      ))}
                    </Tabs.List>
                    {ed && <Tabs.Content value="educator">{renderEducatorView()}</Tabs.Content>}
                    {qu && <Tabs.Content value="quality">{renderQualityView()}</Tabs.Content>}
                    {ad && <Tabs.Content value="admin">{renderAdminView()}</Tabs.Content>}
                  </Tabs.Root>
                )}
              </>
            )}
          </div>
        )}
    </div>
  );
}

/**
 * LearnNEarn Studio CMS entry wrapped in Suspense for Next.js 15 useSearchParams().
 */
export default function StudioHomePage() {
  return (
    <Suspense
      fallback={
        <div className={cms.container}>
          <div style={{ maxWidth: '580px', margin: '48px auto', textAlign: 'center' }}>
            <p className={cms.muted}>Loading Studio…</p>
          </div>
        </div>
      }
    >
      <StudioHomePageInner />
    </Suspense>
  );
}
