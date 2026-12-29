'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowSquareOut,
  BookOpen,
  CalendarCheck,
  CaretRight,
  Certificate,
  Clock,
  Globe,
  GraduationCap,
  MapPin,
  SealCheck,
  ShieldCheck,
  Star,
} from '@phosphor-icons/react';
import TopBar from '../../../components/TopBar';
import Footer from '../../../components/Footer';
import { DetailPageSkeleton } from '../../../components/Skeleton';
import MentorPortrait from '../../../components/MentorPortrait';
import { apiRequest, peekApiCache } from '../../../lib/api-client';
import { useCart } from '../../../lib/cart-context';
import { getPortraitIndex } from '../../../lib/mentors';
import ui from '../../../styles/ui.module.css';
import profile from './page.module.css';

function formatVerifiedDate(isoDate) {
  if (!isoDate) return '';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatPriceInr(amount, freeLabel) {
  const numeric = Number(amount || 0);
  if (numeric <= 0) return freeLabel;
  return `₹${numeric.toLocaleString('en-IN')}`;
}

function EducatorProfileInner() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addItem, isInCart, isEnrolledCourse } = useCart();

  const educatorId = typeof params?.id === 'string' ? params.id : '';
  const slotParam = searchParams.get('slot');

  const [pageConfig, setPageConfig] = useState(null);
  const [pageConfigError, setPageConfigError] = useState('');
  const [educator, setEducator] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest('/public/pages/educator-detail', { fresh: true, skipAuthRefresh: true })
      .then((res) => {
        if (!active) return;
        if (res?.config) {
          setPageConfig(res.config);
          setPageConfigError('');
        } else {
          setPageConfigError('Educator profile CMS config (page:educator-detail) is unavailable.');
        }
      })
      .catch((err) => {
        if (active) setPageConfigError(err.message || 'Could not load educator profile CMS config.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!educatorId) return;
    let active = true;

    async function loadEducator() {
      setLoading(true);
      setErrorMsg('');

      const path = `/educators/${educatorId}`;
      const cached = peekApiCache(path);
      if (cached?.educator && active) {
        setEducator(cached.educator);
        setLoading(false);
      }
      try {
        const res = await apiRequest(path, { skipAuthRefresh: true });
        if (active) {
          setEducator(res.educator || null);
        }
      } catch (err) {
        if (active && !cached?.educator) {
          setErrorMsg(err.message || 'Verified educator profile could not be loaded.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadEducator();
    return () => {
      active = false;
    };
  }, [educatorId]);

  const portraitSlot = getPortraitIndex(educatorId, slotParam);
  const publishedCourses = educator?.courses || [];
  const verifiedDateStr = formatVerifiedDate(educator?.verifiedAt);

  return (
    <>
      <TopBar />
      <main id="main-content" data-page-loading={loading || (!pageConfig && !pageConfigError) ? 'true' : undefined}>
        {pageConfigError && !pageConfig ? (
          <div className={ui.container} style={{ padding: '32px var(--gutter-lg)' }}>
            <div className={ui.errorBox} role="alert">{pageConfigError}</div>
          </div>
        ) : loading || !pageConfig ? (
          <DetailPageSkeleton />
        ) : errorMsg || !educator ? (
          <div className={ui.container} style={{ padding: '48px var(--gutter-lg)' }}>
            <div className={ui.cardBox}>
              <h1 style={{ fontSize: '1.45rem', marginBottom: '8px' }}>
                {pageConfig.unavailableHeading}
              </h1>
              <p className={ui.muted} style={{ marginBottom: '16px' }}>
                {errorMsg || pageConfig.unavailableFallbackText}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <Link href="/educators" className={`${ui.btn} ${ui.btnPrimary}`}>
                  {pageConfig.browseMentorsCta}
                </Link>
                <Link href="/" className={`${ui.btn} ${ui.btnSecondary}`}>
                  {pageConfig.returnHomeCta}
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <>
            <section className={profile.banner} aria-labelledby="educator-name">
              <div className={profile.bannerInner}>
                <nav className={profile.breadcrumbs} aria-label="Breadcrumb">
                  <Link href="/">{pageConfig.homeBreadcrumbLabel}</Link>
                  <CaretRight size={13} aria-hidden="true" />
                  <Link href="/educators">{pageConfig.mentorsBreadcrumbLabel}</Link>
                  <CaretRight size={13} aria-hidden="true" />
                  <span>{educator.fullName}</span>
                </nav>

                <div className={profile.heroRow}>
                  <div className={profile.avatarBox}>
                    <MentorPortrait
                      slot={portraitSlot}
                      name={educator.fullName}
                      photoUrl={educator.photoUrl}
                    />
                  </div>

                  <div>
                    <div className={profile.badgeRow}>
                      <span className={profile.verifiedPill}>
                        <SealCheck size={14} weight="fill" aria-hidden="true" />
                        {pageConfig.verifiedFacultyBadge}
                      </span>

                      {educator.sebiRegistered ? (
                        <span className={profile.sebiPill}>
                          {pageConfig.sebiRegisteredBadge}
                          {educator.sebiRegistrationNo ? ` · ${educator.sebiRegistrationNo}` : ''}
                        </span>
                      ) : (
                        <span className={profile.educatorOnlyPill}>
                          {pageConfig.educatorOnlyBadge}
                        </span>
                      )}
                    </div>

                    <h1 id="educator-name" className={profile.heroName}>
                      {educator.fullName}
                    </h1>

                    {educator.headline && (
                      <p className={profile.heroHeadline}>{educator.headline}</p>
                    )}

                    <div className={profile.metricsStrip}>
                      <div>
                        <span className={profile.metricLabel}>{pageConfig.metricRatingLabel}</span>
                        <span className={`${profile.metricValue} tabular`}>
                          <span>
                            {educator.ratingCount > 0 && educator.ratingAvg
                              ? Number(educator.ratingAvg).toFixed(1)
                              : pageConfig.newRatingLabel}
                          </span>
                          <Star size={16} weight="fill" color="#D98E14" aria-hidden="true" />
                          <span style={{ fontWeight: 400, fontSize: '0.84rem', color: '#B8C4CE' }}>
                            ({educator.ratingCount || 0})
                          </span>
                        </span>
                      </div>

                      <div>
                        <span className={profile.metricLabel}>{pageConfig.metricExperienceLabel}</span>
                        <span className={`${profile.metricValue} tabular`}>
                          <Clock size={16} aria-hidden="true" />
                          <span>{educator.tradingExperienceYears} {pageConfig.yearsSuffix}</span>
                        </span>
                      </div>

                      <div>
                        <span className={profile.metricLabel}>{pageConfig.metricLanguagesLabel}</span>
                        <span className={profile.metricValue}>
                          <Globe size={16} aria-hidden="true" />
                          <span>{(educator.languages || []).join(', ')}</span>
                        </span>
                      </div>

                      <div>
                        <span className={profile.metricLabel}>{pageConfig.metricCoursesLabel}</span>
                        <span className={`${profile.metricValue} tabular`}>
                          <BookOpen size={16} aria-hidden="true" />
                          <span>{publishedCourses.length}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className={profile.bodyGrid}>
              <div className={profile.mainCol}>
                <article className={profile.sectionCard}>
                  <h2 className={profile.sectionHeading}>{pageConfig.bioHeading}</h2>
                  <p className={profile.prose}>{educator.biography}</p>

                  {educator.teachingExperience && (
                    <p className={profile.prose}>
                      <strong>{pageConfig.teachingBackgroundLabel}</strong> {educator.teachingExperience}
                    </p>
                  )}

                  {educator.methodSummary && (
                    <div className={profile.methodQuote}>
                      <span className={profile.methodLabel}>{pageConfig.methodLabel}</span>
                      <p className={profile.prose}>{educator.methodSummary}</p>
                    </div>
                  )}
                </article>

                <article className={profile.sectionCard}>
                  <h2 className={profile.sectionHeading}>{pageConfig.credentialsHeading}</h2>

                  {educator.specialisations?.length > 0 && (
                    <div style={{ marginBottom: '18px' }}>
                      <div className={ui.muted} style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                        {pageConfig.focusAreasLabel}
                      </div>
                      <div className={profile.tagRow}>
                        {educator.specialisations.map((spec) => (
                          <span key={spec} className={profile.topicTag}>
                            {spec}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {educator.education?.length > 0 && (
                    <div
                      style={{
                        marginBottom:
                          educator.certifications?.length > 0 || educator.websiteUrl ? '18px' : 0,
                      }}
                    >
                      <div className={ui.muted} style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                        {pageConfig.educationLabel}
                      </div>
                      <div className={profile.tagRow}>
                        {educator.education.map((edu) => (
                          <span key={edu} className={profile.certTag}>
                            <GraduationCap size={16} color="var(--color-primary)" aria-hidden="true" />
                            <span>{edu}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {educator.certifications?.length > 0 && (
                    <div style={{ marginBottom: educator.websiteUrl ? '18px' : 0 }}>
                      <div className={ui.muted} style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                        {pageConfig.certificationsLabel}
                      </div>
                      <div className={profile.tagRow}>
                        {educator.certifications.map((cert) => (
                          <span key={cert} className={profile.certTag}>
                            <Certificate size={16} color="var(--color-primary)" aria-hidden="true" />
                            <span>{cert}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {educator.websiteUrl && (
                    <a
                      href={educator.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                    >
                      <span>{pageConfig.externalWebsiteLabel}</span>
                      <ArrowSquareOut size={15} aria-hidden="true" />
                    </a>
                  )}
                </article>

                <article className={profile.sectionCard} aria-labelledby="authored-heading">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      marginBottom: '14px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <h2 id="authored-heading" className={profile.sectionHeading} style={{ margin: 0 }}>
                      {pageConfig.publishedHeadingPrefix} {educator.fullName}
                    </h2>
                    <Link href="/programmes" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
                      {pageConfig.allProgrammesLabel}
                    </Link>
                  </div>

                  {publishedCourses.length === 0 ? (
                    <div className={profile.complianceBox}>{pageConfig.noPublishedCoursesText}</div>
                  ) : (
                    <div className={profile.courseStack}>
                      {publishedCourses.map((course) => {
                        const enrolled = isEnrolledCourse(course);
                        const inBag = !enrolled && isInCart(course.slug);
                        return (
                          <div key={course.id} className={profile.courseRow}>
                            <div className={profile.courseInfo}>
                              <div className={profile.courseMetaRow}>
                                {enrolled && (
                                  <span className={`${ui.badge} ${ui.badgeSuccess}`}>
                                    {pageConfig.enrolledBadge}
                                  </span>
                                )}
                                <span className={`${ui.badge} ${ui.badgeSuccess}`}>{course.level}</span>
                                <span className={`${ui.badge} ${ui.badgeOutline}`}>{course.style}</span>
                                <span className={`${ui.badge} ${ui.badgeOutline}`}>{course.format}</span>
                              </div>
                              <h3 className={profile.courseTitle}>
                                <Link href={`/programmes/${course.slug}`}>{course.title}</Link>
                              </h3>
                              {enrolled && (
                                <p style={{ margin: '2px 0', fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-success)' }}>
                                  {pageConfig.alreadyEnrolledNote}
                                </p>
                              )}
                              {course.subtitle && (
                                <p className={ui.muted} style={{ marginBottom: 0, fontSize: '0.88rem' }}>
                                  {course.subtitle}
                                </p>
                              )}
                            </div>

                            <div className={profile.courseActions}>
                              <span className={`${profile.priceValue} tabular`}>
                                {formatPriceInr(course.priceInr, pageConfig.freePriceLabel)}
                              </span>
                              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <Link
                                  href={`/programmes/${course.slug}`}
                                  className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                                >
                                  {pageConfig.inspectSyllabusLabel}
                                </Link>
                                {enrolled ? (
                                  <Link
                                    href={`/learn/${course.slug}`}
                                    className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                                  >
                                    {pageConfig.openPlayerLabel}
                                  </Link>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (inBag) {
                                        router.push('/cart');
                                      } else {
                                        addItem({
                                          ...course,
                                          educator: { fullName: educator.fullName },
                                        });
                                      }
                                    }}
                                    className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                                  >
                                    {inBag ? pageConfig.inBagLabel : pageConfig.addToBagLabel}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              </div>

              <aside className={profile.sidebar} aria-label={pageConfig.verificationHeading}>
                <h2 style={{ fontSize: '1.18rem', margin: 0 }}>{pageConfig.verificationHeading}</h2>

                <ul className={profile.disclosureList}>
                  {educator.city && (
                    <li className={profile.disclosureItem}>
                      <MapPin size={18} color="var(--color-primary)" style={{ flexShrink: 0 }} aria-hidden="true" />
                      <span>{pageConfig.basedInPrefix} {educator.city}, {pageConfig.countrySuffix}</span>
                    </li>
                  )}

                  {verifiedDateStr && (
                    <li className={profile.disclosureItem}>
                      <CalendarCheck size={18} color="var(--color-primary)" style={{ flexShrink: 0 }} aria-hidden="true" />
                      <span>
                        {pageConfig.verifiedOnPrefix} {verifiedDateStr} {pageConfig.verifiedOnSuffix}
                      </span>
                    </li>
                  )}

                  <li className={profile.disclosureItem}>
                    <ShieldCheck size={18} color="var(--color-success)" style={{ flexShrink: 0 }} aria-hidden="true" />
                    <span>
                      {educator.sebiRegistered
                        ? `${pageConfig.sebiDisclosurePrefix} ${educator.sebiRegistrationNo || pageConfig.sebiRegisteredBadge}`
                        : pageConfig.nonSebiDisclosureText}
                    </span>
                  </li>
                </ul>

                <div className={profile.complianceBox}>
                  {pageConfig.complianceBodyText}{' '}
                  <a
                    href={pageConfig.complianceLinkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--color-primary)', textDecoration: 'underline' }}
                  >
                    {pageConfig.complianceLinkLabel}
                  </a>
                  .
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <Link href="/educators" className={`${ui.btn} ${ui.btnPrimary}`}>
                    <ArrowLeft size={16} aria-hidden="true" />
                    <span>{pageConfig.browseMentorsCta}</span>
                  </Link>
                  <Link href="/programmes" className={`${ui.btn} ${ui.btnSecondary}`}>
                    {pageConfig.exploreAllProgrammesLabel}
                  </Link>
                </div>
              </aside>
            </section>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}

/**
 * Individual educator profile route (/educators/[id]) strictly powered by PostgreSQL
 * `page:educator-detail` and GET /api/v1/educators/:id (zero sample/hardcoded fallbacks).
 */
export default function EducatorProfilePage() {
  return (
    <Suspense fallback={<DetailPageSkeleton />}>
      <EducatorProfileInner />
    </Suspense>
  );
}
