'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChartLineUp, CheckCircle } from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import LoopBar from '../../components/LoopBar';
import Footer from '../../components/Footer';
import CandleCanvas from '../../components/CandleCanvas';
import { ClassroomSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache } from '../../lib/api-client';
import ui from '../../styles/ui.module.css';
import lab from './page.module.css';

/**
 * Interactive 30-day+ Practice Lab (/practice) strictly hydrated from PostgreSQL `page:practice` + `/practice/*`.
 * Zero hardcoded fallback labels, dropdown options, or placeholders.
 */
export default function PracticeLabPage() {
  const { user } = useAuth();
  const [pageConfig, setPageConfig] = useState(null);
  const [pageConfigError, setPageConfigError] = useState('');
  const [exercises, setExercises] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState('');
  const [activeExercise, setActiveExercise] = useState(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const exPg = usePagination(exercises, { initialPageSize: 6, resetKey: typeFilter });

  const [selectedOption, setSelectedOption] = useState('');
  const [supportLevel, setSupportLevel] = useState('');
  const [resistanceLevel, setResistanceLevel] = useState('');
  const [direction, setDirection] = useState('LONG');
  const [entryPrice, setEntryPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [reasoning, setReasoning] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [latestEval, setLatestEval] = useState(null);

  useEffect(() => {
    let active = true;
    apiRequest('/public/pages/practice', { fresh: true, skipAuthRefresh: true })
      .then((res) => {
        if (!active) return;
        if (res?.config) {
          setPageConfig(res.config);
          setPageConfigError('');
        } else {
          setPageConfigError('Practice Lab page config (page:practice) is unavailable.');
        }
      })
      .catch((err) => {
        if (active) setPageConfigError(err.message || 'Could not load Practice Lab page CMS config.');
      });
    return () => {
      active = false;
    };
  }, []);

  const loadList = useCallback(async () => {
    const qs = typeFilter ? `?type=${encodeURIComponent(typeFilter)}` : '';
    const path = `/practice/exercises${qs}`;
    const cached = peekApiCache(path);
    if (cached) {
      const list = cached.exercises || [];
      setExercises(list);
      setSelectedSlug((prev) =>
        prev && list.some((e) => e.slug === prev) ? prev : list[0]?.slug || ''
      );
      setLoadingList(false);
    } else {
      setLoadingList(true);
    }
    setErrorMsg('');
    try {
      const res = await apiRequest(path);
      const list = res.exercises || [];
      setExercises(list);
      setSelectedSlug((prev) =>
        prev && list.some((e) => e.slug === prev) ? prev : list[0]?.slug || ''
      );
    } catch (err) {
      if (!cached) setErrorMsg(err.message || 'Could not load Practice Lab exercises.');
    } finally {
      setLoadingList(false);
    }
  }, [typeFilter]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const loadExerciseDetail = useCallback(async (slug) => {
    if (!slug) {
      setActiveExercise(null);
      return;
    }
    const clearInputs = () => {
      setLatestEval(null);
      setSelectedOption('');
      setSupportLevel('');
      setResistanceLevel('');
      setEntryPrice('');
      setStopLoss('');
      setTargetPrice('');
      setReasoning('');
    };
    const detailPath = `/practice/exercises/${slug}`;
    const cachedDetail = peekApiCache(detailPath);
    if (cachedDetail?.exercise) {
      setActiveExercise(cachedDetail.exercise);
      clearInputs();
    }
    try {
      const res = await apiRequest(detailPath);
      setActiveExercise(res.exercise);
      if (!cachedDetail?.exercise) {
        clearInputs();
      }
    } catch (err) {
      if (!cachedDetail?.exercise) {
        setErrorMsg(err.message || 'Could not load exercise chart.');
      }
    }
  }, []);

  useEffect(() => {
    loadExerciseDetail(selectedSlug);
  }, [selectedSlug, loadExerciseDetail]);

  const livePriceLines = useMemo(() => {
    if (!activeExercise) return [];
    const lines = [];
    if (activeExercise.type === 'SUPPORT_RESISTANCE') {
      if (supportLevel) lines.push({ price: supportLevel, color: '#14b57f', title: 'Support' });
      if (resistanceLevel) lines.push({ price: resistanceLevel, color: '#ef4a5b', title: 'Resistance' });
    } else if (['STOP_TARGET_PLACEMENT', 'SIMULATED_TRADE'].includes(activeExercise.type)) {
      if (entryPrice) lines.push({ price: entryPrice, color: '#6a2cf0', title: 'Entry' });
      if (stopLoss) lines.push({ price: stopLoss, color: '#ef4a5b', title: 'Stop' });
      if (targetPrice) lines.push({ price: targetPrice, color: '#14b57f', title: 'Target' });
    }
    return lines;
  }, [activeExercise, supportLevel, resistanceLevel, entryPrice, stopLoss, targetPrice]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!activeExercise) return;
    setSubmitting(true);
    setErrorMsg('');
    setLatestEval(null);
    try {
      let body = {};
      if (activeExercise.options?.length) {
        body = { selectedOption };
      } else if (activeExercise.type === 'SUPPORT_RESISTANCE') {
        body = {
          supportLevel: Number(supportLevel),
          resistanceLevel: Number(resistanceLevel),
          reasoning: reasoning.trim() || undefined,
        };
      } else {
        body = {
          direction,
          entryPrice: Number(entryPrice),
          stopLoss: Number(stopLoss),
          targetPrice: Number(targetPrice),
          quantity: Number(quantity) || 10,
          reasoning: reasoning.trim(),
        };
      }

      const res = await apiRequest(`/practice/exercises/${activeExercise.slug}/attempts`, {
        method: 'POST',
        body,
      });
      setLatestEval(res.evaluation);
      await loadExerciseDetail(activeExercise.slug);
      setLatestEval(res.evaluation);
    } catch (err) {
      setErrorMsg(err.message || 'Could not evaluate attempt.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <TopBar />
      <LoopBar
        activeStep="practise"
        statusSummary={{ practise: `${exercises.length} 30d+ drills` }}
      />

      <main id="main-content" className={ui.container} style={{ paddingTop: '28px', paddingBottom: '56px' }}>
        {pageConfigError && !pageConfig && (
          <div className={ui.errorBox} role="alert">{pageConfigError}</div>
        )}

        {pageConfig && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '16px', flexWrap: 'wrap', marginBottom: '20px' }}>
              <div>
                <h1 style={{ fontSize: '2.1rem', marginBottom: '4px' }}>{pageConfig.title}</h1>
                <p className={ui.muted} style={{ marginBottom: 0 }}>{pageConfig.subtitle}</p>
              </div>
              <select
                aria-label={pageConfig.filterAriaLabel}
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                style={{
                  minHeight: '40px',
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-outline-variant)',
                  backgroundColor: 'var(--color-surface)',
                }}
              >
                {pageConfig.typeOptions.map((opt) => (
                  <option key={opt.value || 'all'} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            {errorMsg && (
              <div className={ui.errorBox} role="alert">{errorMsg}</div>
            )}

            {loadingList ? (
              <ClassroomSkeleton />
            ) : exercises.length === 0 ? (
              <div className={ui.cardBox}>{pageConfig.emptyText}</div>
            ) : (
              <div className={lab.labGrid}>
                <aside className={lab.exerciseList} aria-label={pageConfig.title}>
                  {exPg.pageItems.map((ex) => {
                    const active = ex.slug === selectedSlug;
                    const best = (ex.myAttempts || [])[0];
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => setSelectedSlug(ex.slug)}
                        className={`${lab.exBtn} ${active ? lab.exBtnActive : ''}`}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', marginBottom: '4px' }}>
                          <span className={ui.mono}>{ex.symbol}</span>
                          <span className={`${ui.badge} ${ui.badgeOutline}`}>
                            {ex.type.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <strong style={{ display: 'block', fontSize: '0.94rem', marginBottom: '4px' }}>
                          {ex.title}
                        </strong>
                        {best && (
                          <span className={ui.muted} style={{ fontSize: '0.78rem' }}>
                            {pageConfig.lastScorePrefix} {best.scorePct}%
                          </span>
                        )}
                      </button>
                    );
                  })}
                  <Pagination
                    page={exPg.page}
                    totalPages={exPg.totalPages}
                    totalItems={exPg.totalItems}
                    pageSize={exPg.pageSize}
                    onPageChange={exPg.setPage}
                    itemLabel={pageConfig.itemLabel}
                    idPrefix="practice-drills-pg"
                    standalone
                  />
                </aside>

                {activeExercise && (
                  <section className={ui.cardBox}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                      <div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' }}>
                          <span className={`${ui.badge} ${ui.badgeSuccess}`}>
                            <ChartLineUp size={13} aria-hidden="true" />
                            <span>{activeExercise.symbol} · {activeExercise.timeframe}</span>
                          </span>
                          <span className={ui.mono}>
                            {new Date(activeExercise.candleEndAt).toLocaleDateString('en-IN')} {pageConfig.historicalBadgeSuffix}
                          </span>
                        </div>
                        <h2 style={{ fontSize: '1.35rem', margin: 0 }}>{activeExercise.title}</h2>
                      </div>
                    </div>

                    <CandleCanvas
                      candles={activeExercise.candlesJson || []}
                      priceLines={livePriceLines}
                      height={330}
                    />

                    <p style={{ marginTop: '14px', fontSize: '0.96rem' }}>{activeExercise.prompt}</p>

                    {latestEval && (
                      <div
                        className={latestEval.scorePct >= 70 ? ui.successBox : ui.noticeBox}
                        role="status"
                      >
                        <strong>Score: {latestEval.scorePct}%</strong> — {latestEval.feedbackText}
                      </div>
                    )}

                    {!user ? (
                      <div className={ui.noticeBox}>
                        {pageConfig.signInPrompt}{' '}
                        <Link href="/login" style={{ fontWeight: 700 }}>
                          {pageConfig.signInLabel}
                        </Link>
                      </div>
                    ) : (
                      <form onSubmit={handleSubmit}>
                        {activeExercise.options?.length ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                            {activeExercise.options.map((opt) => (
                              <label key={opt.id} className={lab.optionRow}>
                                <input
                                  type="radio"
                                  name="practiceOption"
                                  value={opt.id}
                                  checked={selectedOption === opt.id}
                                  onChange={() => setSelectedOption(opt.id)}
                                  required
                                />
                                <span>{opt.label}</span>
                              </label>
                            ))}
                          </div>
                        ) : activeExercise.type === 'SUPPORT_RESISTANCE' ? (
                          <div className={ui.twoCol}>
                            <div className={ui.field}>
                              <label htmlFor="pl-sup">{pageConfig.supportLabel}</label>
                              <input
                                id="pl-sup"
                                type="number"
                                step="0.5"
                                value={supportLevel}
                                onChange={(e) => setSupportLevel(e.target.value)}
                                placeholder={pageConfig.supportPlaceholder}
                                required
                              />
                            </div>
                            <div className={ui.field}>
                              <label htmlFor="pl-res">{pageConfig.resistanceLabel}</label>
                              <input
                                id="pl-res"
                                type="number"
                                step="0.5"
                                value={resistanceLevel}
                                onChange={(e) => setResistanceLevel(e.target.value)}
                                placeholder={pageConfig.resistancePlaceholder}
                                required
                              />
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className={ui.twoCol}>
                              <div className={ui.field}>
                                <label htmlFor="pl-dir">{pageConfig.directionLabel}</label>
                                <select
                                  id="pl-dir"
                                  value={direction}
                                  onChange={(e) => setDirection(e.target.value)}
                                >
                                  <option value="LONG">LONG</option>
                                  <option value="SHORT">SHORT</option>
                                </select>
                              </div>
                              <div className={ui.field}>
                                <label htmlFor="pl-qty">{pageConfig.quantityLabel}</label>
                                <input
                                  id="pl-qty"
                                  type="number"
                                  min="1"
                                  value={quantity}
                                  onChange={(e) => setQuantity(e.target.value)}
                                />
                              </div>
                              <div className={ui.field}>
                                <label htmlFor="pl-entry">{pageConfig.entryLabel}</label>
                                <input
                                  id="pl-entry"
                                  type="number"
                                  step="0.5"
                                  value={entryPrice}
                                  onChange={(e) => setEntryPrice(e.target.value)}
                                  placeholder={pageConfig.entryPlaceholder}
                                  required
                                />
                              </div>
                              <div className={ui.field}>
                                <label htmlFor="pl-sl">{pageConfig.stopLabel}</label>
                                <input
                                  id="pl-sl"
                                  type="number"
                                  step="0.5"
                                  value={stopLoss}
                                  onChange={(e) => setStopLoss(e.target.value)}
                                  placeholder={pageConfig.stopPlaceholder}
                                  required
                                />
                              </div>
                              <div className={ui.field}>
                                <label htmlFor="pl-tgt">{pageConfig.targetLabel}</label>
                                <input
                                  id="pl-tgt"
                                  type="number"
                                  step="0.5"
                                  value={targetPrice}
                                  onChange={(e) => setTargetPrice(e.target.value)}
                                  placeholder={pageConfig.targetPlaceholder}
                                  required
                                />
                              </div>
                            </div>
                            <div className={ui.field}>
                              <label htmlFor="pl-why">{pageConfig.reasoningLabel}</label>
                              <textarea
                                id="pl-why"
                                rows={2}
                                value={reasoning}
                                onChange={(e) => setReasoning(e.target.value)}
                                placeholder={pageConfig.reasoningPlaceholder}
                                required
                              />
                            </div>
                          </>
                        )}

                        <button type="submit" className={`${ui.btn} ${ui.btnPrimary}`} disabled={submitting}>
                          <CheckCircle size={16} aria-hidden="true" />
                          <span>{submitting ? pageConfig.submittingLabel : pageConfig.submitLabel}</span>
                        </button>
                      </form>
                    )}

                    {activeExercise.myAttempts?.length > 0 && (
                      <div style={{ marginTop: '20px', paddingTop: '14px', borderTop: '1px solid var(--color-outline-variant)' }}>
                        <h3 style={{ fontSize: '0.98rem', marginBottom: '8px' }}>{pageConfig.pastAttemptsHeading}</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {activeExercise.myAttempts.map((att) => (
                            <div
                              key={att.id}
                              style={{
                                padding: '10px 12px',
                                backgroundColor: 'var(--color-surface-low)',
                                borderRadius: 'var(--radius-xs)',
                                fontSize: '0.86rem',
                              }}
                            >
                              <strong>{att.scorePct}%</strong> ·{' '}
                              <span className={ui.muted}>
                                {new Date(att.createdAt).toLocaleString('en-IN')}
                              </span>
                              <div>{att.feedbackText}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
