'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowDown,
  ArrowLeft,
  CaretDown,
  CaretUp,
  MagnifyingGlass,
  SealCheck,
  SlidersHorizontal,
  Star,
  X,
} from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import MobileCarousel from '../../components/MobileCarousel';
import Pagination from '../../components/Pagination';
import {
  ProgrammesCatalogHeadingSkeleton,
  ProgrammesCertSkeleton,
  ProgrammesFaqSkeleton,
  ProgrammesHeroSkeleton,
  ProgrammesListingSkeleton,
  ProgrammesStepsSkeleton,
  ProgrammesTopicsSkeleton,
  ProgrammesTrackCardsSkeleton,
} from '../../components/ProgrammesSkeleton';
import { apiRequest, peekApiCache } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import { useCart } from '../../lib/cart-context';
import { getTrackTheme } from '../../lib/track-themes';
import ui from '../../styles/ui.module.css';
import listing from './page.module.css';

function formatLabel(value) {
  if (!value) return '';
  return String(value)
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

function formatPriceInr(amount, freeLabel) {
  const numeric = Number(amount || 0);
  if (numeric <= 0) return freeLabel;
  return `₹${numeric.toLocaleString('en-IN')}`;
}

function ListingInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { addItem, isInCart, isEnrolledCourse } = useCart();
  const prefetchedSlugsRef = useRef(new Set());

  const prefetchProgramme = useCallback(
    (slug) => {
      if (!slug || prefetchedSlugsRef.current.has(slug)) return;
      prefetchedSlugsRef.current.add(slug);
      router.prefetch(`/programmes/${slug}`);
      apiRequest(`/courses/${encodeURIComponent(slug)}`, { skipAuthRefresh: true }).catch(() => {
        prefetchedSlugsRef.current.delete(slug);
      });
    },
    [router]
  );

  const [courses, setCourses] = useState([]);
  const [ownershipFilter, setOwnershipFilter] = useState('ALL'); // 'ALL' | 'ENROLLED' | 'NEW'
  const [categories, setCategories] = useState([]);
  const [allCatalogCourses, setAllCatalogCourses] = useState([]);
  const [officialCourse, setOfficialCourse] = useState(null);
  const [pageConfig, setPageConfig] = useState(null);
  const [pageMetrics, setPageMetrics] = useState(null);
  const [pageConfigError, setPageConfigError] = useState('');
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [modulesOpen, setModulesOpen] = useState(true);
  const [openFaq, setOpenFaq] = useState(0);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setModulesOpen(false);
    }
  }, []);

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [level, setLevel] = useState(searchParams.get('level') || '');
  const [style, setStyle] = useState(searchParams.get('style') || '');
  const [format, setFormat] = useState(searchParams.get('format') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'featured');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  useEffect(() => {
    setQ(searchParams.get('q') || '');
    setCategory(searchParams.get('category') || '');
    setLevel(searchParams.get('level') || '');
    setStyle(searchParams.get('style') || '');
    setFormat(searchParams.get('format') || '');
    setMaxPrice(searchParams.get('maxPrice') || '');
    setPage(1);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    async function loadMeta() {
      const cachedPage = peekApiCache('/public/pages/programmes');
      if (cachedPage?.config) {
        setPageConfig(cachedPage.config);
        setPageMetrics(cachedPage.metrics || null);
      }
      const cachedCats = peekApiCache('/categories');
      if (cachedCats?.categories) {
        setCategories(cachedCats.categories);
      }
      const cachedAll = peekApiCache('/courses?limit=30&sort=featured');
      if (cachedAll?.courses) {
        setAllCatalogCourses(cachedAll.courses);
      }
      try {
        const [catRes, pageRes, allRes] = await Promise.all([
          apiRequest('/categories', { skipAuthRefresh: true }),
          apiRequest('/public/pages/programmes', { fresh: true, skipAuthRefresh: true }),
          apiRequest('/courses?limit=30&sort=featured', { skipAuthRefresh: true }),
        ]);
        if (!active) return;
        setCategories(catRes.categories || []);
        setAllCatalogCourses(allRes?.courses || []);
        setPageConfig(pageRes?.config || null);
        setPageMetrics(pageRes?.metrics || null);
        setPageConfigError('');
        const spotlightSlug =
          pageRes?.metrics?.featuredCourseSlug || pageRes?.config?.featuredCourseSlug;
        if (spotlightSlug) {
          apiRequest(`/courses/${encodeURIComponent(spotlightSlug)}`, { skipAuthRefresh: true })
            .then((offRes) => {
              if (active) setOfficialCourse(offRes?.course || null);
            })
            .catch(() => {
              if (active) setOfficialCourse(null);
            });
        }
      } catch (err) {
        if (!active) return;
        if (!cachedPage?.config) {
          setPageConfigError(err.message || 'Could not load page content from CMS.');
        }
      }
    }
    loadMeta();
  return () => {
      active = false;
    };
  }, []);

  const loadCourses = useCallback(async () => {
    const qs = new URLSearchParams({ sort, page: '1', limit: '30' });
    if (q.trim()) qs.set('q', q.trim());
    if (category) qs.set('category', category);
    if (level) qs.set('level', level);
    if (style) qs.set('style', style);
    if (format) qs.set('format', format);
    if (maxPrice !== '') qs.set('maxPrice', maxPrice);

    const path = `/courses?${qs.toString()}`;
    const cached = peekApiCache(path);
    if (cached) {
      setCourses(cached.courses || []);
      setPagination(cached.pagination || { page: 1, totalPages: 1, total: (cached.courses || []).length });
      setLoading(false);
    } else {
      setLoading(true);
    }
    setErrorMsg('');
    try {
      const res = await apiRequest(path, { skipAuthRefresh: true });
      setCourses(res.courses || []);
      setPagination(res.pagination || { page: 1, totalPages: 1, total: (res.courses || []).length });
    } catch (err) {
      if (!cached) setErrorMsg(err.message || 'Could not load programmes.');
    } finally {
      setLoading(false);
    }
  }, [q, category, level, style, format, maxPrice, sort]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const enrolledCoursesCount = user ? courses.filter((c) => isEnrolledCourse(c)).length : 0;
  const newCoursesCount = user ? courses.length - enrolledCoursesCount : courses.length;
  const filteredByOwnership =
    user && ownershipFilter === 'ENROLLED'
      ? courses.filter((c) => isEnrolledCourse(c))
      : user && ownershipFilter === 'NEW'
      ? courses.filter((c) => !isEnrolledCourse(c))
      : courses;
  const ownershipTotal = filteredByOwnership.length;
  const ownershipTotalPages = Math.max(1, Math.ceil(ownershipTotal / pageSize));
  const safePage = Math.min(Math.max(1, page), ownershipTotalPages);
  const pageStartIdx = (safePage - 1) * pageSize;
  const visibleCourses = filteredByOwnership.slice(pageStartIdx, pageStartIdx + pageSize);

  const activeCategoryIndex = category
    ? categories.findIndex((c) => c.slug === category)
    : -1;
  const activeCategory = activeCategoryIndex >= 0 ? categories[activeCategoryIndex] : null;
  const isPathView = Boolean(category && activeCategory);
  const waitingForPathMeta = Boolean(category && !activeCategory && categories.length === 0 && !pageConfigError);
  const activeTheme = activeCategory
    ? getTrackTheme(activeCategory.slug, activeCategoryIndex, {
        imageUrl: activeCategory.imageUrl,
        accentColor: activeCategory.accentColor,
      })
    : null;
  const activePathNumber = activeCategoryIndex >= 0 ? String(activeCategoryIndex + 1).padStart(2, '0') : '';

  const pathCoursePool = activeCategory
    ? (allCatalogCourses.length > 0
        ? allCatalogCourses.filter((c) => c.category?.slug === activeCategory.slug)
        : courses.filter((c) => c.category?.slug === activeCategory.slug))
    : [];
  const pathTotalLessons = pathCoursePool.reduce(
    (sum, c) => sum + Number(c.syllabusShape?.lessonCount || 0),
    0
  );
  const pathTotalModules = pathCoursePool.reduce(
    (sum, c) => sum + Number(c.syllabusShape?.moduleCount || 0),
    0
  );
  const pathTotalHours = pathCoursePool.reduce(
    (sum, c) => sum + Number(c.estimatedHours || 0),
    0
  );
  const pathRatedWeight = pathCoursePool.reduce((sum, c) => sum + Number(c.ratingCount || 0), 0);
  const pathWeightedRating =
    pathRatedWeight > 0
      ? pathCoursePool.reduce(
          (sum, c) => sum + Number(c.ratingAvg || 0) * Number(c.ratingCount || 0),
          0
        ) / pathRatedWeight
      : null;
  const pathStarterCourse =
    pathCoursePool.find((c) => Number(c.priceInr || 0) === 0) || pathCoursePool[0] || null;
  const pathFreeCount = pathCoursePool.filter((c) => Number(c.priceInr || 0) === 0).length;

  const selectCategory = useCallback(
    (nextSlug, scrollToCatalog = false) => {
      setCategory(nextSlug);
      setStyle('');
      setPage(1);
      const nextParams = new URLSearchParams(searchParams.toString());
      if (nextSlug) {
        nextParams.set('category', nextSlug);
      } else {
        nextParams.delete('category');
      }
      nextParams.delete('style');
      const qsStr = nextParams.toString();
      router.push(qsStr ? `/programmes?${qsStr}` : '/programmes', { scroll: false });
      if (scrollToCatalog) {
        const el = document.getElementById('included-courses');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    },
    [router, searchParams]
  );

  const totalHours =
    pageMetrics?.totalStudyHours ??
    courses.reduce((sum, c) => sum + (c.estimatedHours || 0), 0);
  const featuredSlug = pageMetrics?.featuredCourseSlug || pageConfig?.featuredCourseSlug || '';

  const activeFilterCount = [
    q.trim(),
    category,
    level,
    style,
    format,
    maxPrice,
  ].filter(Boolean).length;

  const resetAllFilters = useCallback(() => {
    setQ('');
    setCategory('');
    setLevel('');
    setStyle('');
    setFormat('');
    setMaxPrice('');
    setSort('featured');
    setPage(1);
    if (searchParams.toString()) {
      router.push('/programmes', { scroll: false });
    }
  }, [router, searchParams]);

  return (
    <>
      <TopBar initialQuery={q} />
      <main id="main-content" data-page-loading={loading || waitingForPathMeta || (!pageConfig && !pageConfigError) ? 'true' : undefined}>
        {pageConfigError && !pageConfig && (
          <div className={ui.container} style={{ paddingTop: '24px' }}>
            <div role="alert" className={ui.errorBox}>{pageConfigError}</div>
          </div>
        )}

        {/* 1. Dynamic Learning Path Hero OR Global Catalog Hero */}
        {((!pageConfig && !pageConfigError) || waitingForPathMeta) && <ProgrammesHeroSkeleton />}
        {!waitingForPathMeta && isPathView && activeCategory && activeTheme && (
          <>
            {/* Compact Mobile-App Learning Path Header (<= 768px) */}
            <section className={listing.mobilePathHeader} aria-label={`${activeCategory.name} path header`}>
              <div className={listing.mobilePathTopRow}>
                <Link
                  href="/programmes"
                  onClick={(e) => {
                    e.preventDefault();
                    selectCategory('');
                  }}
                  className={listing.mobileBackChip}
                >
                  <ArrowLeft size={13} weight="bold" aria-hidden="true" />
                  {pageConfig?.pathLabels?.backAllPathsShortLabel}
                </Link>
                <span className={listing.pathPill}>
                  <span
                    className={listing.pathPillDot}
                    style={{ backgroundColor: activeTheme.accent }}
                    aria-hidden="true"
                  />
                  {pageConfig?.pathLabels?.pathBadgePrefix} {activePathNumber}
                </span>
              </div>

              <div className={listing.mobilePathMainRow}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h1 className={listing.mobilePathTitle}>{activeCategory.name}</h1>
                  <p className={listing.mobilePathDesc}>
                    {activeCategory.description || `Structured NSE/BSE courses and 30d+ drills.`}
                  </p>
                </div>
                <div
                  className={listing.mobilePathThumb}
                  style={{ backgroundColor: activeTheme.bg }}
                >
                  <img
                    src={activeTheme.image}
                    alt=""
                    width={96}
                    height={96}
                    decoding="async"
                  />
                </div>
              </div>

              <div className={listing.mobilePathStatsRow}>
                <span className={listing.mobileStatChip}>
                  {pathCoursePool.length} {pathCoursePool.length === 1 ? 'course' : 'courses'}
                </span>
                <span className={listing.mobileStatChip}>
                  {pathTotalLessons} lessons · {pathTotalModules} mod
                </span>
                <span className={listing.mobileStatChip}>
                  {pathTotalHours > 0 ? pathTotalHours.toFixed(0) : '0'} hrs
                </span>
                {pathWeightedRating !== null && (
                  <span className={listing.mobileStatChip}>
                    <Star size={11} weight="fill" color="#D98E14" aria-hidden="true" />
                    {pathWeightedRating.toFixed(1)}
                  </span>
                )}
              </div>
            </section>

            {/* Full Desktop Learning Path Hero (> 768px) */}
            <section className={`${listing.hero} ${listing.heroPathDesktop}`} aria-labelledby="listing-hero-title">
            <div className={listing.heroInner}>
              <div>
                <Link
                  href="/programmes"
                  onClick={(e) => {
                    e.preventDefault();
                    selectCategory('');
                  }}
                  className={listing.pathBackLink}
                >
                  <ArrowLeft size={14} weight="bold" aria-hidden="true" />
                  {pageConfig?.pathLabels?.backAllPathsLabel}
                </Link>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span className={listing.pathPill}>
                    <span
                      className={listing.pathPillDot}
                      style={{ backgroundColor: activeTheme.accent }}
                      aria-hidden="true"
                    />
                    {pageConfig?.pathLabels?.pathBadgePrefix} {activePathNumber}
                  </span>
                  <span className={listing.heroMeta}>
                    {pathCoursePool.length} {pathCoursePool.length === 1 ? 'course' : 'courses'}
                    {pathFreeCount > 0 ? ` · ${pathFreeCount} free starter` : ''}
                    {pathWeightedRating !== null ? ` · ${pathWeightedRating.toFixed(1)} ★ rated` : ''}
                  </span>
                </div>

                <h1 id="listing-hero-title" className={listing.heroTitle}>
                  {activeCategory.name}
                </h1>
                <p className={listing.heroLead}>
                  {activeCategory.description || `Structured NSE/BSE courses and 30-day+ historical practice drills in ${activeCategory.name}.`}
                </p>

                <div className={listing.metrics}>
                  <div>
                    <div className={listing.metricVal}>{pathCoursePool.length}</div>
                    <div className={listing.metricLbl}>
                      {pathCoursePool.length === 1 ? 'course' : 'courses'} {pageConfig?.pathLabels?.coursesInPathLabel}
                    </div>
                  </div>
                  <div>
                    <div className={listing.metricVal}>{pathTotalLessons}</div>
                    <div className={listing.metricLbl}>
                      lessons · {pathTotalModules} {pathTotalModules === 1 ? 'module' : 'modules'}
                    </div>
                  </div>
                  <div>
                    <div className={listing.metricVal}>
                      {pathTotalHours > 0 ? pathTotalHours.toFixed(1) : '0'}
                    </div>
                    <div className={listing.metricLbl}>{pageConfig?.pathLabels?.hoursOfStudyLabel}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
                  <a href="#included-courses" className={`${ui.btn} ${ui.btnPrimary}`}>
                    Browse {activeCategory.name}
                  </a>
                  {pathStarterCourse && (
                    <Link
                      href={`/programmes/${pathStarterCourse.slug}`}
                      className={`${ui.btn} ${ui.btnOnDark}`}
                    >
                      {Number(pathStarterCourse.priceInr || 0) === 0
                        ? pageConfig?.pathLabels?.freeStarterCtaLabel
                        : pageConfig?.pathLabels?.flagshipCtaLabel}
                    </Link>
                  )}
                </div>
              </div>

              <div
                className={listing.pathHeroCard}
                style={{ borderTopColor: activeTheme.accent }}
              >
                <div
                  className={listing.pathHeroImgWrap}
                  style={{ backgroundColor: activeTheme.bg }}
                >
                  <img
                    src={activeTheme.image}
                    alt={`${activeCategory.name} illustration`}
                    className={listing.pathHeroImg}
                    width={960}
                    height={540}
                    decoding="async"
                  />
                </div>
                <div className={listing.pathHeroCardFooter}>
                  <span
                    className={ui.mono}
                    style={{ color: activeTheme.textAccent, fontWeight: 700, fontSize: '0.74rem' }}
                  >
                    {pageConfig?.pathLabels?.pathBadgePrefix} {activePathNumber} / {String(categories.length).padStart(2, '0')} · {pageConfig?.pathLabels?.complianceBadgeText}
                  </span>
                  <span className={ui.muted} style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                    {pathCoursePool.length} {pathCoursePool.length === 1 ? 'course' : 'courses'}
                  </span>
                </div>
              </div>
            </div>
          </section>
          </>
        )}

        {!waitingForPathMeta && !isPathView && pageConfig && (
          <section className={listing.hero} aria-labelledby="listing-hero-title">
            <div className={listing.heroInner}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span className={listing.heroBadge}>{pageConfig.heroBadge}</span>
                  {pageConfig.heroMeta && (
                    <span className={listing.heroMeta}>{pageConfig.heroMeta}</span>
                  )}
                </div>
                <h1 id="listing-hero-title" className={listing.heroTitle}>
                  {pageConfig.heroTitle}
                </h1>
                <p className={listing.heroLead}>{pageConfig.heroLead}</p>

                <div className={listing.metrics}>
                  <div>
                    <div className={listing.metricVal}>
                      <span>{Number(pageMetrics?.ratingAvg || 0).toFixed(1)}</span>
                      <Star size={18} weight="fill" color="#D98E14" aria-hidden="true" />
                    </div>
                    <div className={listing.metricLbl}>programme rating</div>
                  </div>
                  <div>
                    <div className={listing.metricVal}>{pageMetrics?.flagshipModuleCount ?? 0}</div>
                    <div className={listing.metricLbl}>flagship modules</div>
                  </div>
                  <div>
                    <div className={listing.metricVal}>{Number(totalHours || 0).toFixed(1)}</div>
                    <div className={listing.metricLbl}>hours of study</div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px' }}>
                  <a href="#included-courses" className={`${ui.btn} ${ui.btnPrimary}`}>
                    {pageConfig.heroCtaLabel}
                  </a>
                  {pageConfig.heroRefundNote && (
                    <span className={listing.heroMeta}>{pageConfig.heroRefundNote}</span>
                  )}
                </div>
              </div>

              <div className={listing.heroVisual}>
                {pageConfig.heroCardEyebrow && (
                  <div className={ui.mono} style={{ color: 'var(--color-primary-container)', marginBottom: '8px' }}>
                    {pageConfig.heroCardEyebrow}
                  </div>
                )}
                <h2 style={{ color: '#F7FAF8', fontSize: '1.35rem', marginBottom: '10px' }}>
                  {pageConfig.heroCardTitle}
                </h2>
                <p style={{ color: '#B8C4CE', fontSize: '0.92rem', marginBottom: '16px' }}>
                  {pageConfig.heroCardBody}
                </p>
                {featuredSlug && (
                  <Link href={`/programmes/${featuredSlug}`} className={`${ui.btn} ${ui.btnOnDark} ${ui.btnSm}`}>
                    {pageConfig.heroCardCtaLabel}
                  </Link>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 2. Three-Stage Path (global catalog view only) */}
        {!isPathView && !pageConfig && !pageConfigError && <ProgrammesStepsSkeleton />}
        {!isPathView && pageConfig?.steps?.length > 0 && (
          <section className={`${listing.bandWhite} ${listing.stepsBand}`} aria-labelledby="step-path-heading">
            <div className={ui.container}>
              <h2 id="step-path-heading" className={listing.headlineLg}>
                {pageConfig.stepsHeading}
              </h2>

              <MobileCarousel gridClassName={listing.threeGrid} label="Learning stages" slideWidth="86%">
                {pageConfig.steps.map((step, idx) => (
                  <div key={`${step.tag}-${idx}`} className={listing.stepCard}>
                    <div>
                      <span className={listing.stepTag}>{step.tag}</span>
                      <h3 style={{ fontSize: '1.18rem', marginBottom: '6px' }}>{step.title}</h3>
                      <p className={ui.muted} style={{ marginBottom: 0 }}>
                        {step.description}
                      </p>
                    </div>
                    <a
                      href="#included-courses"
                      style={{
                        fontWeight: 700,
                        fontSize: '0.86rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      {step.ctaLabel} <ArrowDown size={15} aria-hidden="true" />
                    </a>
                  </div>
                ))}
              </MobileCarousel>
            </div>
          </section>
        )}

        {/* 3. Topic Quick Selector Strip (highlights active learning path) */}
        {!pageConfig && !pageConfigError && <ProgrammesTopicsSkeleton />}
        {pageConfig?.quickTopics?.length > 0 && (
          <section
            className={`${listing.bandLow} ${isPathView ? listing.switchBandDesktop : ''}`}
            aria-labelledby="skills-strip-heading"
          >
            <div className={ui.container}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap', marginBottom: '18px' }}>
                <h2 id="skills-strip-heading" style={{ fontSize: '1.45rem', marginBottom: 0 }}>
                  {isPathView ? pageConfig.pathLabels.switchPathHeading : pageConfig.topicsHeading}
                </h2>
                {isPathView && (
                  <button
                    type="button"
                    onClick={() => selectCategory('')}
                    className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                  >
                    {pageConfig.pathLabels.viewAllPathsPrefix} {categories.length}
                  </button>
                )}
              </div>
              <MobileCarousel gridClassName={listing.fiveGrid} label="Switch learning path" slideWidth="76%">
                {pageConfig.quickTopics.map((topic, idx) => {
                  const isActive =
                    topic.filterType === 'category' && topic.filterValue === category;
                  const topicTheme =
                    topic.filterType === 'category'
                      ? getTrackTheme(topic.filterValue, idx)
                      : null;
  return (
                    <button
                      key={`${topic.label}-${idx}`}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        if (topic.filterType === 'category') {
                          selectCategory(topic.filterValue, true);
                        } else {
                          setCategory('');
                          setStyle(topic.filterType === 'style' ? topic.filterValue : '');
                          setPage(1);
                          const el = document.getElementById('included-courses');
                          if (el) el.scrollIntoView({ behavior: 'smooth' });
                        }
                      }}
                      className={`${listing.skillBox} ${isActive ? listing.skillBoxActive : ''}`}
                      style={{
                        textAlign: 'left',
                        cursor: 'pointer',
                        borderLeftColor: topicTheme ? topicTheme.accent : undefined,
                      }}
                    >
                      <strong style={{ fontSize: '0.96rem' }}>{topic.label}</strong>
                      <span className={ui.muted} style={{ fontSize: '0.8rem' }}>{topic.meta}</span>
                    </button>
                  );
                })}
              </MobileCarousel>
            </div>
          </section>
        )}

        {/* 4. Filter Sidebar + Live Course Stack */}
        <section id="included-courses" className={listing.bandWhite}>
          <div className={ui.container}>
            {!pageConfig && !pageConfigError ? (
              <ProgrammesCatalogHeadingSkeleton />
            ) : (
              <div className={listing.catalogHeadWrap}>
                <h2 className={listing.headlineLg} style={{ marginBottom: '6px' }}>
                  {isPathView && activeCategory
                    ? `${activeCategory.name} courses`
                    : (pageConfig?.catalogHeading || '')}
                </h2>
                <span className={`${ui.mono} ${listing.catalogHeadCount}`} style={{ color: 'var(--color-primary)', flexShrink: 0 }}>
                  {loading ? '—' : `${ownershipTotal} found`}
                </span>
                <p className={ui.muted} style={{ fontSize: '1.02rem', marginBottom: 0 }}>
                  {isPathView && activeCategory
                    ? `Structured courses inside PATH ${activePathNumber} · ${activeCategory.name}.`
                    : (pageConfig?.catalogSubheading || '')}
                </p>
              </div>
            )}

            {!pageConfig ? null : (
            <div className={listing.split}>
              {/* ClassMitra-style compact filter bar for mobile & tablet (<= 1024px) */}
              <div className={listing.mobileFilterBar} aria-label={pageConfig.filters.heading}>
                <div className={listing.mobileSearchRow}>
                  <div className={listing.mobileSearchWrap}>
                    <MagnifyingGlass size={16} aria-hidden="true" />
                    <input
                      id="mobile-list-q"
                      name="q"
                      type="search"
                      className={listing.mobileSearchInput}
                      value={q}
                      onChange={(e) => {
                        setQ(e.target.value);
                        setPage(1);
                      }}
                      placeholder={pageConfig.filters.mobileSearchPlaceholder}
                      aria-label={pageConfig.filters.searchLabel}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen((prev) => !prev)}
                    aria-expanded={mobileFiltersOpen}
                    className={`${listing.mobileFilterToggle} ${
                      mobileFiltersOpen || activeFilterCount > 0 ? listing.mobileFilterToggleActive : ''
                    }`}
                  >
                    <SlidersHorizontal size={15} weight="bold" aria-hidden="true" />
                    <span>{pageConfig.filters.filtersButtonLabel}</span>
                    {activeFilterCount > 0 && (
                      <span className={listing.mobileFilterBadge}>{activeFilterCount}</span>
                    )}
                  </button>
                </div>

                {/* Single-row horizontal Path pill bar + Reset when active */}
                <div className={listing.pillRow} role="group" aria-label={pageConfig.filters.categoryLabel}>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className={`${listing.filterPill} ${listing.filterPillReset}`}
                    >
                      {pageConfig.filters.resetLabel} ↺
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => selectCategory('')}
                    className={`${listing.filterPill} ${!category ? listing.filterPillActive : ''}`}
                  >
                    {pageConfig.filters.allPathsLabel}
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => selectCategory(cat.slug)}
                      className={`${listing.filterPill} ${
                        category === cat.slug ? listing.filterPillActive : ''
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Radix Slide-Up Filter Bottom Sheet (mobile & tablet) */}
              <Dialog.Root open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                <Dialog.Portal>
                  <Dialog.Overlay className={listing.sheetOverlay} />
                  <Dialog.Content className={listing.sheetContent}>
                    <div className={listing.sheetHandle} aria-hidden="true" />
                    <div className={listing.sheetHeader}>
                      <Dialog.Title style={{ fontSize: '1.08rem', fontWeight: 800, margin: 0 }}>
                        {pageConfig.filters.heading}
                      </Dialog.Title>
                      <Dialog.Close asChild>
                        <button
                          type="button"
                          aria-label="Close filters"
                          className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                          style={{ width: '34px', minHeight: '34px', padding: 0, borderRadius: '999px' }}
                        >
                          <X size={16} weight="bold" aria-hidden="true" />
                        </button>
                      </Dialog.Close>
                    </div>

                    <div className={listing.sheetBody}>
                      <div>
                        <h3 className={listing.sheetGroupTitle}>{pageConfig.filters.categoryLabel}</h3>
                        <div className={listing.sheetChipWrap}>
                          <button
                            type="button"
                            onClick={() => selectCategory('')}
                            className={`${listing.filterPill} ${!category ? listing.filterPillActive : ''}`}
                          >
                            {pageConfig.filters.allPathsLabel}
                          </button>
                          {categories.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => selectCategory(cat.slug)}
                              className={`${listing.filterPill} ${
                                category === cat.slug ? listing.filterPillActive : ''
                              }`}
                            >
                              {cat.name}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h3 className={listing.sheetGroupTitle}>{pageConfig.filters.levelLabel}</h3>
                        <div className={listing.sheetChipWrap}>
                          {pageConfig.filters.levelOptions.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                setLevel((prev) => (prev === opt.value ? '' : opt.value));
                                setPage(1);
                              }}
                              className={`${listing.filterPill} ${level === opt.value ? listing.filterPillActive : ''}`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h3 className={listing.sheetGroupTitle}>{pageConfig.filters.styleLabel}</h3>
                        <div className={listing.sheetChipWrap}>
                          {pageConfig.filters.styleOptions.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                setStyle((prev) => (prev === opt.value ? '' : opt.value));
                                setPage(1);
                              }}
                              className={`${listing.filterPill} ${style === opt.value ? listing.filterPillActive : ''}`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h3 className={listing.sheetGroupTitle}>{pageConfig.filters.formatLabel}</h3>
                        <div className={listing.sheetChipWrap}>
                          {pageConfig.filters.formatOptions.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                setFormat((prev) => (prev === opt.value ? '' : opt.value));
                                setPage(1);
                              }}
                              className={`${listing.filterPill} ${format === opt.value ? listing.filterPillActive : ''}`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h3 className={listing.sheetGroupTitle}>{pageConfig.filters.priceLabel}</h3>
                        <div className={listing.sheetChipWrap}>
                          {pageConfig.filters.priceOptions.map((opt) => (
                            <button
                              key={opt.value || 'any'}
                              type="button"
                              onClick={() => {
                                setMaxPrice(opt.value);
                                setPage(1);
                              }}
                              className={`${listing.filterPill} ${
                                maxPrice === opt.value ? listing.filterPillActive : ''
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className={listing.filterField}>
                        <label htmlFor="sheet-list-sort">{pageConfig.filters.sortLabel}</label>
                        <select
                          id="sheet-list-sort"
                          name="sort"
                          value={sort}
                          onChange={(e) => setSort(e.target.value)}
                        >
                          {pageConfig.filters.sortOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className={listing.sheetFooter}>
                      <button
                        type="button"
                        onClick={resetAllFilters}
                        className={`${ui.btn} ${ui.btnSecondary}`}
                      >
                        {pageConfig.filters.resetLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileFiltersOpen(false)}
                        className={`${ui.btn} ${ui.btnPrimary}`}
                        style={{ flex: 1 }}
                      >
                        Show {ownershipTotal}
                      </button>
                    </div>
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>

              <aside
                className={`${listing.stickyAside} ${listing.asideHiddenMobile}`}
                aria-label={pageConfig.filters.heading}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '1.12rem' }}>{pageConfig.filters.heading}</h3>
                  <span className={ui.mono} style={{ color: 'var(--color-primary)' }}>
                    {loading ? '—' : `${ownershipTotal} found`}
                  </span>
                </div>

                <div className={listing.filterField}>
                  <label htmlFor="list-q">{pageConfig.filters.searchLabel}</label>
                  <input
                    id="list-q"
                    type="search"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPage(1);
                    }}
                    placeholder={pageConfig.filters.searchPlaceholder}
                  />
                </div>

                <div className={listing.filterField}>
                  <label htmlFor="list-cat">{pageConfig.filters.categoryLabel}</label>
                  <select
                    id="list-cat"
                    value={category}
                    onChange={(e) => {
                      selectCategory(e.target.value);
                    }}
                  >
                    <option value="">{pageConfig.filters.allPathsLabel}</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.slug}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={listing.filterField}>
                  <label htmlFor="list-style">{pageConfig.filters.styleLabel}</label>
                  <select
                    id="list-style"
                    value={style}
                    onChange={(e) => {
                      setStyle(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All</option>
                    {pageConfig.filters.styleOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className={listing.filterField}>
                  <label htmlFor="list-level">{pageConfig.filters.levelLabel}</label>
                  <select
                    id="list-level"
                    value={level}
                    onChange={(e) => {
                      setLevel(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All</option>
                    {pageConfig.filters.levelOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className={listing.filterField}>
                  <label htmlFor="list-format">{pageConfig.filters.formatLabel}</label>
                  <select
                    id="list-format"
                    value={format}
                    onChange={(e) => {
                      setFormat(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All</option>
                    {pageConfig.filters.formatOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className={listing.filterField}>
                  <label htmlFor="list-price">{pageConfig.filters.priceLabel}</label>
                  <select
                    id="list-price"
                    value={maxPrice}
                    onChange={(e) => {
                      setMaxPrice(e.target.value);
                      setPage(1);
                    }}
                  >
                    {pageConfig.filters.priceOptions.map((opt) => (
                      <option key={opt.value || 'any'} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className={listing.filterField}>
                  <label htmlFor="list-sort">{pageConfig.filters.sortLabel}</label>
                  <select id="list-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
                    {pageConfig.filters.sortOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={resetAllFilters}
                  className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                >
                  {pageConfig.filters.clearAllLabel}
                </button>
              </aside>

              <div className={listing.courseStack}>
                {user && !loading && courses.length > 0 && (
                  <div className={listing.mobileOwnershipSeg} role="group" aria-label="Filter by ownership">
                    {[
                      { key: 'ALL', label: `${pageConfig.filters.ownershipAllLabel} (${courses.length})` },
                      {
                        key: 'ENROLLED',
                        label: `${pageConfig.filters.ownershipEnrolledLabel} (${enrolledCoursesCount})`,
                      },
                      {
                        key: 'NEW',
                        label: `${pageConfig.filters.ownershipExploreLabel} (${newCoursesCount})`,
                      },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setOwnershipFilter(tab.key);
                          setPage(1);
                        }}
                        className={`${ui.btn} ${
                          ownershipFilter === tab.key ? ui.btnPrimary : ui.btnSecondary
                        } ${ui.btnSm} ${listing.ownershipTab}`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}

                {errorMsg && <div role="alert" className={ui.errorBox}>{errorMsg}</div>}

                {loading ? (
                  <ProgrammesTrackCardsSkeleton count={4} />
                ) : (() => {
                  if (visibleCourses.length === 0) {
  return (
                      <div className={ui.cardBox}>
                        {ownershipFilter === 'NEW'
                          ? pageConfig.filters.emptyExploreText
                          : ownershipFilter === 'ENROLLED'
                          ? pageConfig.filters.emptyEnrolledText
                          : pageConfig.filters.emptyAllText}
                      </div>
                    );
                  }
                  return visibleCourses.map((course, idx) => {
                    const isOfficial = Boolean(course.isOfficial);
                    const enrolled = isEnrolledCourse(course);
                    const inCart = !enrolled && isInCart(course.slug);
                    const catSlug = course.category?.slug || '';
                    const catIdx = categories.findIndex((c) => c.slug === catSlug);
                    const courseTheme = getTrackTheme(catSlug, catIdx >= 0 ? catIdx : idx, {
                      imageUrl: course.thumbnailUrl || course.category?.imageUrl,
                      accentColor: course.category?.accentColor,
                    });
                    const thumbSrc = courseTheme.image;
                    const modCount = Number(course.syllabusShape?.moduleCount || 0);
                    const lesCount = Number(course.syllabusShape?.lessonCount || 0);
                    const estHours = Number(course.estimatedHours || 0);
  return (
                      <article
                        key={course.id}
                        className={listing.courseCard}
                        onMouseEnter={() => prefetchProgramme(course.slug)}
                        onFocus={() => prefetchProgramme(course.slug)}
                      >
                        <div className={listing.courseCardInner}>
                          <Link
                            href={`/programmes/${course.slug}`}
                            className={listing.courseArt}
                            style={{ background: courseTheme.bg }}
                          >
                            <img
                              src={thumbSrc}
                              alt=""
                              className={listing.courseArtImg}
                              width={960}
                              height={540}
                              loading="lazy"
                              decoding="async"
                            />
                            <span className={listing.courseArtMeta}>
                              {formatLabel(course.style)} · {formatLabel(course.format)}
                            </span>
                            <span className={listing.courseArtTag}>
                              {course.category?.name || pageConfig.cardDefaultCategoryLabel}
                            </span>
                          </Link>

                          <div className={listing.courseBody}>
                            <div className={listing.courseKickerRow}>
                              <span className={listing.courseTrack}>
                                {pageConfig.cardTrackPrefix} {String(pageStartIdx + idx + 1).padStart(2, '0')}
                              </span>
                              <span className={`${ui.badge} ${ui.badgeOutline}`}>
                                {formatLabel(course.level)}
                              </span>
                              {course.isOfficial && (
                                <span className={`${ui.badge} ${ui.badgeBestseller}`}>{pageConfig.cardOfficialBadge}</span>
                              )}
                              {enrolled && (
                                <span className={`${ui.badge} ${ui.badgeSuccess}`}>{pageConfig.cardEnrolledBadge}</span>
                              )}
                              {course.priceInr === 0 && (
                                <span className={`${ui.badge} ${ui.badgeSuccess}`}>{pageConfig.cardFreeBadge}</span>
                              )}
                            </div>

                            {enrolled && (
                              <p className={listing.courseEnrolledNote}>
                                {pageConfig.cardEnrolledNote}
                              </p>
                            )}

                            <h3 className={listing.courseTitle}>
                              <Link href={`/programmes/${course.slug}`}>
                                {course.title}
                              </Link>
                            </h3>

                            {course.subtitle && (
                              <p className={listing.courseSubtitle}>
                                {course.subtitle}
                              </p>
                            )}

                            <div className={listing.courseMetaRow}>
                              <span className={listing.metaPill}>
                                {course.educator.fullName}
                                {course.educator.verified && (
                                  <SealCheck
                                    size={14}
                                    weight="fill"
                                    color="var(--color-success)"
                                    aria-label="Verified educator"
                                  />
                                )}
                              </span>
                              <span className={`${listing.metaPill} tabular`}>
                                <strong>
                                  {course.ratingCount > 0 && course.ratingAvg
                                    ? Number(course.ratingAvg).toFixed(1)
                                    : 'New'}
                                </strong>
                                <Star size={13} weight="fill" color="var(--color-rating-star)" aria-hidden="true" />
                                ({course.ratingCount || 0})
                              </span>
                              <span className={`${listing.metaPill} tabular`}>
                                {modCount} {modCount === 1 ? 'module' : 'modules'}
                              </span>
                              <span className={`${listing.metaPill} tabular`}>
                                {lesCount} {lesCount === 1 ? 'lesson' : 'lessons'}
                              </span>
                              {estHours > 0 && (
                                <span className={`${listing.metaPill} tabular`}>
                                  {estHours} {estHours === 1 ? 'hr' : 'hrs'}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className={listing.courseFooter}>
                            <strong
                              className={`${listing.coursePrice} ${
                                course.priceInr === 0 ? listing.coursePriceFree : ''
                              }`}
                            >
                              {formatPriceInr(course.priceInr, pageConfig.cardFreePriceLabel)}
                            </strong>
                            <div className={listing.courseActions}>
                              {enrolled ? (
                                <>
                                  <Link href={`/programmes/${course.slug}`} className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
                                    {pageConfig.cardViewSyllabusLabel}
                                  </Link>
                                  <Link href={`/learn/${course.slug}`} className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}>
                                    {pageConfig.cardOpenPlayerLabel}
                                  </Link>
                                </>
                              ) : (
                                <>
                                  <Link href={`/programmes/${course.slug}`} className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
                                    {pageConfig.cardViewSyllabusLabel}
                                  </Link>
                                  {course.priceInr > 0 && (
                                    inCart ? (
                                      <Link href="/cart" className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}>
                                        {pageConfig.cardInBagLabel}
                                      </Link>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => addItem(course)}
                                        className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                                      >
                                        {pageConfig.cardAddToBagLabel}
                                      </button>
                                    )
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {isOfficial && officialCourse?.modules?.length > 0 && course.slug === officialCourse.slug && (
                          <div className={listing.accordionBand}>
                            <button
                              type="button"
                              aria-expanded={modulesOpen}
                              onClick={() => setModulesOpen((prev) => !prev)}
                              className={listing.accordionBtn}
                            >
                              <span>{`${officialCourse.modules.length}-${pageConfig.cardModulesSuffix}`}</span>
                              {modulesOpen ? <CaretUp size={18} /> : <CaretDown size={18} />}
                            </button>
                            {modulesOpen && (
                              <div className={listing.moduleGrid}>
                                {officialCourse.modules.map((mod, mIdx) => (
                                  <div key={mod.id} className={listing.moduleTile}>
                                    <div className={ui.mono} style={{ color: 'var(--color-primary)' }}>
                                      {String(mIdx + 1).padStart(2, '0')}
                                    </div>
                                    <strong style={{ fontSize: '0.92rem', display: 'block' }}>
                                      {mod.title.replace(/^\d+\.\s*/, '')}
                                    </strong>
                                    {mod.summary && (
                                      <span className={ui.muted} style={{ fontSize: '0.8rem' }}>
                                        {mod.summary}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  });
                })()}

                {!loading && ownershipTotal > 0 && (
                  <Pagination
                    page={safePage}
                    totalPages={ownershipTotalPages}
                    totalItems={ownershipTotal}
                    pageSize={pageSize}
                    pageSizeOptions={[6, 10, 20]}
                    onPageChange={(nextPage) => {
                      setPage(nextPage);
                      const el = document.getElementById('included-courses');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    onPageSizeChange={(nextSize) => {
                      setPageSize(nextSize);
                      setPage(1);
                    }}
                    itemLabel="programmes"
                    idPrefix="programmes-pg"
                    standalone
                  />
                )}
              </div>
            </div>
            )}
          </div>
        </section>

        {/* 5. Certificate Record Band (CMS-managed) */}
        {!pageConfig && !pageConfigError && <ProgrammesCertSkeleton />}
        {pageConfig && (
          <section className={listing.certBand} aria-labelledby="cert-band-heading">
            <div className={ui.container}>
              <div className={listing.certSplit}>
                <div>
                  <h2 id="cert-band-heading" className={listing.headlineLg} style={{ marginBottom: '10px' }}>
                    {pageConfig.certHeading}
                  </h2>
                  <p className={ui.muted} style={{ fontSize: '1.02rem', marginBottom: '18px' }}>
                    {pageConfig.certBody}
                  </p>
                  <Link href="/register" className={`${ui.btn} ${ui.btnPrimary}`}>
                    {pageConfig.certCtaLabel}
                  </Link>
                </div>
                <div className={ui.cardBox}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-outline-variant)', paddingBottom: '10px', marginBottom: '12px' }}>
                    <strong>{pageConfig.certCardBrand}</strong>
                    <span className={`${ui.badge} ${ui.badgeSuccess}`}>{pageConfig.certCardBadge}</span>
                  </div>
                  <h3 style={{ marginBottom: '6px' }}>{pageConfig.certCardTitle}</h3>
                  <p className={ui.muted} style={{ marginBottom: '10px' }}>
                    {pageConfig.certCardMeta}
                  </p>
                  <p className={ui.mono} style={{ fontSize: '0.76rem', color: 'var(--color-on-surface-variant)', marginBottom: 0 }}>
                    {pageConfig.certCardDisclaimer}
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 6. FAQ Accordion (CMS-managed) */}
        {!pageConfig && !pageConfigError && <ProgrammesFaqSkeleton />}
        {pageConfig?.faqs?.length > 0 && (
          <section className={listing.bandWhite} style={{ borderBottom: 'none' }} aria-labelledby="listing-faq-heading">
            <div className={ui.container}>
              <h2 id="listing-faq-heading" className={listing.headlineLg}>
                {pageConfig.faqHeading}
              </h2>
              <div className={listing.faqList}>
                {pageConfig.faqs.map((item, idx) => {
                  const isOpen = openFaq === idx;
  return (
                    <div key={`${item.q}-${idx}`} className={listing.faqRow}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                        className={listing.faqBtn}
                      >
                        <span>{item.q}</span>
                        {isOpen ? <CaretUp size={18} /> : <CaretDown size={18} />}
                      </button>
                      {isOpen && (
                        <p className={ui.muted} style={{ marginTop: '8px', marginBottom: 0, maxWidth: '70ch' }}>
                          {item.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}

/**
 * Programmes listing page built around the bespoke Practice Desk editorial-finance palette.
 */
export default function ProgrammesPage() {
  return (
    <Suspense
      fallback={
        <>
          <TopBar />
          <main id="main-content" data-page-loading="true">
            <ProgrammesListingSkeleton />
          </main>
          <Footer />
        </>
      }
    >
      <ListingInner />
    </Suspense>
  );
}
