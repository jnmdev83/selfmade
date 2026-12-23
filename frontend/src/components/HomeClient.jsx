'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import HomeLiveChart from './HomeLiveChart';
import UpcomingWebinarsStrip from './UpcomingWebinarsStrip';
import TopBar from './TopBar';
import Footer from './Footer';
import MobileCarousel from './MobileCarousel';
import { Skeleton } from './Skeleton';
import { apiRequest, peekApiCache } from '../lib/api-client';
import { useAuth } from '../lib/auth-context';
import { useCart } from '../lib/cart-context';
import { getTrackTheme } from '../lib/track-themes';
import s from '../app/page.module.css';

function WhoCardIcon({ iconKey }) {
  if (iconKey === 'briefcase') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="7" width="18" height="13" rx="2.2" />
        <path d="M8 7V5.5A1.5 1.5 0 019.5 4h5A1.5 1.5 0 0116 5.5V7" />
        <path d="M3 12.5h18" />
      </svg>
    );
  }
  if (iconKey === 'trending') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 17l5-5 4 3 6-7" />
        <path d="M14 8h4v4" />
        <path d="M4 20h16" />
        <path d="M6 20v-2M10 20v-4M14 20v-3M18 20v-6" />
      </svg>
    );
  }
  if (iconKey === 'users') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="9" cy="8.5" r="3" />
        <path d="M3.5 19c0-3 2.5-5.2 5.5-5.2s5.5 2.2 5.5 5.2" />
        <circle cx="16.5" cy="9.5" r="2.3" />
        <path d="M16.2 14.3c2.4.2 4.3 2 4.3 4.7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 10L12 5 2 10l10 5 10-5z" />
      <path d="M6 12.5V17c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4.5" />
      <path d="M22 10v5" />
    </svg>
  );
}

function StepIcon({ iconKey }) {
  if (iconKey === 'chart') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 19h16" />
        <path d="M6 15l4-5 4 3 4-6" />
      </svg>
    );
  }
  if (iconKey === 'journal') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="5" y="4" width="14" height="16" rx="2" />
        <path d="M9 9h6M9 13h6M9 17h4" />
      </svg>
    );
  }
  if (iconKey === 'repeat') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 12a9 9 0 109-9" />
        <path d="M3 4v5h5" />
        <path d="M12 8v4l3 2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5a2 2 0 012-2h12v16H6a2 2 0 00-2 2z" />
      <path d="M4 19V5" />
      <path d="M9 8h6" />
    </svg>
  );
}

/**
 * Practice Desk homepage hydrated strictly from PostgreSQL CMS (`page:home`), categories, and courses.
 * Intentionally contains zero hardcoded fallback text, images, or chart settings.
 */
export default function HomeClient({
  initialHomeConfig = null,
  initialHomeConfigError = '',
  initialCategories = [],
  initialCourses = [],
  initialWebinars = [],
}) {
  const { user } = useAuth();
  const { isEnrolledCourse } = useCart();

  const [homeConfig, setHomeConfig] = useState(initialHomeConfig);
  const [homeConfigError, setHomeConfigError] = useState(initialHomeConfigError);
  const [categories, setCategories] = useState(initialCategories);
  const [courses, setCourses] = useState(initialCourses);
  const [loading, setLoading] = useState(initialCategories.length === 0);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [replayDateLabel, setReplayDateLabel] = useState('');

  useEffect(() => {
    if (initialHomeConfig) return undefined;
    let active = true;
    apiRequest('/public/pages/home', { fresh: true, skipAuthRefresh: true })
      .then((res) => {
        if (!active) return;
        if (res?.config) {
          setHomeConfig(res.config);
          setHomeConfigError('');
        } else {
          setHomeConfigError('Homepage configuration (`page:home`) was not returned by the API.');
        }
      })
      .catch((err) => {
        if (!active) return;
        setHomeConfigError(err?.message || 'Could not load homepage configuration.');
      });
    return () => {
      active = false;
    };
  }, [initialHomeConfig]);

  useEffect(() => {
    if (initialCategories.length > 0 && initialCourses.length > 0) {
      return undefined;
    }

    let active = true;
    async function loadCatalogue() {
      const cachedCats = peekApiCache('/categories');
      const cachedCourses = peekApiCache('/courses?limit=30&sort=featured');
      if (cachedCats?.categories) {
        setCategories(cachedCats.categories);
        setLoading(false);
      }
      if (cachedCourses?.courses) {
        setCourses(cachedCourses.courses);
      }

      const [catRes, courseRes] = await Promise.allSettled([
        apiRequest('/categories', { skipAuthRefresh: true }),
        apiRequest('/courses?limit=30&sort=featured', { skipAuthRefresh: true }),
      ]);

      if (!active) return;
      if (catRes.status === 'fulfilled') {
        setCategories(catRes.value.categories || []);
        setLoadError('');
      } else if (!cachedCats?.categories && initialCategories.length === 0) {
        setLoadError(catRes.reason?.message || 'Could not load learning tracks.');
      }
      if (courseRes.status === 'fulfilled') {
        setCourses(courseRes.value.courses || []);
      }
      setLoading(false);
    }

    loadCatalogue();
    return () => {
      active = false;
    };
  }, [initialCategories.length, initialCourses.length]);

  const allTracks = useMemo(() => {
    return categories.map((cat, idx) => {
      const trackCourses = courses.filter((c) => c.category?.slug === cat.slug);
      const totalLessons = trackCourses.reduce(
        (sum, c) => sum + Number(c.syllabusShape?.lessonCount || 0),
        0
      );
      const totalHours = trackCourses.reduce(
        (sum, c) => sum + Number(c.estimatedHours || 0),
        0
      );
      const enrolledInTrack = user
        ? trackCourses.filter((c) => isEnrolledCourse(c)).length
        : 0;
      return {
        ...cat,
        number: idx + 1,
        theme: getTrackTheme(cat.slug, idx, {
          imageUrl: cat.imageUrl,
          accentColor: cat.accentColor,
        }),
        trackCourses,
        courseCount: Number(cat.courseCount ?? trackCourses.length),
        totalLessons,
        totalHours,
        enrolledInTrack,
      };
    });
  }, [categories, courses, user, isEnrolledCourse]);

  const filteredTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allTracks;
    return allTracks.filter((track) => {
      const inTrack = `${track.name || ''} ${track.description || ''}`.toLowerCase().includes(q);
      if (inTrack) return true;
      return track.trackCourses.some((c) =>
        `${c.title || ''} ${c.subtitle || ''} ${c.educator?.fullName || ''}`
          .toLowerCase()
          .includes(q)
      );
    });
  }, [allTracks, query]);

  const totalCoursesCount = courses.length || allTracks.reduce((sum, t) => sum + t.courseCount, 0);

  useEffect(() => {
    if (!homeConfig || typeof window === 'undefined') return;
    let pendingId = '';
    try {
      pendingId = window.sessionStorage.getItem('pd_pending_section') || '';
      if (pendingId) window.sessionStorage.removeItem('pd_pending_section');
    } catch {
      pendingId = '';
    }
    const rawHash = window.location.hash ? window.location.hash.slice(1) : '';
    const targetId = pendingId || rawHash;
    if (!targetId) return;
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    const target = document.getElementById(targetId);
    if (target) {
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [homeConfig]);

  function handleCtaClick(event, href) {
    if (href && href.startsWith('#')) {
      event.preventDefault();
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      const id = href.slice(1);
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  if (!homeConfig) {
    return (
      <div className={s.hpRoot} id="top">
        <TopBar searchValue={query} onSearchChange={(val) => setQuery(val)} />
        <main id="main-content" className={s.wrap} style={{ paddingTop: '64px', paddingBottom: '64px' }}>
          <div className={s.riskBox} role="alert">
            <div>
              <strong>Homepage content unavailable</strong>
              <p>{homeConfigError || 'No `page:home` record is loaded from PostgreSQL.'}</p>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const {
    hero,
    heroChart,
    whoSection,
    tracksSection,
    howSection,
    journalSection,
    faqSection,
    riskSection,
    ctaSection,
  } = homeConfig;

  return (
    <div className={s.hpRoot} id="top">
      <TopBar searchValue={query} onSearchChange={(val) => setQuery(val)} />

      <main id="main-content">
        {/* Hero */}
        <section className={s.hero}>
          <div className={s.heroBg}>
            <img
              src={hero.backgroundImageUrl}
              alt={hero.backgroundImageAlt}
              loading="eager"
              decoding="async"
              fetchPriority="high"
            />
          </div>

          <div className={`${s.wrap} ${s.heroInner}`}>
            <div>
              <h1>{hero.headline}</h1>
              <div className={s.heroActions}>
                {hero.primaryCtaHref?.startsWith('#') ? (
                  <button
                    type="button"
                    onClick={(e) => handleCtaClick(e, hero.primaryCtaHref)}
                    className={`${s.btn} ${s.btnPurple}`}
                  >
                    {hero.primaryCtaLabel}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </button>
                ) : (
                  <a
                    href={hero.primaryCtaHref}
                    onClick={(e) => handleCtaClick(e, hero.primaryCtaHref)}
                    className={`${s.btn} ${s.btnPurple}`}
                  >
                    {hero.primaryCtaLabel}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </a>
                )}
                {hero.secondaryCtaHref?.startsWith('#') ? (
                  <button
                    type="button"
                    onClick={(e) => handleCtaClick(e, hero.secondaryCtaHref)}
                    className={`${s.btn} ${s.btnGhost}`}
                  >
                    {hero.secondaryCtaLabel}
                  </button>
                ) : (
                  <a
                    href={hero.secondaryCtaHref}
                    onClick={(e) => handleCtaClick(e, hero.secondaryCtaHref)}
                    className={`${s.btn} ${s.btnGhost}`}
                  >
                    {hero.secondaryCtaLabel}
                  </a>
                )}
              </div>
            </div>

            <div className={s.screen} aria-label={heroChart.ariaLabel}>
              <div className={s.screenBar}>
                <span className={s.dots}><i /><i /><i /></span>
                <span className={s.sym}>{heroChart.symbol}</span>
                <span>{heroChart.timeframeLabel}</span>
                <span className={s.live}>
                  {replayDateLabel
                    ? `${heroChart.replayBadgePrefix} · ${replayDateLabel}`
                    : heroChart.replayBadgePrefix}
                </span>
              </div>
              <HomeLiveChart
                chartConfig={heroChart}
                className={s.chartLive}
                onReplayDate={setReplayDateLabel}
              />
            </div>
          </div>
        </section>

        {/* Upcoming Live Webinars */}
        <UpcomingWebinarsStrip initialWebinars={initialWebinars} />

        {/* Who it's for */}
        <section id="who" className={`${s.section} ${s.deferSection}`}>
          <div className={s.wrap}>
            <div className={s.head}>
              <div>
                <div className={s.eyebrow}>{whoSection.eyebrow}</div>
                <h2 className={s.sectionTitleGap}>{whoSection.heading}</h2>
                <p className={s.lede}>{whoSection.subheading}</p>
              </div>
            </div>

            <MobileCarousel gridClassName={s.who} label={whoSection.carouselLabel} slideWidth="78%">
              {whoSection.cards.map((card) => (
                <div key={card.id} className={s.whoCard}>
                  <div className={s.whoCardMedia}>
                    <img
                      src={card.imageUrl}
                      alt={card.imageAlt}
                      width={329}
                      height={504}
                      loading="lazy"
                      decoding="async"
                      style={{ '--who-mobile-pos': card.objectPositionMobile }}
                    />
                  </div>
                  <div className={s.whoCardBody}>
                    <div className={s.whoIcon} style={{ color: card.iconColor }} aria-hidden="true">
                      <WhoCardIcon iconKey={card.iconKey} />
                    </div>
                    <h3>{card.title}</h3>
                    <p>{card.description}</p>
                  </div>
                </div>
              ))}
            </MobileCarousel>
          </div>
        </section>

        {/* Numbered Learning Tracks (CMS categories + courses) */}
        <section id="programmes" className={`${s.sectionNoTop} ${s.deferSection}`}>
          <div className={s.wrap}>
            <div className={s.tracksHead}>
              <div>
                <div className={s.eyebrow}>{tracksSection.eyebrow}</div>
                <h2 className={s.sectionTitleGap}>{tracksSection.heading}</h2>
                <p className={s.lede}>{tracksSection.subheading}</p>
              </div>

              <div className={s.tracksSummary}>
                <span>
                  <b>{allTracks.length}</b> {allTracks.length === 1 ? 'path' : 'paths'} ·{' '}
                  <b>{totalCoursesCount}</b> {totalCoursesCount === 1 ? 'course' : 'courses'}
                </span>
                <Link href={tracksSection.browseAllHref} className={s.tracksAllLink}>
                  {tracksSection.browseAllLabel}
                </Link>
              </div>
            </div>

            {loading ? (
              <div className={s.tracksGrid} role="status" aria-busy="true" aria-label={tracksSection.loadingAriaLabel}>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <div key={i} className={s.trackCard}>
                    <Skeleton
                      width="100%"
                      height="auto"
                      radius={13}
                      style={{ aspectRatio: '16 / 9', marginBottom: '14px' }}
                    />
                    <div className={s.trackBody}>
                      <Skeleton width="72%" height={20} radius={5} />
                      <Skeleton width="48%" height={13} radius={4} />
                      <Skeleton width="100%" height={13} radius={4} />
                      <Skeleton width="90%" height={13} radius={4} />
                      <div className={s.trackFooter}>
                        <Skeleton width={92} height={15} radius={4} />
                        <Skeleton width={40} height={13} radius={4} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : loadError ? (
              <div className={s.tracksEmpty} role="alert">
                {loadError}
              </div>
            ) : filteredTracks.length === 0 ? (
              <div className={s.tracksEmpty}>
                <p style={{ marginBottom: '12px' }}>
                  {tracksSection.emptySearchPrefix} &ldquo;{query}&rdquo;.
                </p>
                <Link href={`/programmes?q=${encodeURIComponent(query.trim())}`} className={s.tracksAllLink}>
                  {tracksSection.emptySearchCtaPrefix} &ldquo;{query}&rdquo; →
                </Link>
              </div>
            ) : (
              <MobileCarousel gridClassName={s.tracksGrid} label={tracksSection.carouselLabel} slideWidth="84%">
                {filteredTracks.map((track, idx) => (
                  <Link
                    key={track.id}
                    href={`/programmes?category=${encodeURIComponent(track.slug)}`}
                    className={s.trackCard}
                    style={{
                      '--track-accent': track.accentColor || track.theme.accent,
                      '--track-text': track.accentColor || track.theme.textAccent || track.theme.accent,
                      '--track-bg': track.theme.bg,
                    }}
                  >
                    <div className={s.trackArt}>
                      <img
                        src={track.imageUrl || track.theme.image}
                        alt=""
                        width={960}
                        height={540}
                        loading={idx < 4 ? 'eager' : 'lazy'}
                        decoding="async"
                        fetchPriority={idx === 0 ? 'high' : undefined}
                      />
                      <span className={s.trackPill}>
                        <span className={s.trackPillDot} aria-hidden="true" />
                        <span>{`${tracksSection.pathBadgePrefix} ${String(track.number).padStart(2, '0')}`}</span>
                      </span>
                      <span className={s.trackPlay} aria-hidden="true">
                        <svg viewBox="0 0 16 16" fill="currentColor">
                          <path d="M4 2.8v10.4L13 8 4 2.8z" />
                        </svg>
                      </span>
                    </div>

                    <div className={s.trackBody}>
                      <h3 className={s.trackTitle}>{track.name}</h3>
                      <div className={s.trackMeta}>
                        {track.courseCount > 0 ? (
                          <span>
                            {track.courseCount} {track.courseCount === 1 ? 'course' : 'courses'}
                            {track.totalLessons > 0
                              ? ` · ${track.totalLessons} ${track.totalLessons === 1 ? 'lesson' : 'lessons'}`
                              : ''}
                            {track.totalHours > 0 ? ` · ${Math.round(track.totalHours)} hrs` : ''}
                          </span>
                        ) : (
                          <span className={s.trackSoonPill}>{tracksSection.comingSoonLabel}</span>
                        )}
                        {track.enrolledInTrack > 0 && (
                          <span className={s.trackEnrolledPill}>
                            {track.enrolledInTrack} {tracksSection.enrolledPillSuffix}
                          </span>
                        )}
                      </div>
                      <p className={s.trackDesc}>{track.description || ''}</p>
                      <div className={s.trackFooter}>
                        <span className={s.trackLink}>
                          {tracksSection.explorePathLabel} <span aria-hidden="true">→</span>
                        </span>
                        <span className={s.trackFooterCount}>
                          {String(track.number).padStart(2, '0')} / {String(allTracks.length).padStart(2, '0')}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </MobileCarousel>
            )}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className={`${s.sectionCompactTop} ${s.deferSection}`}>
          <div className={s.wrap}>
            <div className={s.head}>
              <div>
                <div className={s.eyebrow}>{howSection.eyebrow}</div>
                <h2 className={s.sectionTitleGap}>{howSection.heading}</h2>
              </div>
            </div>

            <MobileCarousel gridClassName={s.steps} label={howSection.carouselLabel} slideWidth="84%">
              {howSection.steps.map((step, idx) => (
                <div key={`${step.number}-${idx}`} className={s.step}>
                  <div className={s.ic}>
                    <StepIcon iconKey={step.iconKey} />
                  </div>
                  <div className={s.num}>{step.number}</div>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </div>
              ))}
            </MobileCarousel>
          </div>
        </section>

        {/* Trade journal feature */}
        <section className={`${s.sectionCompactTop} ${s.deferSection}`}>
          <div className={`${s.wrap} ${s.feature}`}>
            <div className={s.featurePhoto}>
              <img
                src={journalSection.imageUrl}
                alt={journalSection.imageAlt}
                width={800}
                height={640}
                loading="lazy"
                decoding="async"
              />
            </div>

            <div>
              <div className={s.eyebrow}>{journalSection.eyebrow}</div>
              <h2 className={s.sectionTitleGap}>{journalSection.heading}</h2>
              <p className={s.lede}>{journalSection.subheading}</p>
              <ul className={s.checks}>
                {journalSection.checklist.map((item, idx) => (
                  <li key={`chk-${idx}`}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12l5 5L20 7" />
                    </svg>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className={`${s.sectionCompactTop} ${s.deferSection}`}>
          <div className={`${s.wrap} ${s.faqWrap}`}>
            <div>
              <div className={s.eyebrow}>{faqSection.eyebrow}</div>
              <h2 className={s.sectionTitleGap}>{faqSection.heading}</h2>
              <p className={s.lede}>
                {faqSection.subheadingPrefix}{' '}
                <Link
                  href={faqSection.contactLinkHref}
                  style={{ color: 'var(--color-primary)', fontWeight: 600 }}
                >
                  {faqSection.contactLinkLabel}
                </Link>
              </p>
            </div>

            <div className={s.faq}>
              {faqSection.items.map((item, idx) => (
                <details key={`faq-${idx}`} open={idx === 0}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Risk disclosure */}
        <section className={`${s.sectionRisk} ${s.deferSection}`}>
          <div className={s.wrap}>
            <div className={s.riskBox}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3l9 16H3z" />
                <path d="M12 10v4M12 17h.01" />
              </svg>
              <div>
                <strong>{riskSection.title}</strong>
                {riskSection.paragraphs.map((p, idx) => (
                  <p key={`rk-${idx}`}>{p}</p>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* CTA banner */}
        <section className={`${s.sectionNoTop} ${s.deferSection}`}>
          <div className={s.wrap}>
            <div className={s.ctaBox}>
              <div>
                <h2>{ctaSection.heading}</h2>
                <p>{ctaSection.subheading}</p>
              </div>
              <a
                href={ctaSection.buttonHref}
                onClick={(e) => handleCtaClick(e, ctaSection.buttonHref)}
                className={`${s.btn} ${s.btnLight}`}
              >
                {ctaSection.buttonLabel}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
