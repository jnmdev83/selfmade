'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Clock,
  Globe,
  SealCheck,
  Star,
} from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { CardGridSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import MentorPortrait from '../../components/MentorPortrait';
import { apiRequest, peekApiCache } from '../../lib/api-client';
import { getPortraitIndex } from '../../lib/mentors';
import ui from '../../styles/ui.module.css';
import dir from './page.module.css';

/**
 * Verified Educators Directory (/educators) powered strictly by PostgreSQL `page:educators` + `/educators`.
 * Zero hardcoded fallback copy or filter options.
 */
export default function EducatorsDirectoryPage() {
  const [pageConfig, setPageConfig] = useState(null);
  const [pageConfigError, setPageConfigError] = useState('');
  const [educators, setEducators] = useState([]);
  const [q, setQ] = useState('');
  const [specialisation, setSpecialisation] = useState('');
  const [language, setLanguage] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const edPg = usePagination(educators, {
    initialPageSize: 6,
    resetKey: `${q}|${specialisation}|${language}`,
  });

  useEffect(() => {
    let active = true;
    apiRequest('/public/pages/educators', { fresh: true, skipAuthRefresh: true })
      .then((res) => {
        if (!active) return;
        if (res?.config) {
          setPageConfig(res.config);
          setPageConfigError('');
        } else {
          setPageConfigError('Educators page config (page:educators) is unavailable.');
        }
      })
      .catch((err) => {
        if (active) setPageConfigError(err.message || 'Could not load educators page CMS config.');
      });
    return () => {
      active = false;
    };
  }, []);

  const loadEducators = useCallback(async () => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set('q', q.trim());
    if (specialisation) qs.set('specialisation', specialisation);
    if (language) qs.set('language', language);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const path = `/educators${suffix}`;
    const cached = peekApiCache(path);
    if (cached) {
      setEducators(cached.educators || []);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setErrorMsg('');
    try {
      const res = await apiRequest(path, { skipAuthRefresh: true });
      setEducators(res.educators || []);
    } catch (err) {
      if (!cached) setErrorMsg(err.message || 'Could not load verified educators.');
    } finally {
      setLoading(false);
    }
  }, [q, specialisation, language]);

  useEffect(() => {
    loadEducators();
  }, [loadEducators]);

  return (
    <>
      <TopBar />
      <main id="main-content" data-page-loading={loading || (!pageConfig && !pageConfigError) ? 'true' : undefined}>
        {pageConfigError && !pageConfig && (
          <div className={ui.container} style={{ paddingTop: '28px', paddingBottom: '28px' }}>
            <div className={ui.errorBox} role="alert">{pageConfigError}</div>
          </div>
        )}

        {pageConfig && (
          <>
            <section className={dir.hero} aria-labelledby="educators-hero-title">
              <div className={dir.heroInner}>
                <span className={dir.heroKicker}>{pageConfig.heroKicker}</span>
                <h1 id="educators-hero-title" className={dir.heroTitle}>
                  {pageConfig.heroTitle}
                </h1>
                <p className={dir.heroLead}>{pageConfig.heroLead}</p>
              </div>
            </section>

            <section className={dir.mainSection}>
              <div className={dir.filterBar}>
                <div className={ui.field} style={{ marginBottom: 0 }}>
                  <label htmlFor="ed-search">{pageConfig.searchLabel}</label>
                  <input
                    id="ed-search"
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={pageConfig.searchPlaceholder}
                  />
                </div>

                <div className={ui.field} style={{ marginBottom: 0 }}>
                  <label htmlFor="ed-spec">{pageConfig.specialisationLabel}</label>
                  <select
                    id="ed-spec"
                    value={specialisation}
                    onChange={(e) => setSpecialisation(e.target.value)}
                  >
                    {pageConfig.specialisationOptions.map((opt) => (
                      <option key={opt.value || 'all'} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className={ui.field} style={{ marginBottom: 0 }}>
                  <label htmlFor="ed-lang">{pageConfig.languageLabel}</label>
                  <select
                    id="ed-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                  >
                    {pageConfig.languageOptions.map((opt) => (
                      <option key={opt.value || 'all'} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setQ('');
                    setSpecialisation('');
                    setLanguage('');
                  }}
                  className={`${ui.btn} ${ui.btnSecondary}`}
                >
                  {pageConfig.resetLabel}
                </button>
              </div>

              {errorMsg && (
                <div className={ui.errorBox} role="alert" style={{ marginBottom: '16px' }}>
                  {errorMsg}
                </div>
              )}

              {loading ? (
                <CardGridSkeleton count={6} columns={3} withImage={false} />
              ) : educators.length === 0 ? (
                <div className={ui.cardBox}>
                  <p className={ui.muted} style={{ marginBottom: '12px' }}>
                    {pageConfig.emptyText}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQ('');
                      setSpecialisation('');
                      setLanguage('');
                    }}
                    className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                  >
                    {pageConfig.emptyCtaLabel}
                  </button>
                </div>
              ) : (
                <div className={dir.listStack}>
                  {edPg.pageItems.map((ed, idx) => {
                    const slot = getPortraitIndex(ed.id, idx);
                    return (
                      <article key={ed.id} className={dir.educatorCard}>
                        <div className={dir.avatar}>
                          <MentorPortrait slot={slot} name={ed.fullName} photoUrl={ed.photoUrl} />
                        </div>

                        <div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                            <span className={`${ui.badge} ${ui.badgeSuccess}`}>
                              <SealCheck size={13} weight="fill" aria-hidden="true" />
                              {pageConfig.verifiedBadge}
                            </span>
                            <span className={`${ui.badge} ${ed.sebiRegistered ? ui.badgeBestseller : ui.badgeOutline}`}>
                              {ed.sebiRegistered ? pageConfig.sebiBadge : pageConfig.educatorOnlyBadge}
                            </span>
                            {ed.city && (
                              <span className={ui.muted} style={{ fontSize: '0.82rem' }}>
                                {ed.city}
                              </span>
                            )}
                          </div>

                          <h2 className={dir.cardName}>
                            <Link href={`/educators/${ed.id}?slot=${slot}`}>{ed.fullName}</Link>
                          </h2>
                          <p className={ui.muted} style={{ marginBottom: '8px' }}>
                            {ed.headline}
                          </p>

                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '16px',
                              fontSize: '0.84rem',
                              color: 'var(--color-on-surface-variant)',
                            }}
                          >
                            <span className={ui.ratingRow}>
                              <span className={ui.ratingValue}>
                                {ed.ratingCount > 0 && ed.ratingAvg ? Number(ed.ratingAvg).toFixed(1) : 'New'}
                              </span>
                              <Star size={14} weight="fill" color="#D98E14" aria-hidden="true" />
                              <span>({ed.ratingCount || 0})</span>
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Clock size={14} aria-hidden="true" />
                              {ed.tradingExperienceYears} {pageConfig.experienceSuffix}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Globe size={14} aria-hidden="true" />
                              {(ed.languages || []).join(', ')}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <BookOpen size={14} aria-hidden="true" />
                              {ed.courses?.length || 0} published{' '}
                              {ed.courses?.length === 1 ? 'programme' : 'programmes'}
                            </span>
                          </div>

                          {ed.specialisations?.length > 0 && (
                            <div className={dir.tagRow}>
                              {ed.specialisations.map((s) => (
                                <span key={s} className={dir.pill}>
                                  {s}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className={dir.cardRight}>
                          <Link
                            href={`/educators/${ed.id}?slot=${slot}`}
                            className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                          >
                            {pageConfig.viewProfileLabel}
                          </Link>
                          {ed.courses?.[0] && (
                            <Link
                              href={`/programmes/${ed.courses[0].slug}`}
                              style={{ fontSize: '0.82rem', fontWeight: 600 }}
                            >
                              {pageConfig.flagshipCourseLabel}
                            </Link>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
              {!loading && educators.length > 0 && (
                <Pagination
                  page={edPg.page}
                  totalPages={edPg.totalPages}
                  totalItems={edPg.totalItems}
                  pageSize={edPg.pageSize}
                  pageSizeOptions={[6, 12, 24]}
                  onPageChange={edPg.setPage}
                  onPageSizeChange={edPg.setPageSize}
                  itemLabel={pageConfig.itemLabel}
                  idPrefix="educators-pg"
                  standalone
                />
              )}
            </section>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
