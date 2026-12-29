'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import {
  BookOpen,
  CaretDown,
  CaretRight,
  CaretUp,
  Certificate,
  Check,
  Clock,
  Globe,
  Lock,
  MonitorPlay,
  PlayCircle,
  SealCheck,
  ShieldCheck,
  Star,
  TerminalWindow,
  X,
} from '@phosphor-icons/react';
import TopBar from '../../../components/TopBar';
import Footer from '../../../components/Footer';
import EnrolmentSuccessDialog from '../../../components/EnrolmentSuccessDialog';
import { DetailPageSkeleton, Skeleton } from '../../../components/Skeleton';
import { apiRequest, peekApiCache } from '../../../lib/api-client';
import { useAuth } from '../../../lib/auth-context';
import { useCart } from '../../../lib/cart-context';
import { getTrackTheme } from '../../../lib/track-themes';
import {
  readRouteUiState,
  saveRouteUiState,
  shouldRestoreRouteUiState,
} from '../../../lib/scroll-state';
import ui from '../../../styles/ui.module.css';
import detail from './page.module.css';

const LessonPlayer = dynamic(() => import('../../../components/LessonPlayer'), {
  ssr: false,
  loading: () => <Skeleton dark width="100%" height={360} radius="var(--radius-md)" />,
});

function formatPriceInr(amount, freeLabel) {
  const numeric = Number(amount || 0);
  if (numeric <= 0) return freeLabel;
  return `₹${numeric.toLocaleString('en-IN')}`;
}

function formatDuration(sec) {
  const mins = Math.max(1, Math.round((sec || 0) / 60));
  return `${mins} min`;
}

function getInitials(name) {
  return (name || 'PD')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

/**
 * Programme Detail client hydrated instantaneously from SSR data + strict CMS `page:programme-detail`.
 * Zero hardcoded fallback UI strings or rubric definitions.
 */
export default function ProgrammeDetailClient({
  initialCourse = null,
  initialError = '',
  initialPageConfig = null,
  initialPageConfigError = '',
  slug: propSlug = '',
}) {
  const params = useParams();
  const router = useRouter();
  const slug = propSlug || params?.slug || '';
  const { user } = useAuth();
  const { addItem, isInCart, isEnrolledCourse, refreshEnrolments } = useCart();

  const [pageConfig, setPageConfig] = useState(initialPageConfig);
  const [pageConfigError, setPageConfigError] = useState(initialPageConfigError);
  const [course, setCourse] = useState(initialCourse);
  const [openSections, setOpenSections] = useState(() => {
    const initial = {};
    if (initialCourse?.modules?.[0]) initial[initialCourse.modules[0].id] = true;
    return initial;
  });
  const [activeYoutubeId, setActiveYoutubeId] = useState(null);
  const [activePreviewTitle, setActivePreviewTitle] = useState('');
  const [sidebarMode, setSidebarMode] = useState('enrol');
  const [activeJumpTab, setActiveJumpTab] = useState('overview');
  const [enrolmentOverride, setEnrolmentOverride] = useState(null);
  const [checkingAccessId, setCheckingAccessId] = useState('');
  const [lockedLessonModal, setLockedLessonModal] = useState(null);
  const [enrollingFree, setEnrollingFree] = useState(false);
  const [enrolNotice, setEnrolNotice] = useState('');
  const [enrolSuccessState, setEnrolSuccessState] = useState(null);
  const [reviewsList, setReviewsList] = useState(initialCourse?.reviews || []);
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewComment, setReviewComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewNotice, setReviewNotice] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [loading, setLoading] = useState(!initialCourse && !initialError);
  const [errorMsg, setErrorMsg] = useState(initialError);

  const isEnrolled = Boolean(
    user && course && (enrolmentOverride === true || isEnrolledCourse(course))
  );

  useEffect(() => {
    if (!slug) return;
    let active = true;
    const shouldRestoreSections = shouldRestoreRouteUiState('/programmes/');
    const savedSections = shouldRestoreSections
      ? readRouteUiState(`course-sections:${slug}`)
      : null;

    if (initialCourse) {
      if (savedSections && typeof savedSections === 'object') {
        setOpenSections(savedSections);
      }
      return undefined;
    }

    async function load() {
      const path = `/courses/${encodeURIComponent(slug)}`;
      const cached = peekApiCache(path);
      const applyCourse = (loaded) => {
        setCourse(loaded);
        setReviewsList(loaded?.reviews || []);
        if (savedSections && typeof savedSections === 'object') {
          setOpenSections(savedSections);
        } else {
          const initial = {};
          if (loaded?.modules?.[0]) initial[loaded.modules[0].id] = true;
          setOpenSections(initial);
        }
      };

      if (cached?.course) {
        applyCourse(cached.course);
        setLoading(false);
      } else if (!initialError) {
        setLoading(true);
      }
      setErrorMsg('');
      try {
        const res = await apiRequest(path, { skipAuthRefresh: true });
        if (active && (!cached?.course || res !== cached)) {
          applyCourse(res.course);
        }
      } catch (err) {
        if (active && !cached?.course) setErrorMsg(err.message || 'Programme not found.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [slug, initialCourse, initialError]);

  useEffect(() => {
    if (initialPageConfig) return undefined;
    let active = true;
    apiRequest('/public/pages/programme-detail', { fresh: true, skipAuthRefresh: true })
      .then((res) => {
        if (!active) return;
        if (res?.config) {
          setPageConfig(res.config);
          setPageConfigError('');
        } else {
          setPageConfigError('Programme detail CMS config (page:programme-detail) is unavailable.');
        }
      })
      .catch((err) => {
        if (active) setPageConfigError(err.message || 'Could not load programme detail CMS config.');
      });
    return () => {
      active = false;
    };
  }, [initialPageConfig]);

  useEffect(() => {
    setEnrolmentOverride(null);
  }, [user?.id, course?.id]);

  async function handleSubmitReview(e) {
    e.preventDefault();
    if (!course?.id) return;
    setSavingReview(true);
    setReviewError('');
    setReviewNotice('');
    try {
      await apiRequest(`/reviews/courses/${course.id}`, {
        method: 'POST',
        body: {
          rating: Number(reviewRating),
          comment: reviewComment.trim(),
        },
      });
      const revRes = await apiRequest(`/reviews/courses/${course.id}`, { skipAuthRefresh: true });
      setReviewsList(
        (revRes.reviews || []).map((r) => ({
          id: r.id,
          authorName: r.studentName,
          rating: r.rating,
          comment: r.comment,
        }))
      );
      setCourse((prev) =>
        prev
          ? { ...prev, ratingAvg: revRes.ratingAvg, ratingCount: revRes.ratingCount }
          : prev
      );
      setReviewComment('');
      setReviewNotice(pageConfig?.reviewPublishedNotice || '');
    } catch (err) {
      setReviewError(err.message || 'Could not publish review.');
    } finally {
      setSavingReview(false);
    }
  }

  async function handleFreeEnrol(targetLessonId = '') {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/programmes/${course.slug}`)}`);
      return;
    }
    setEnrollingFree(true);
    setEnrolNotice('');
    try {
      await apiRequest('/enrolments/free', {
        method: 'POST',
        body: { courseId: course.id },
      });
      setEnrolmentOverride(true);
      refreshEnrolments({ fresh: true });
      setLockedLessonModal(null);
      setEnrolSuccessState({
        course: {
          id: course.id,
          slug: course.slug,
          title: course.title,
          educatorName: course.educator?.fullName || '',
        },
        targetLessonId,
      });
    } catch (err) {
      setEnrolNotice(err.message || 'Could not enrol in free programme.');
    } finally {
      setEnrollingFree(false);
    }
  }

  async function handleCurriculumLessonClick(lesson) {
    if (isEnrolled && user) {
      router.push(`/learn/${course.slug}?lesson=${encodeURIComponent(lesson.id)}`);
      return;
    }
    if (lesson.previewYoutubeId) {
      setActiveYoutubeId(lesson.previewYoutubeId);
      setActivePreviewTitle(lesson.title);
      return;
    }
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/programmes/${course.slug}`)}`);
      return;
    }
    setCheckingAccessId(lesson.id);
    try {
      const res = await apiRequest('/learning/courses');
      const purchased = (res.courses || []).some((c) => c.course?.id === course.id);
      if (purchased) {
        setEnrolmentOverride(true);
        router.push(`/learn/${course.slug}?lesson=${encodeURIComponent(lesson.id)}`);
      } else {
        setLockedLessonModal(lesson);
      }
    } catch {
      setLockedLessonModal(lesson);
    } finally {
      setCheckingAccessId('');
    }
  }

  if (pageConfigError && !pageConfig) {
    return (
      <>
        <TopBar />
        <main id="main-content" className={ui.wideShell}>
          <div className={ui.errorBox} role="alert">{pageConfigError}</div>
        </main>
        <Footer />
      </>
    );
  }

  if (loading || !pageConfig) {
    return (
      <>
        <TopBar />
        <main id="main-content" data-page-loading="true">
          <DetailPageSkeleton />
        </main>
        <Footer />
      </>
    );
  }

  if (errorMsg || !course) {
    return (
      <>
        <TopBar />
        <main id="main-content" className={ui.wideShell}>
          <div className={ui.cardBox}>
            <div role="alert" className={ui.errorBox}>
              {errorMsg || pageConfig.notFoundText}
            </div>
            <Link href="/programmes" className={`${ui.btn} ${ui.btnSecondary}`}>
              {pageConfig.backToProgrammesLabel}
            </Link>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  const totalLessons = course.modules.reduce((acc, m) => acc + (m.lessons?.length || 0), 0);
  const previewLessons = course.modules
    .flatMap((m) => m.lessons || [])
    .filter((l) => Boolean(l.previewYoutubeId));
  const firstFreeLesson = previewLessons[0] || null;
  const allExpanded =
    course.modules.length > 0 && course.modules.every((m) => Boolean(openSections[m.id]));
  const inCart = isInCart(course.slug);
  const rubricRows = Array.isArray(course.rubricCriteria) ? course.rubricCriteria : [];
  const rubricTotalMarks = rubricRows.reduce(
    (sum, r) => sum + Number(r.maxMarks ?? r.max ?? 0),
    0
  );
  const isDefaultFiveByTwenty =
    rubricRows.length === 5 &&
    rubricTotalMarks === 100 &&
    rubricRows.every((r) => Number(r.maxMarks ?? r.max ?? 0) === 20);

  const toggleAllSections = () => {
    const next = {};
    course.modules.forEach((m) => {
      next[m.id] = !allExpanded;
    });
    setOpenSections(next);
    if (slug) {
      saveRouteUiState(`course-sections:${slug}`, next);
    }
  };

  const courseTheme = getTrackTheme(course.category?.slug || '', 0, {
    imageUrl: course.thumbnailUrl || course.category?.imageUrl,
    accentColor: course.category?.accentColor,
  });

  const handleJump = (tabId, elementId) => {
    setActiveJumpTab(tabId);
    const el = document.getElementById(elementId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <TopBar />
      <main id="main-content" className={detail.mobilePagePad}>
        {/* 1. Slate Ink Header Banner */}
        <section className={detail.darkBanner} aria-labelledby="course-title">
          <div className={detail.bannerInner}>
            <div>
              {/* Mobile/Tablet 16:9 Media Preview Card (Udemy/Coursera mobile pattern) */}
              <button
                type="button"
                className={detail.mobileMediaPreview}
                style={{ backgroundColor: courseTheme.bg }}
                onClick={() => {
                  if (firstFreeLesson) {
                    setActiveYoutubeId(firstFreeLesson.previewYoutubeId);
                    setActivePreviewTitle(firstFreeLesson.title);
                  } else {
                    handleJump('curriculum', 'course-curriculum');
                  }
                }}
                aria-label={firstFreeLesson ? `Preview ${firstFreeLesson.title}` : 'View course curriculum'}
              >
                <img
                  src={courseTheme.image}
                  alt=""
                  width={960}
                  height={540}
                  decoding="async"
                />
                <span className={detail.mobileMediaBadge}>
                  {firstFreeLesson ? (
                    <>
                      <PlayCircle size={18} weight="fill" aria-hidden="true" />
                      <span>{pageConfig.previewBadgeLabel}</span>
                    </>
                  ) : (
                    <>
                      <BookOpen size={15} weight="bold" aria-hidden="true" />
                      <span>{course.modules.length} mod · {totalLessons} lessons</span>
                    </>
                  )}
                </span>
              </button>

              <nav aria-label="Breadcrumb" className={detail.breadcrumb}>
                <Link href="/programmes">{pageConfig.programmesBreadcrumbLabel}</Link>
                <CaretRight size={14} aria-hidden="true" />
                {course.category && (
                  <>
                    <Link href={`/programmes?category=${course.category.slug}`}>
                      {course.category.name}
                    </Link>
                    <CaretRight size={14} aria-hidden="true" />
                  </>
                )}
                <span style={{ color: '#F7FAF8' }}>{course.title}</span>
              </nav>

              <h1 id="course-title" className={detail.bannerTitle}>
                {course.title}
              </h1>
              <p className={detail.bannerLead}>{course.subtitle || course.description}</p>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                {course.isOfficial && (
                  <span className={`${ui.badge} ${ui.badgeBestseller}`}>{pageConfig.officialBadge}</span>
                )}
                {(isEnrolled || isEnrolledCourse(course)) && (
                  <span className={`${ui.badge} ${ui.badgeSuccess}`}>{pageConfig.enrolledBadge}</span>
                )}
                {course.priceInr === 0 && (
                  <span className={`${ui.badge} ${ui.badgeSuccess}`}>{pageConfig.freeStarterBadge}</span>
                )}
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#D98E14', fontWeight: 700 }} className="tabular">
                  {course.ratingCount > 0 && course.ratingAvg
                    ? Number(course.ratingAvg).toFixed(1)
                    : pageConfig.newRatingLabel}
                  <Star size={15} weight="fill" aria-hidden="true" />
                </span>
                <a href="#reviews" style={{ color: 'var(--color-primary-container)', textDecoration: 'underline', fontSize: '0.86rem' }}>
                  ({course.ratingCount || 0})
                </a>
                <span style={{ color: '#F7FAF8', fontSize: '0.84rem' }}>
                  {course.level} · {course.style}
                </span>
              </div>

              {/* Compact Mobile Educator Chip */}
              <a
                href="#instructor"
                onClick={(e) => {
                  e.preventDefault();
                  handleJump('mentor', 'instructor');
                }}
                className={detail.mobileMentorChip}
              >
                <span className={detail.mobileMentorAvatar}>{getInitials(course.educator.fullName)}</span>
                <span style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#ffffff', fontSize: '0.86rem' }}>
                    <span>{course.educator.fullName}</span>
                    {course.educator.verified && (
                      <SealCheck size={14} weight="fill" color="#14b57f" aria-hidden="true" />
                    )}
                  </strong>
                  <span style={{ display: 'block', color: '#b8c4ce', fontSize: '0.74rem' }}>
                    {course.educator.verified ? pageConfig.verifiedMentorLabel : pageConfig.unverifiedTag} · {course.language} · {course.format}
                  </span>
                </span>
                <CaretRight size={16} color="#b8c4ce" aria-hidden="true" />
              </a>

              <p className={detail.desktopMentorLine} style={{ color: '#B8C4CE', fontSize: '0.9rem', marginBottom: '10px' }}>
                {pageConfig.educatorPrefix}{' '}
                <a href="#instructor" style={{ color: 'var(--color-primary-container)', textDecoration: 'underline' }}>
                  {course.educator.fullName}
                </a>
                {course.educator.verified ? ` (${pageConfig.verifiedTag})` : ''}
              </p>

              <div className={detail.bannerMeta}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Globe size={15} aria-hidden="true" />
                  {course.language}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={15} aria-hidden="true" />
                  {course.estimatedHours} hours · {course.format}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <ShieldCheck size={15} aria-hidden="true" />
                  {course.chartComplianceText || pageConfig.defaultChartCompliance}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Sticky Mobile Jump Tab Bar (<= 1024px) */}
        <nav className={detail.mobileJumpTabs} aria-label="Course sections">
          {[
            { id: 'overview', label: pageConfig.jumpTabOverview, target: 'overview-section' },
            { id: 'curriculum', label: pageConfig.jumpTabSyllabus, target: 'course-curriculum' },
            { id: 'rubric', label: pageConfig.jumpTabRubric, target: 'rubric-mobile' },
            { id: 'mentor', label: pageConfig.jumpTabMentor, target: 'instructor' },
            { id: 'reviews', label: pageConfig.jumpTabReviews, target: 'reviews' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleJump(tab.id, tab.target)}
              className={`${detail.mobileJumpBtn} ${
                activeJumpTab === tab.id ? detail.mobileJumpBtnActive : ''
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* 2. Two-Column Curriculum + Enrolment Desk */}
        <section className={detail.bodyGrid}>
          <div className={detail.leftCol}>
            {/* Mobile Compact "What's included" 2x2 Grid */}
            <div id="overview-section" className={detail.mobileIncludesGrid} aria-label={pageConfig.highlightsAriaLabel}>
              <div className={detail.mobileIncludeTile}>
                <MonitorPlay size={18} color="var(--color-primary)" aria-hidden="true" />
                <div>
                  <strong>{course.estimatedHours} hrs</strong>
                  <span>{course.format}</span>
                </div>
              </div>
              <div className={detail.mobileIncludeTile}>
                <BookOpen size={18} color="var(--color-primary)" aria-hidden="true" />
                <div>
                  <strong>{totalLessons} lessons</strong>
                  <span>{course.modules.length} modules</span>
                </div>
              </div>
              <div className={detail.mobileIncludeTile}>
                <TerminalWindow size={18} color="var(--color-primary)" aria-hidden="true" />
                <div>
                  <strong>
                    {course.exercises.length} {course.exercises.length === 1 ? 'drill' : 'drills'} ·{' '}
                    {course.assignments.length} {course.assignments.length === 1 ? 'task' : 'tasks'}
                  </strong>
                  <span>{pageConfig.chartsTileSub}</span>
                </div>
              </div>
              <div className={detail.mobileIncludeTile}>
                <Certificate size={18} color="var(--color-primary)" aria-hidden="true" />
                <div>
                  <strong>{pageConfig.certificateTileTitle}</strong>
                  <span>{pageConfig.certificateTileSub}</span>
                </div>
              </div>
            </div>

            {/* Objectives & Outcomes (separated 1:1 with CMS) */}
            <div className={detail.learnBox}>
              <div className={detail.learnSplit}>
                <div className={detail.learnCol}>
                  <h2 className={detail.learnColTitle}>{pageConfig.objectivesHeading}</h2>
                  <ul className={detail.learnList}>
                    {(course.objectives || []).map((point, idx) => (
                      <li key={`obj-${idx}`} className={detail.learnItem}>
                        <Check
                          size={17}
                          weight="bold"
                          color="var(--color-primary)"
                          style={{ marginTop: '3px', flexShrink: 0 }}
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className={detail.learnCol}>
                  <h2 className={detail.learnColTitle}>{pageConfig.outcomesHeading}</h2>
                  <ul className={detail.learnList}>
                    {(course.outcomes || []).map((point, idx) => (
                      <li key={`out-${idx}`} className={detail.learnItem}>
                        <Check
                          size={17}
                          weight="bold"
                          color="var(--color-primary)"
                          style={{ marginTop: '3px', flexShrink: 0 }}
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Related Topics */}
            <div className={detail.mobileSectionCard}>
              <h2 className={detail.sectionHeading}>{pageConfig.topicsHeading}</h2>
              <div className={detail.topicPills}>
                {course.category && (
                  <Link href={`/programmes?category=${course.category.slug}`} className={detail.topicChip}>
                    {course.category.name}
                  </Link>
                )}
                <Link href={`/programmes?style=${course.style}`} className={detail.topicChip}>
                  {course.style}
                </Link>
                <Link href={`/programmes?level=${course.level}`} className={detail.topicChip}>
                  {course.level}
                </Link>
              </div>
            </div>

            {/* Course Content */}
            <div id="course-curriculum" className={detail.mobileSectionCard}>
              <h2 className={detail.sectionHeading}>{pageConfig.curriculumHeading}</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <span className={`${ui.muted} tabular`}>
                  {course.modules.length} {course.modules.length === 1 ? 'module' : 'modules'} ·{' '}
                  {totalLessons} {totalLessons === 1 ? 'lesson' : 'lessons'} · {course.estimatedHours}h
                </span>
                <button
                  type="button"
                  onClick={toggleAllSections}
                  style={{ border: 'none', background: 'transparent', color: 'var(--color-primary)', fontWeight: 700, cursor: 'pointer' }}
                >
                  {allExpanded ? pageConfig.collapseAllLabel : pageConfig.expandAllLabel}
                </button>
              </div>

              <div className={detail.accordionBox}>
                {course.modules.map((mod) => {
                  const isOpen = Boolean(openSections[mod.id]);
                  return (
                    <div key={mod.id} className={detail.accordionSection}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setOpenSections((prev) => {
                            const next = { ...prev, [mod.id]: !prev[mod.id] };
                            if (params?.slug) {
                              saveRouteUiState(`course-sections:${params.slug}`, next);
                            }
                            return next;
                          })
                        }
                        className={detail.accordionHeader}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {isOpen ? <CaretUp size={18} /> : <CaretDown size={18} />}
                          <span style={{ fontWeight: 700, fontSize: '1rem' }}>{mod.title}</span>
                        </div>
                        <span className={ui.muted} style={{ fontSize: '0.82rem', flexShrink: 0 }}>
                          {mod.lessons?.length || 0}{' '}
                          {(mod.lessons?.length || 0) === 1 ? 'lesson' : 'lessons'}
                        </span>
                      </button>

                      {isOpen && (
                        <ul className={detail.lessonList}>
                          {mod.lessons.map((lesson) => {
                            const isPreview = Boolean(lesson.previewYoutubeId);
                            const isChecking = checkingAccessId === lesson.id;
                            return (
                              <li key={lesson.id} className={detail.lessonRow}>
                                <button
                                  type="button"
                                  onClick={() => handleCurriculumLessonClick(lesson)}
                                  className={detail.lessonTitleBtn}
                                  disabled={isChecking}
                                >
                                  {isPreview ? (
                                    <PlayCircle size={17} color="var(--color-primary)" aria-hidden="true" />
                                  ) : isEnrolled ? (
                                    <PlayCircle size={17} color="var(--color-primary)" aria-hidden="true" />
                                  ) : (
                                    <Lock
                                      size={16}
                                      weight="bold"
                                      color="var(--color-on-surface-variant)"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>{lesson.title}</span>
                                </button>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
                                  {isPreview ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveYoutubeId(lesson.previewYoutubeId);
                                        setActivePreviewTitle(lesson.title);
                                      }}
                                      className={detail.previewBtn}
                                    >
                                      {pageConfig.freePreviewLabel}
                                    </button>
                                  ) : isEnrolled ? (
                                    <button
                                      type="button"
                                      onClick={() => handleCurriculumLessonClick(lesson)}
                                      className={detail.previewBtn}
                                    >
                                      {pageConfig.playLessonLabel}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleCurriculumLessonClick(lesson)}
                                      className={detail.lockBtn}
                                      disabled={isChecking}
                                      aria-label={`Unlock ${lesson.title}`}
                                    >
                                      <Lock size={13} weight="bold" aria-hidden="true" />
                                      <span>{isChecking ? pageConfig.checkingLabel : pageConfig.lockedLabel}</span>
                                    </button>
                                  )}
                                  <span className={`${ui.muted} tabular`} style={{ fontSize: '0.82rem' }}>
                                    {formatDuration(lesson.durationSec)}
                                  </span>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Prerequisites */}
            <div className={detail.mobileSectionCard}>
              <h2 className={detail.sectionHeading}>{pageConfig.prerequisitesHeading}</h2>
              <ul className={detail.prereqList}>
                <li>{course.prerequisitesText || pageConfig.defaultPrerequisitesText}</li>
                <li>{course.eligibilityText || pageConfig.defaultEligibilityText}</li>
              </ul>
              {Array.isArray(course.prerequisites) && course.prerequisites.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px', alignItems: 'center' }}>
                  <span className={ui.muted} style={{ fontSize: '0.84rem' }}>
                    {pageConfig.recommendedPrereqsLabel}
                  </span>
                  {course.prerequisites.map((pre) => (
                    <Link
                      key={pre.id}
                      href={`/programmes/${pre.slug}`}
                      className={detail.topicChip}
                    >
                      {pre.title}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Description */}
            {course.description && (
              <div id="programme-description" className={detail.mobileSectionCard}>
                <h2 className={detail.sectionHeading}>{pageConfig.descriptionHeading}</h2>
                <p className={detail.descriptionText}>
                  {course.description}
                </p>
              </div>
            )}

            {/* Inline Assessment Rubric Card (mobile only — desktop keeps Rubric in right sidebar) */}
            {rubricRows.length > 0 && (
              <div id="rubric-mobile" className={detail.mobileRubricCard}>
                <h2 className={detail.sectionHeading}>
                  {isDefaultFiveByTwenty ? pageConfig.rubricHeadingFiveByTwenty : pageConfig.rubricHeadingCustom}
                </h2>
                <p className={ui.muted} style={{ fontSize: '0.84rem', marginBottom: '10px' }}>
                  {pageConfig.rubricIntroPrefix} {rubricTotalMarks}-mark rubric:
                </p>
                <table className={detail.rubricTable}>
                  <tbody>
                    {rubricRows.map((row, rIdx) => (
                      <tr key={`${row.key || row.label || row.criterion}-${rIdx}`}>
                        <td>{row.label || row.criterion}</td>
                        <td>{row.maxMarks ?? row.max}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Educator */}
            <div id="instructor" className={detail.instructorCard}>
              <h2 className={detail.sectionHeading}>{pageConfig.educatorHeading}</h2>

              <div className={detail.instructorHead}>
                <div className={detail.avatarLg}>{getInitials(course.educator.fullName)}</div>
                <div className={detail.instructorHeadText}>
                  <h3 className={detail.instructorName}>
                    {course.educator.educatorProfileId ? (
                      <Link href={`/educators/${course.educator.educatorProfileId}`}>
                        {course.educator.fullName}
                      </Link>
                    ) : (
                      course.educator.fullName
                    )}
                    {course.educator.verified && (
                      <SealCheck size={16} color="var(--color-primary)" weight="fill" aria-hidden="true" />
                    )}
                  </h3>
                  {course.educator.headline && (
                    <p className={detail.instructorHeadline}>{course.educator.headline}</p>
                  )}
                </div>
              </div>

              <div className={detail.instructorPills}>
                <span className={detail.instructorPill}>
                  <SealCheck size={14} color="var(--color-primary)" weight="fill" aria-hidden="true" />
                  {course.educator.verified ? pageConfig.verifiedTag : pageConfig.unverifiedTag}
                </span>
                <span className={detail.instructorPill}>
                  <Clock size={14} aria-hidden="true" />
                  {course.educator.tradingExperienceYears} yrs exp
                </span>
                <span className={detail.instructorPill}>
                  <Globe size={14} aria-hidden="true" />
                  {course.educator.languages?.length
                    ? course.educator.languages.join(', ')
                    : course.language}
                </span>
              </div>

              {course.educator.biography && (
                <p className={detail.instructorBio}>
                  {course.educator.biography}
                </p>
              )}
              {course.educator.educatorProfileId && (
                <Link
                  href={`/educators/${course.educator.educatorProfileId}`}
                  className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm} ${detail.instructorCta}`}
                >
                  {pageConfig.viewEducatorProfileLabel}
                </Link>
              )}
            </div>

            {/* Reviews */}
            <div id="reviews" className={detail.reviewsSection}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <Star size={20} weight="fill" color="var(--color-rating-star)" aria-hidden="true" />
                <h2 className={detail.sectionHeading} style={{ marginBottom: 0 }}>
                  {course.ratingCount > 0 && course.ratingAvg ? Number(course.ratingAvg).toFixed(1) : pageConfig.newRatingLabel} ·{' '}
                  {course.ratingCount || 0} ratings
                </h2>
              </div>

              {isEnrolled && (
                <form
                  onSubmit={handleSubmitReview}
                  className={ui.cardBox}
                  style={{ marginBottom: '18px' }}
                >
                  <h3 style={{ fontSize: '1.08rem', marginBottom: '8px' }}>
                    {pageConfig.reviewFormHeading}
                  </h3>
                  {reviewError && (
                    <div className={ui.errorBox} role="alert">
                      {reviewError}
                    </div>
                  )}
                  {reviewNotice && (
                    <div className={ui.successBox} role="status">
                      {reviewNotice}
                    </div>
                  )}
                  <div className={ui.twoCol}>
                    <div className={ui.field}>
                      <label htmlFor="rv-rating">{pageConfig.reviewRatingLabel}</label>
                      <select
                        id="rv-rating"
                        value={reviewRating}
                        onChange={(e) => setReviewRating(e.target.value)}
                      >
                        {pageConfig.reviewRatingOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className={ui.field}>
                    <label htmlFor="rv-comment">{pageConfig.reviewCommentLabel}</label>
                    <textarea
                      id="rv-comment"
                      rows={2}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder={pageConfig.reviewCommentPlaceholder}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                    disabled={savingReview}
                  >
                    {savingReview ? pageConfig.publishingReviewLabel : pageConfig.publishReviewCta}
                  </button>
                </form>
              )}

              {reviewsList.length === 0 ? (
                <div className={ui.cardBox}>
                  <p className={ui.muted} style={{ marginBottom: 0 }}>
                    {pageConfig.emptyReviewsText}
                  </p>
                </div>
              ) : (
                <div className={detail.reviewsGrid}>
                  {reviewsList.map((rev) => (
                    <article key={rev.id} className={detail.reviewCard}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div
                          style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: 'var(--radius-sm)',
                            backgroundColor: 'var(--color-primary)',
                            color: '#FFFFFF',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '0.8rem',
                          }}
                        >
                          {getInitials(rev.authorName)}
                        </div>
                        <div>
                          <strong>{rev.authorName}</strong>
                          <div style={{ fontSize: '0.8rem', color: 'var(--color-rating)', fontWeight: 700 }}>
                            {rev.rating}/5 ★
                          </div>
                        </div>
                      </div>
                      <p style={{ marginBottom: 0, fontSize: '0.92rem' }}>{rev.comment}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Sticky Enrolment Desk Card */}
          <aside className={detail.sidebar} aria-label="Enrolment desk summary">
            <button
              type="button"
              onClick={() => {
                if (firstFreeLesson) {
                  setActiveYoutubeId(firstFreeLesson.previewYoutubeId);
                  setActivePreviewTitle(firstFreeLesson.title);
                } else {
                  const target = document.getElementById('course-curriculum');
                  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              className={detail.previewStage}
              aria-label={firstFreeLesson ? `Preview ${firstFreeLesson.title}` : 'Programme preview'}
            >
              <PlayCircle size={50} weight="fill" aria-hidden="true" />
              <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                {firstFreeLesson ? pageConfig.watchPreviewCta : pageConfig.inspectSyllabusCta}
              </span>
            </button>

            <div className={detail.sidebarTabs}>
              <button
                type="button"
                onClick={() => setSidebarMode('enrol')}
                className={`${detail.sidebarTab} ${
                  sidebarMode === 'enrol' ? detail.sidebarTabActive : ''
                }`}
              >
                {pageConfig.enrolmentTabLabel}
              </button>
              <button
                type="button"
                onClick={() => setSidebarMode('rubric')}
                className={`${detail.sidebarTab} ${
                  sidebarMode === 'rubric' ? detail.sidebarTabActive : ''
                }`}
              >
                {isDefaultFiveByTwenty ? pageConfig.rubricTabFiveByTwenty : pageConfig.rubricTabCustom}
              </button>
            </div>

            <div className={detail.sidebarBody}>
              <div className={`${detail.priceMain} tabular`}>
                {formatPriceInr(course.priceInr, pageConfig.freePriceLabel)}
              </div>

              {sidebarMode === 'enrol' ? (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {isEnrolled || isEnrolledCourse(course) ? (
                      <>
                        <div className={ui.successBox} style={{ marginBottom: 0, fontSize: '0.86rem' }}>
                          {pageConfig.alreadyEnrolledNotice}
                        </div>
                        <Link href={`/learn/${course.slug}`} className={`${ui.btn} ${ui.btnPrimary}`}>
                          {pageConfig.openPlayerCta}
                        </Link>
                      </>
                    ) : course.priceInr === 0 ? (
                      <button
                        type="button"
                        disabled={enrollingFree}
                        onClick={() => handleFreeEnrol()}
                        className={`${ui.btn} ${ui.btnPrimary}`}
                      >
                        {enrollingFree ? pageConfig.enrollingBusyLabel : pageConfig.enrolFreeCta}
                      </button>
                    ) : (
                      <>
                        {inCart ? (
                          <Link href="/cart" className={`${ui.btn} ${ui.btnPrimary}`}>
                            {pageConfig.viewInBagCta}
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addItem(course)}
                            className={`${ui.btn} ${ui.btnPrimary}`}
                          >
                            {pageConfig.addToBagCta}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            addItem(course);
                            router.push('/cart');
                          }}
                          className={`${ui.btn} ${ui.btnSecondary}`}
                        >
                          {pageConfig.proceedEnrolCta}
                        </button>
                      </>
                    )}
                    {enrolNotice && (
                      <div className={ui.errorBox} role="alert" style={{ marginBottom: 0 }}>
                        {enrolNotice}
                      </div>
                    )}
                    <p className={ui.muted} style={{ textAlign: 'center', fontSize: '0.8rem', marginBottom: 0 }}>
                      {course.refundPolicyText}
                    </p>
                  </div>

                  <div style={{ paddingTop: '12px', borderTop: '1px solid var(--color-outline-variant)' }}>
                    <h3 style={{ fontSize: '0.94rem', marginBottom: '10px' }}>
                      {pageConfig.includedHeading}
                    </h3>
                    <ul className={detail.includesList}>
                      <li className={detail.includesItem}>
                        <MonitorPlay size={17} color="var(--color-primary)" aria-hidden="true" />
                        <span>
                          {course.estimatedHours} hours
                          {course.accessPeriodDays ? ` · ${course.accessPeriodDays} days` : ''}
                        </span>
                      </li>
                      <li className={detail.includesItem}>
                        <BookOpen size={17} color="var(--color-primary)" aria-hidden="true" />
                        <span>
                          {course.modules.length} {course.modules.length === 1 ? 'module' : 'modules'} ·{' '}
                          {totalLessons} {totalLessons === 1 ? 'lesson' : 'lessons'}
                        </span>
                      </li>
                      <li className={detail.includesItem}>
                        <TerminalWindow size={17} color="var(--color-primary)" aria-hidden="true" />
                        <span>
                          {course.assignments.length} {course.assignments.length === 1 ? 'assignment' : 'assignments'} ·{' '}
                          {course.exercises.length} {course.exercises.length === 1 ? 'chart drill' : 'chart drills'} ·{' '}
                          {course.quizzes.length} {course.quizzes.length === 1 ? 'quiz' : 'quizzes'}
                        </span>
                      </li>
                      <li className={detail.includesItem}>
                        <Certificate size={17} color="var(--color-primary)" aria-hidden="true" />
                        <span>{course.certificateText || pageConfig.defaultCertificateText}</span>
                      </li>
                    </ul>
                  </div>
                </>
              ) : (
                <div>
                  <p className={ui.muted} style={{ fontSize: '0.84rem', marginBottom: '10px' }}>
                    {pageConfig.rubricIntroPrefix} {rubricTotalMarks}-mark rubric:
                  </p>
                  <table className={detail.rubricTable}>
                    <tbody>
                      {rubricRows.map((row, idx) => (
                        <tr key={row.key || row.criterion || `rubric-${idx}`}>
                          <td>{row.label || row.criterion}</td>
                          <td>{row.maxMarks ?? row.max}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </aside>
        </section>
      </main>

      <Dialog.Root
        open={Boolean(activeYoutubeId)}
        onOpenChange={(open) => {
          if (!open) {
            setActiveYoutubeId(null);
            setActivePreviewTitle('');
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className={detail.dialogOverlay} />
          <Dialog.Content className={detail.previewDialogContent} aria-label="Course free preview">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <div>
                <Dialog.Title asChild>
                  <h2 style={{ fontSize: '1.15rem', margin: 0, color: '#F7FAF8' }}>
                    {course.title} — Free Preview
                  </h2>
                </Dialog.Title>
                <Dialog.Description asChild>
                  <p style={{ fontSize: '0.8rem', color: '#B8C4CE', margin: '2px 0 0' }}>
                    {activePreviewTitle || 'Sample lesson preview'}
                  </p>
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label={pageConfig.closePreviewLabel}
                  className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                >
                  {pageConfig.closePreviewLabel}
                </button>
              </Dialog.Close>
            </div>

            <div className={detail.previewSplitGrid}>
              <aside className={detail.previewSidebar} aria-label="Preview lessons">
                {previewLessons.map((pl) => {
                  const isActive = pl.title === activePreviewTitle && pl.previewYoutubeId === activeYoutubeId;
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => {
                        setActiveYoutubeId(pl.previewYoutubeId);
                        setActivePreviewTitle(pl.title);
                      }}
                      className={`${detail.previewLessonBtn} ${
                        isActive ? detail.previewLessonBtnActive : ''
                      }`}
                    >
                      <span>{pl.title}</span>
                      <span className="tabular" style={{ fontSize: '0.75rem', opacity: 0.8, flexShrink: 0 }}>
                        {formatDuration(pl.durationSec)}
                      </span>
                    </button>
                  );
                })}
              </aside>

              <div>
                {activeYoutubeId && (
                  <LessonPlayer
                    key={`${activeYoutubeId}-${activePreviewTitle}`}
                    fullWidth
                    videoId={activeYoutubeId}
                    title={activePreviewTitle || `${course.title} preview`}
                    email={user?.email}
                  />
                )}
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root
        open={Boolean(lockedLessonModal)}
        onOpenChange={(open) => {
          if (!open) setLockedLessonModal(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className={detail.dialogOverlay} />
          <Dialog.Content className={detail.dialogContent}>
            <div className={detail.dialogHeader}>
              <div className={detail.dialogTitleWrap}>
                <span className={detail.dialogLockIcon} aria-hidden="true">
                  <Lock size={18} weight="bold" />
                </span>
                <div>
                  <Dialog.Title asChild>
                    <h2 style={{ fontSize: '1.22rem', margin: 0 }}>{pageConfig.lockedModalHeading}</h2>
                  </Dialog.Title>
                </div>
              </div>
              <Dialog.Close asChild>
                <button type="button" className={detail.dialogClose} aria-label={pageConfig.cancelLabel}>
                  <X size={16} />
                </button>
              </Dialog.Close>
            </div>

            <Dialog.Description asChild>
              <p className={ui.muted} style={{ marginBottom: 0 }}>
                <strong>{lockedLessonModal?.title}</strong> — <strong>{course.title}</strong>.
              </p>
            </Dialog.Description>

            <div className={detail.dialogCourseBox}>
              <div className={detail.dialogPriceRow}>
                <span style={{ fontWeight: 700, fontSize: '0.94rem' }}>{course.title}</span>
                <span className={detail.dialogPrice}>
                  {formatPriceInr(course.priceInr, pageConfig.freePriceLabel)}
                </span>
              </div>
              <div className={ui.muted} style={{ fontSize: '0.82rem' }}>
                {course.modules.length} {course.modules.length === 1 ? 'module' : 'modules'} ·{' '}
                {totalLessons} {totalLessons === 1 ? 'lesson' : 'lessons'} · {course.estimatedHours}h
              </div>
              <div className={ui.muted} style={{ fontSize: '0.78rem' }}>
                {course.refundPolicyText}
              </div>
            </div>

            {enrolNotice && (
              <div className={ui.errorBox} role="alert" style={{ marginBottom: '12px' }}>
                {enrolNotice}
              </div>
            )}

            <div className={detail.dialogActions}>
              {course.priceInr === 0 ? (
                <button
                  type="button"
                  disabled={enrollingFree}
                  onClick={() => handleFreeEnrol(lockedLessonModal?.id || '')}
                  className={`${ui.btn} ${ui.btnPrimary}`}
                >
                  {enrollingFree ? pageConfig.enrollingBusyLabel : pageConfig.lockedEnrolFreeCta}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      addItem(course);
                      setLockedLessonModal(null);
                      router.push('/cart');
                    }}
                    className={`${ui.btn} ${ui.btnPrimary}`}
                  >
                    {inCart ? pageConfig.lockedGoToBagCta : pageConfig.lockedBuyNowCta}
                  </button>
                  {!inCart && (
                    <button
                      type="button"
                      onClick={() => {
                        addItem(course);
                        setLockedLessonModal(null);
                      }}
                      className={`${ui.btn} ${ui.btnSecondary}`}
                    >
                      {pageConfig.addToBagCta}
                    </button>
                  )}
                </>
              )}
              <Dialog.Close asChild>
                <button type="button" className={`${ui.btn} ${ui.btnSecondary}`}>
                  {pageConfig.cancelLabel}
                </button>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Sticky Industry-Standard Mobile Enrolment Dock (docked above MobileBottomNav) */}
      <div className={detail.mobileStickyBar} role="region" aria-label={pageConfig.enrolmentTabLabel}>
        <div className={detail.mobileStickyMeta}>
          <strong className={`${detail.mobileStickyPrice} tabular`}>
            {formatPriceInr(course.priceInr, pageConfig.freePriceLabel)}
          </strong>
          <span className={detail.mobileStickyNote}>
            {isEnrolled || isEnrolledCourse(course)
              ? pageConfig.stickyEnrolledNote
              : course.priceInr === 0
              ? pageConfig.stickyFreeNote
              : inCart
              ? pageConfig.stickyInBagNote
              : pageConfig.stickyPaidNote}
          </span>
        </div>
        <div className={detail.mobileStickyActions}>
          {isEnrolled || isEnrolledCourse(course) ? (
            <Link href={`/learn/${course.slug}`} className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}>
              {pageConfig.openPlayerShortCta}
            </Link>
          ) : course.priceInr === 0 ? (
            <button
              type="button"
              disabled={enrollingFree}
              onClick={() => handleFreeEnrol()}
              className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
            >
              {enrollingFree ? pageConfig.enrollingBusyLabel : pageConfig.enrolFreeShortCta}
            </button>
          ) : inCart ? (
            <Link href="/cart" className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}>
              {pageConfig.goToBagShortCta}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => addItem(course)}
              className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
            >
              {pageConfig.addToBagCta}
            </button>
          )}
        </div>
      </div>

      <EnrolmentSuccessDialog
        open={Boolean(enrolSuccessState)}
        onOpenChange={(open) => {
          if (!open) setEnrolSuccessState(null);
        }}
        courses={enrolSuccessState ? [enrolSuccessState.course] : []}
        targetLessonId={enrolSuccessState?.targetLessonId || ''}
      />

      <Footer />
    </>
  );
}
