'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import * as Dialog from '@radix-ui/react-dialog';
import * as Checkbox from '@radix-ui/react-checkbox';
import {
  Check,
  Lock,
  Plus,
  Trash,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import LoopBar from '../../components/LoopBar';
import Footer from '../../components/Footer';
import { DashboardSkeleton, ListRowsSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache, uploadFileWithPresign } from '../../lib/api-client';
import ui from '../../styles/ui.module.css';
import jrn from './page.module.css';

function isOlderThan30Days(dateStr) {
  if (!dateStr) return false;
  const ts = new Date(dateStr).getTime();
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts >= 30 * 24 * 60 * 60 * 1000;
}

function signedInr(val) {
  const n = Number(val || 0);
  if (n > 0) return `+₹${n.toLocaleString('en-IN')}`;
  if (n < 0) return `-₹${Math.abs(n).toLocaleString('en-IN')}`;
  return '₹0';
}

/**
 * Student Trading Journal (/journal) with self-reported analytics and 30-day educator-sharing lock.
 */
export default function TradingJournalPage() {
  const { user, loading } = useAuth();
  const [entries, setEntries] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Filters
  const [styleFilter, setStyleFilter] = useState('');
  const [dirFilter, setDirFilter] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const entriesPg = usePagination(entries, {
    initialPageSize: 6,
    resetKey: `${styleFilter}|${dirFilter}|${searchQ}`,
  });

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [symbol, setSymbol] = useState('');
  const [exchange, setExchange] = useState('NSE');
  const [tradeDate, setTradeDate] = useState('');
  const [style, setStyle] = useState('SWING');
  const [direction, setDirection] = useState('LONG');
  const [entryPrice, setEntryPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [exitPrice, setExitPrice] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [setupName, setSetupName] = useState('');
  const [entryReason, setEntryReason] = useState('');
  const [exitReason, setExitReason] = useState('');
  const [mistakes, setMistakes] = useState('');
  const [lessonsLearned, setLessonsLearned] = useState('');
  const [shareWithEducator, setShareWithEducator] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadJournal = useCallback(async () => {
    const qs = new URLSearchParams();
    if (styleFilter) qs.set('style', styleFilter);
    if (dirFilter) qs.set('direction', dirFilter);
    if (searchQ.trim()) qs.set('q', searchQ.trim());

    const path = `/journal?${qs.toString()}`;
    const cached = peekApiCache(path);
    if (cached) {
      setEntries(cached.entries || []);
      setAnalytics(cached.analytics || null);
      setFetching(false);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const res = await apiRequest(path);
      setEntries(res.entries || []);
      setAnalytics(res.analytics || null);
    } catch (err) {
      if (!cached) setErrorMsg(err.message || 'Could not load trading journal.');
    } finally {
      setFetching(false);
    }
  }, [styleFilter, dirFilter, searchQ]);

  useEffect(() => {
    if (user) {
      loadJournal();
    } else if (!loading) {
      setFetching(false);
    }
  }, [user, loading, loadJournal]);

  const dateOlderThan30Days = useMemo(() => isOlderThan30Days(tradeDate), [tradeDate]);

  useEffect(() => {
    if (!dateOlderThan30Days && shareWithEducator) {
      setShareWithEducator(false);
    }
  }, [dateOlderThan30Days, shareWithEducator]);

  function openNewModal() {
    setEditingEntry(null);
    setSymbol('');
    setExchange('NSE');
    const thirtyFiveDaysAgo = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    setTradeDate(thirtyFiveDaysAgo);
    setStyle('SWING');
    setDirection('LONG');
    setEntryPrice('');
    setStopLoss('');
    setTargetPrice('');
    setExitPrice('');
    setQuantity('10');
    setSetupName('');
    setEntryReason('');
    setExitReason('');
    setMistakes('');
    setLessonsLearned('');
    setShareWithEducator(false);
    setAttachments([]);
    setModalOpen(true);
  }

  function openEditModal(entry) {
    setEditingEntry(entry);
    setSymbol(entry.symbol || '');
    setExchange(entry.exchange || 'NSE');
    setTradeDate(String(entry.tradeDate || '').slice(0, 10));
    setStyle(entry.style || 'SWING');
    setDirection(entry.direction || 'LONG');
    setEntryPrice(String(entry.entryPrice ?? ''));
    setStopLoss(String(entry.stopLoss ?? ''));
    setTargetPrice(String(entry.targetPrice ?? ''));
    setExitPrice(entry.exitPrice !== null && entry.exitPrice !== undefined ? String(entry.exitPrice) : '');
    setQuantity(String(entry.quantity ?? '10'));
    setSetupName(entry.setupName || '');
    setEntryReason(entry.entryReason || '');
    setExitReason(entry.exitReason || '');
    setMistakes(entry.mistakes || '');
    setLessonsLearned(entry.lessonsLearned || '');
    setShareWithEducator(Boolean(entry.isSharedWithEducator));
    setAttachments([]);
    setModalOpen(true);
  }

  async function handleScreenshotUpload(file) {
    if (!file) return;
    setUploadingFile(true);
    setErrorMsg('');
    try {
      const uploaded = await uploadFileWithPresign(file, 'journal');
      setAttachments((prev) => [
        ...prev,
        {
          s3Key: uploaded.s3Key,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
          fileName: uploaded.fileName,
        },
      ]);
    } catch (err) {
      setErrorMsg(err.message || 'Could not upload chart screenshot.');
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setNotice('');
    try {
      const payload = {
        symbol: symbol.trim(),
        exchange,
        tradeDate,
        style,
        direction,
        entryPrice: Number(entryPrice),
        stopLoss: Number(stopLoss),
        targetPrice: Number(targetPrice),
        exitPrice: exitPrice ? Number(exitPrice) : null,
        quantity: Number(quantity),
        setupName: setupName.trim(),
        entryReason: entryReason.trim(),
        exitReason: exitReason.trim() || null,
        mistakes: mistakes.trim() || null,
        lessonsLearned: lessonsLearned.trim() || null,
        isSharedWithEducator: Boolean(shareWithEducator && dateOlderThan30Days),
        ...(attachments.length
          ? {
              attachments: attachments.map((a) => ({
                s3Key: a.s3Key,
                mimeType: a.mimeType,
                sizeBytes: a.sizeBytes,
              })),
            }
          : {}),
      };

      if (editingEntry) {
        await apiRequest(`/journal/${editingEntry.id}`, { method: 'PATCH', body: payload });
        setNotice('Journal entry updated.');
      } else {
        await apiRequest('/journal', { method: 'POST', body: payload });
        setNotice('Trade logged to your journal.');
      }
      setModalOpen(false);
      await loadJournal();
    } catch (err) {
      setErrorMsg(err.message || 'Could not save journal entry.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/journal/${id}`, { method: 'DELETE' });
      setNotice('Entry deleted.');
      await loadJournal();
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete entry.');
    }
  }

  return (
    <>
      <TopBar />
      <LoopBar
        activeStep="review"
        statusSummary={{
          review: analytics ? `${analytics.totalEntries} logs` : 'Journal & feedback',
        }}
      />

      <main id="main-content" className={ui.container} style={{ paddingTop: '28px', paddingBottom: '56px' }}>
        <div className={jrn.heroBand}>
          <div>
            <h1 style={{ fontSize: '2.1rem', marginBottom: '4px' }}>Trading Journal</h1>
            <p className={ui.muted} style={{ marginBottom: 0 }}>
              Record planned risk-reward, entry/exit reasoning, mistakes, and post-trade lessons.
            </p>
          </div>
          {user && (
            <button type="button" onClick={openNewModal} className={`${ui.btn} ${ui.btnPrimary}`}>
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span>Log Trade</span>
            </button>
          )}
        </div>

        {loading ? (
          <DashboardSkeleton panels={2} />
        ) : !user ? (
          <div className={ui.cardBox}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '8px' }}>Sign in required</h2>
            <p className={ui.muted}>
              Sign in to maintain your private trading journal and track planned risk-reward.
            </p>
            <Link href="/login" className={`${ui.btn} ${ui.btnPrimary}`}>
              Sign in
            </Link>
          </div>
        ) : (
          <>
            <div className={ui.noticeBox} role="note">
              <strong>Self-reported and unverified:</strong> Journal analytics summarise your own
              logged setups and discipline. Entries dated within the last <strong>30 days</strong>{' '}
              stay strictly private to you and cannot be shared with educators.
            </div>

            {errorMsg && (
              <div className={ui.errorBox} role="alert">
                {errorMsg}
              </div>
            )}
            {notice && (
              <div className={ui.successBox} role="status">
                {notice}
              </div>
            )}

            {analytics && (
              <>
                <section className={jrn.summaryStrip} aria-label="Self-reported journal metrics">
                  <div className={jrn.metricBox}>
                    <span className={jrn.metricLabel}>Logged trades</span>
                    <span className={jrn.metricVal}>{analytics.totalEntries}</span>
                    <span className={jrn.metricSub}>
                      {analytics.closedCount} closed · {analytics.openCount} open
                    </span>
                  </div>
                  <div className={jrn.metricBox}>
                    <span className={jrn.metricLabel}>Wins / losses (self-reported)</span>
                    <span className={jrn.metricVal}>{analytics.winRatePct}%</span>
                    <span className={jrn.metricSub}>
                      {analytics.wins}W / {analytics.losses}L / {analytics.breakeven}BE
                    </span>
                  </div>
                  <div className={jrn.metricBox}>
                    <span className={jrn.metricLabel}>Avg planned risk:reward</span>
                    <span className={jrn.metricVal}>1 : {analytics.avgPlannedRR}</span>
                    <span className={jrn.metricSub}>
                      Avg result: {signedInr(analytics.avgResultInr)}
                    </span>
                  </div>
                  <div className={jrn.metricBox}>
                    <span className={jrn.metricLabel}>Log completion</span>
                    <span className={jrn.metricVal}>{analytics.completionPct}%</span>
                    <span className={jrn.metricSub}>closed with documented lessons</span>
                  </div>
                </section>

                <div className={jrn.splitGrid}>
                  <section className={ui.cardBox}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>
                      Strategy / setup performance
                    </h2>
                    {analytics.strategyPerformance.length === 0 ? (
                      <p className={ui.muted} style={{ marginBottom: 0 }}>
                        Log setups to see consistency per strategy.
                      </p>
                    ) : (
                      <div className={jrn.tableWrap}>
                        <table className={jrn.table}>
                          <thead>
                            <tr>
                              <th>Setup</th>
                              <th>Count</th>
                              <th>Win rate</th>
                              <th>Planned R:R</th>
                            </tr>
                          </thead>
                          <tbody>
                            {analytics.strategyPerformance.map((st) => (
                              <tr key={st.setupName}>
                                <td><strong>{st.setupName}</strong></td>
                                <td className="tabular">{st.count}</td>
                                <td className="tabular">{st.winRatePct}%</td>
                                <td className="tabular">1:{st.avgPlannedRR}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className={ui.cardBox}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>Common mistakes</h2>
                    {analytics.commonMistakes.length === 0 ? (
                      <p className={ui.muted} style={{ marginBottom: 0 }}>
                        No recurring mistakes tagged yet. Tag comma-separated patterns when editing entries.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {analytics.commonMistakes.map((m) => (
                          <span key={m.mistake} className={`${ui.badge} ${ui.badgeBestseller}`}>
                            {m.mistake} ({m.count})
                          </span>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </>
            )}

            <section className={ui.cardBox}>
              <div className={jrn.heroBand} style={{ marginBottom: '14px' }}>
                <h2 style={{ fontSize: '1.2rem' }}>Trade logbook</h2>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    aria-label="Filter by symbol or setup"
                    type="search"
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder="Symbol or setup…"
                    style={{
                      minHeight: '38px',
                      padding: '6px 10px',
                      border: '1px solid var(--color-outline-variant)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  />
                  <select
                    aria-label="Filter by trading style"
                    value={styleFilter}
                    onChange={(e) => setStyleFilter(e.target.value)}
                    style={{
                      minHeight: '38px',
                      padding: '6px 10px',
                      border: '1px solid var(--color-outline-variant)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    <option value="">All styles</option>
                    <option value="DELIVERY">DELIVERY</option>
                    <option value="SWING">SWING</option>
                    <option value="INTRADAY">INTRADAY</option>
                  </select>
                  <select
                    aria-label="Filter by direction"
                    value={dirFilter}
                    onChange={(e) => setDirFilter(e.target.value)}
                    style={{
                      minHeight: '38px',
                      padding: '6px 10px',
                      border: '1px solid var(--color-outline-variant)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    <option value="">All directions</option>
                    <option value="LONG">LONG</option>
                    <option value="SHORT">SHORT</option>
                  </select>
                </div>
              </div>

              {fetching ? (
                <ListRowsSkeleton count={4} />
              ) : entries.length === 0 ? (
                <p className={ui.muted} style={{ marginBottom: 0 }}>
                  No journal entries logged yet. Click Log Trade to record your first study trade.
                </p>
              ) : (
                <div className={jrn.tableWrap}>
                  <table className={jrn.table}>
                    <thead>
                      <tr>
                        <th>Date &amp; Symbol</th>
                        <th>Setup &amp; Style</th>
                        <th>Plan (Entry / SL / Target)</th>
                        <th>Result (Self-reported)</th>
                        <th>Privacy</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entriesPg.pageItems.map((entry) => (
                        <tr key={entry.id}>
                          <td>
                            <strong>
                              {entry.exchange}:{entry.symbol}
                            </strong>
                            <div className={ui.muted} style={{ fontSize: '0.78rem' }}>
                              {new Date(entry.tradeDate).toLocaleDateString('en-IN')} ·{' '}
                              {entry.direction}
                            </div>
                          </td>
                          <td>
                            <div>{entry.setupName}</div>
                            <span className={`${ui.badge} ${ui.badgeOutline}`}>{entry.style}</span>
                          </td>
                          <td className="tabular">
                            <div>
                              Entry {entry.entryPrice} · SL {entry.stopLoss} · Tgt {entry.targetPrice}
                            </div>
                            <div className={ui.muted} style={{ fontSize: '0.78rem' }}>
                              Qty {entry.quantity} · R:R 1:{entry.plannedRiskReward}
                            </div>
                          </td>
                          <td className="tabular">
                            {entry.resultStatus === 'OPEN' ? (
                              <span className={`${ui.badge} ${ui.badgeOutline}`}>OPEN</span>
                            ) : (
                              <div>
                                <span
                                  className={
                                    entry.realisedPnlInr > 0
                                      ? jrn.posText
                                      : entry.realisedPnlInr < 0
                                      ? jrn.negText
                                      : ''
                                  }
                                >
                                  {signedInr(entry.realisedPnlInr)}
                                </span>
                                <div className={ui.muted} style={{ fontSize: '0.76rem' }}>
                                  {entry.resultStatus} · Exit {entry.exitPrice}
                                </div>
                              </div>
                            )}
                          </td>
                          <td>
                            {!entry.canShare ? (
                              <span className={`${ui.badge} ${ui.badgeOutline}`}>
                                <Lock size={12} aria-hidden="true" />
                                <span>Private (&lt;30d)</span>
                              </span>
                            ) : entry.isSharedWithEducator ? (
                              <span className={`${ui.badge} ${ui.badgeSuccess}`}>
                                Shared w/ Educator
                              </span>
                            ) : (
                              <span className={`${ui.badge} ${ui.badgeOutline}`}>Private</span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => openEditModal(entry)}
                                className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(entry.id)}
                                className={`${ui.btn} ${ui.btnDanger} ${ui.btnSm}`}
                                aria-label={`Delete ${entry.symbol} entry`}
                              >
                                <Trash size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Pagination
                page={entriesPg.page}
                totalPages={entriesPg.totalPages}
                totalItems={entriesPg.totalItems}
                pageSize={entriesPg.pageSize}
                pageSizeOptions={[6, 12, 24]}
                onPageChange={entriesPg.setPage}
                onPageSizeChange={entriesPg.setPageSize}
                itemLabel="entries"
                idPrefix="journal-entries-pg"
                standalone
              />
            </section>

            {/* Log / Edit Trade Dialog */}
            <Dialog.Root open={modalOpen} onOpenChange={setModalOpen}>
              <Dialog.Portal>
                <Dialog.Overlay className={ui.dialogOverlay} />
                <Dialog.Content className={`${ui.dialogContent} ${jrn.wideDialog}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                    <Dialog.Title style={{ margin: 0, fontSize: '1.3rem' }}>
                      {editingEntry ? 'Edit Journal Entry' : 'Log Study Trade'}
                    </Dialog.Title>
                    <Dialog.Close asChild>
                      <button type="button" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
                        <X size={15} />
                      </button>
                    </Dialog.Close>
                  </div>

                  <form onSubmit={handleSave}>
                    <div className={ui.twoCol}>
                      <div className={ui.field}>
                        <label htmlFor="j-symbol">Symbol</label>
                        <input
                          id="j-symbol"
                          type="text"
                          value={symbol}
                          onChange={(e) => setSymbol(e.target.value)}
                          placeholder="INFY"
                          required
                        />
                      </div>
                      <div className={ui.field}>
                        <label htmlFor="j-ex">Exchange</label>
                        <select id="j-ex" value={exchange} onChange={(e) => setExchange(e.target.value)}>
                          <option value="NSE">NSE</option>
                          <option value="BSE">BSE</option>
                        </select>
                      </div>
                      <div className={ui.field}>
                        <label htmlFor="j-date">Trade date</label>
                        <input
                          id="j-date"
                          type="date"
                          value={tradeDate}
                          onChange={(e) => setTradeDate(e.target.value)}
                          required
                        />
                      </div>
                      <div className={ui.field}>
                        <label htmlFor="j-style">Style</label>
                        <select id="j-style" value={style} onChange={(e) => setStyle(e.target.value)}>
                          <option value="DELIVERY">DELIVERY</option>
                          <option value="SWING">SWING</option>
                          <option value="INTRADAY">INTRADAY</option>
                        </select>
                      </div>
                      <div className={ui.field}>
                        <label htmlFor="j-dir">Direction</label>
                        <select
                          id="j-dir"
                          value={direction}
                          onChange={(e) => setDirection(e.target.value)}
                        >
                          <option value="LONG">LONG</option>
                          <option value="SHORT">SHORT</option>
                        </select>
                      </div>
                      <div className={ui.field}>
                        <label htmlFor="j-qty">Quantity</label>
                        <input
                          id="j-qty"
                          type="number"
                          min="1"
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                          required
                        />
                      </div>
                      <div className={ui.field}>
                        <label htmlFor="j-entry">Entry price (INR)</label>
                        <input
                          id="j-entry"
                          type="number"
                          step="0.05"
                          value={entryPrice}
                          onChange={(e) => setEntryPrice(e.target.value)}
                          required
                        />
                      </div>
                      <div className={ui.field}>
                        <label htmlFor="j-sl">Stop-loss (INR)</label>
                        <input
                          id="j-sl"
                          type="number"
                          step="0.05"
                          value={stopLoss}
                          onChange={(e) => setStopLoss(e.target.value)}
                          required
                        />
                      </div>
                      <div className={ui.field}>
                        <label htmlFor="j-tgt">Target price (INR)</label>
                        <input
                          id="j-tgt"
                          type="number"
                          step="0.05"
                          value={targetPrice}
                          onChange={(e) => setTargetPrice(e.target.value)}
                          required
                        />
                      </div>
                      <div className={ui.field}>
                        <label htmlFor="j-exit">Exit price (optional if open)</label>
                        <input
                          id="j-exit"
                          type="number"
                          step="0.05"
                          value={exitPrice}
                          onChange={(e) => setExitPrice(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className={ui.field}>
                      <label htmlFor="j-setup">Setup / pattern name</label>
                      <input
                        id="j-setup"
                        type="text"
                        value={setupName}
                        onChange={(e) => setSetupName(e.target.value)}
                        placeholder="Higher-low breakout"
                        required
                      />
                    </div>
                    <div className={ui.field}>
                      <label htmlFor="j-reason">Entry reasoning</label>
                      <textarea
                        id="j-reason"
                        rows={2}
                        value={entryReason}
                        onChange={(e) => setEntryReason(e.target.value)}
                        required
                      />
                    </div>
                    <div className={ui.field}>
                      <label htmlFor="j-ex-reason">Exit reasoning (optional)</label>
                      <input
                        id="j-ex-reason"
                        type="text"
                        value={exitReason}
                        onChange={(e) => setExitReason(e.target.value)}
                      />
                    </div>
                    <div className={ui.twoCol}>
                      <div className={ui.field}>
                        <label htmlFor="j-mistakes">Mistakes (comma-separated)</label>
                        <input
                          id="j-mistakes"
                          type="text"
                          value={mistakes}
                          onChange={(e) => setMistakes(e.target.value)}
                          placeholder="Chased open gap, wide stop"
                        />
                      </div>
                      <div className={ui.field}>
                        <label htmlFor="j-lessons">Lessons learned</label>
                        <input
                          id="j-lessons"
                          type="text"
                          value={lessonsLearned}
                          onChange={(e) => setLessonsLearned(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className={ui.field}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                        <UploadSimple size={16} />
                        <span>{uploadingFile ? 'Uploading screenshot…' : 'Attach chart screenshot (PNG/JPEG)'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          style={{ display: 'none' }}
                          onChange={(e) => handleScreenshotUpload(e.target.files?.[0])}
                        />
                      </label>
                      {attachments.length > 0 && (
                        <div className={ui.muted} style={{ fontSize: '0.8rem' }}>
                          {attachments.length} screenshot(s) ready to attach
                        </div>
                      )}
                    </div>

                    <label className={ui.checkboxRow}>
                      <Checkbox.Root
                        checked={shareWithEducator}
                        disabled={!dateOlderThan30Days}
                        onCheckedChange={(v) => setShareWithEducator(Boolean(v))}
                        className={ui.checkboxRoot}
                      >
                        <Checkbox.Indicator>
                          <Check size={14} weight="bold" />
                        </Checkbox.Indicator>
                      </Checkbox.Root>
                      <span>
                        Share with my course educator for review{' '}
                        {!dateOlderThan30Days && (
                          <strong>(Disabled: entries &lt; 30 days old stay strictly private)</strong>
                        )}
                      </span>
                    </label>

                    <button type="submit" className={`${ui.btn} ${ui.btnPrimary}`} disabled={saving}>
                      {saving ? 'Saving…' : 'Save Journal Entry'}
                    </button>
                  </form>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
