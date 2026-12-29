'use client';

import { useState } from 'react';
import { PencilSimple, Plus, Trash, ChartLineUp } from '@phosphor-icons/react';
import { apiRequest } from '../../lib/api-client';
import Pagination, { usePagination } from '../Pagination';
import DatePicker from '../DatePicker';
import cms from '../../styles/cms.module.css';

const SAMPLE_30D_CANDLES = [
  { time: '2026-09-25', open: 1748.0, high: 1762.5, low: 1740.0, close: 1756.0 },
  { time: '2026-09-28', open: 1757.0, high: 1771.0, low: 1750.5, close: 1766.0 },
  { time: '2026-09-29', open: 1766.5, high: 1775.0, low: 1752.0, close: 1758.0 },
  { time: '2026-09-30', open: 1759.0, high: 1764.0, low: 1742.0, close: 1746.5 },
  { time: '2026-10-01', open: 1745.0, high: 1758.0, low: 1739.0, close: 1754.0 },
  { time: '2026-10-05', open: 1755.0, high: 1779.0, low: 1753.0, close: 1774.5 },
  { time: '2026-10-06', open: 1775.0, high: 1794.0, low: 1771.0, close: 1789.0 },
  { time: '2026-10-07', open: 1790.0, high: 1798.5, low: 1778.0, close: 1782.0 },
  { time: '2026-10-08', open: 1783.0, high: 1791.0, low: 1768.5, close: 1772.0 },
  { time: '2026-10-09', open: 1773.0, high: 1786.0, low: 1766.0, close: 1781.5 },
  { time: '2026-10-12', open: 1782.0, high: 1812.0, low: 1780.0, close: 1808.0 },
  { time: '2026-10-13', open: 1809.0, high: 1824.0, low: 1801.0, close: 1819.5 },
  { time: '2026-10-14', open: 1820.0, high: 1828.0, low: 1806.0, close: 1811.0 },
  { time: '2026-10-15', open: 1810.0, high: 1816.0, low: 1794.0, close: 1798.5 },
  { time: '2026-10-16', open: 1799.0, high: 1808.0, low: 1788.0, close: 1794.0 },
  { time: '2026-10-19', open: 1795.0, high: 1815.0, low: 1791.0, close: 1812.0 },
  { time: '2026-10-20', open: 1813.0, high: 1836.0, low: 1810.0, close: 1831.5 },
  { time: '2026-10-21', open: 1832.0, high: 1844.0, low: 1823.0, close: 1839.0 },
  { time: '2026-10-22', open: 1838.0, high: 1849.0, low: 1826.0, close: 1830.0 },
  { time: '2026-10-23', open: 1831.0, high: 1842.0, low: 1821.0, close: 1837.5 },
  { time: '2026-10-26', open: 1838.0, high: 1858.0, low: 1835.0, close: 1854.0 },
  { time: '2026-10-27', open: 1855.0, high: 1867.0, low: 1846.0, close: 1861.5 },
  { time: '2026-10-28', open: 1860.0, high: 1869.0, low: 1848.0, close: 1852.0 },
  { time: '2026-10-29', open: 1853.0, high: 1874.0, low: 1850.0, close: 1871.0 },
];

const EXERCISE_TYPES = [
  'SUPPORT_RESISTANCE',
  'STOP_TARGET_PLACEMENT',
  'SIMULATED_TRADE',
  'TREND_IDENTIFICATION',
  'CHART_PATTERN',
  'ENTRY_EXIT_REASONING',
];

function defaultCutoffDateInput() {
  const d = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

/**
 * Course-scoped 30-day+ Practice Chart Drills manager inside CMS /courses/[id].
 */
export default function ChartDrillsTab({
  courseId,
  drills,
  canEdit,
  onReload,
  onNotice,
  onError,
}) {
  const [editingId, setEditingId] = useState('');
  const [title, setTitle] = useState('');
  const [type, setType] = useState('SUPPORT_RESISTANCE');
  const [symbol, setSymbol] = useState('NSE:INFY');
  const [exchange, setExchange] = useState('NSE');
  const [timeframe, setTimeframe] = useState('1D');
  const [candleEndDate, setCandleEndDate] = useState('2026-10-29');
  const [prompt, setPrompt] = useState('');
  const [candlesText, setCandlesText] = useState(
    JSON.stringify(SAMPLE_30D_CANDLES, null, 2)
  );

  // Solution state variants
  const [expectedSupport, setExpectedSupport] = useState('1788');
  const [expectedResistance, setExpectedResistance] = useState('1865');
  const [tolerancePct, setTolerancePct] = useState('2');
  const [expectedDirection, setExpectedDirection] = useState('LONG');
  const [expectedStopMin, setExpectedStopMin] = useState('1755');
  const [expectedStopMax, setExpectedStopMax] = useState('1795');
  const [minRiskReward, setMinRiskReward] = useState('1.5');
  const [optionsText, setOptionsText] = useState(
    'Higher low structure holding above support\nDistribution breakdown below base'
  );
  const [correctOption, setCorrectOption] = useState(
    'Higher low structure holding above support'
  );
  const [explanation, setExplanation] = useState('');
  const [saving, setSaving] = useState(false);
  const drillsPg = usePagination(drills, { initialPageSize: 5 });

  const resetForm = () => {
    setEditingId('');
    setTitle('');
    setType('SUPPORT_RESISTANCE');
    setSymbol('NSE:INFY');
    setExchange('NSE');
    setTimeframe('1D');
    setCandleEndDate('2026-10-29');
    setPrompt('');
    setCandlesText(JSON.stringify(SAMPLE_30D_CANDLES, null, 2));
    setExpectedSupport('1788');
    setExpectedResistance('1865');
    setTolerancePct('2');
    setExpectedDirection('LONG');
    setExpectedStopMin('1755');
    setExpectedStopMax('1795');
    setMinRiskReward('1.5');
    setOptionsText('Higher low structure holding above support\nDistribution breakdown below base');
    setCorrectOption('Higher low structure holding above support');
    setExplanation('');
  };

  const startEdit = (drill) => {
    const sol = drill.solutionJson || {};
    setEditingId(drill.id);
    setTitle(drill.title || '');
    setType(drill.type || 'SUPPORT_RESISTANCE');
    setSymbol(drill.symbol || 'NSE:INFY');
    setExchange(drill.exchange || 'NSE');
    setTimeframe(drill.timeframe || '1D');
    setCandleEndDate(
      drill.candleEndAt ? String(drill.candleEndAt).slice(0, 10) : defaultCutoffDateInput()
    );
    setPrompt(drill.prompt || '');
    setCandlesText(JSON.stringify(drill.candlesJson || SAMPLE_30D_CANDLES, null, 2));
    setExpectedSupport(String(sol.expectedSupport ?? '1788'));
    setExpectedResistance(String(sol.expectedResistance ?? '1865'));
    setTolerancePct(String(sol.tolerancePct ?? '2'));
    setExpectedDirection(sol.expectedDirection || 'LONG');
    setExpectedStopMin(String(sol.expectedStopMin ?? '1755'));
    setExpectedStopMax(String(sol.expectedStopMax ?? '1795'));
    setMinRiskReward(String(sol.minRiskReward ?? '1.5'));
    if (Array.isArray(sol.options) && sol.options.length) {
      setOptionsText(sol.options.join('\n'));
      setCorrectOption(sol.correctOption || sol.options[0]);
    }
    setExplanation(sol.explanation || '');
  };

  const buildSolutionJson = () => {
    const baseExplanation =
      explanation.trim() || 'Review the historical swing structure and invalidation zone.';
    if (type === 'SUPPORT_RESISTANCE') {
      return {
        expectedSupport: Number(expectedSupport),
        expectedResistance: Number(expectedResistance),
        tolerancePct: Number(tolerancePct) || 2,
        explanation: baseExplanation,
      };
    }
    if (type === 'STOP_TARGET_PLACEMENT' || type === 'SIMULATED_TRADE') {
      return {
        expectedDirection,
        expectedStopMin: Number(expectedStopMin),
        expectedStopMax: Number(expectedStopMax),
        minRiskReward: Number(minRiskReward) || 1.5,
        explanation: baseExplanation,
      };
    }
    const opts = optionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      options: opts,
      correctOption: correctOption.trim() || opts[0] || '',
      explanation: baseExplanation,
    };
  };

  async function handleSubmit(e) {
    e.preventDefault();
    onError('');
    onNotice('');

    let parsedCandles;
    try {
      parsedCandles = JSON.parse(candlesText);
      if (!Array.isArray(parsedCandles) || parsedCandles.length < 5) {
        throw new Error('Provide at least 5 historical OHLC candles as a JSON array.');
      }
    } catch (err) {
      onError(err.message || 'Invalid candles JSON format.');
      return;
    }

    const sol = buildSolutionJson();
    if (Array.isArray(sol.options) && sol.options.length < 2) {
      onError('Provide at least two option lines for multiple-choice chart drills.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        courseId,
        title: title.trim(),
        prompt: prompt.trim(),
        type,
        symbol: symbol.trim().toUpperCase(),
        exchange,
        timeframe: timeframe.trim() || '1D',
        candleEndAt: new Date(`${candleEndDate}T00:00:00.000Z`).toISOString(),
        candlesJson: parsedCandles,
        solutionJson: sol,
      };

      if (editingId) {
        await apiRequest(`/practice/exercises/${editingId}`, {
          method: 'PATCH',
          body: payload,
        });
        onNotice('Chart drill updated.');
      } else {
        await apiRequest('/practice/exercises', {
          method: 'POST',
          body: payload,
        });
        onNotice('30-day+ chart drill created.');
      }
      resetForm();
      await onReload();
    } catch (err) {
      onError(err.message || 'Could not save chart drill.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(drillId) {
    onError('');
    onNotice('');
    try {
      await apiRequest(`/practice/exercises/${drillId}`, { method: 'DELETE' });
      if (editingId === drillId) resetForm();
      onNotice('Chart drill deleted.');
      await onReload();
    } catch (err) {
      onError(err.message || 'Could not delete chart drill.');
    }
  }

  return (
    <div className={cms.gridTwo}>
      <section className={cms.panel}>
        <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
          <h2 style={{ fontSize: '1.15rem' }}>
            Course Chart Drills ({drills.length})
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <Plus size={14} aria-hidden="true" />
              <span>New Drill</span>
            </button>
          )}
        </div>

        {drills.length === 0 ? (
          <p className={cms.muted}>
            No 30-day+ historical chart drills attached to this course yet.
          </p>
        ) : (
          <div className={cms.stack} style={{ gap: '10px' }}>
            {drillsPg.pageItems.map((d) => (
              <div
                key={d.id}
                style={{
                  border: '1px solid var(--color-outline-variant)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '10px',
                  alignItems: 'flex-start',
                }}
              >
                <div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                    <span className={`${cms.badge} ${cms.badgeOutline}`}>{d.symbol}</span>
                    <span className={`${cms.badge} ${cms.badgeInfo}`}>{d.type}</span>
                    <span className={cms.muted} style={{ fontSize: '0.78rem' }}>
                      {d.exchange} · {d.timeframe} · End {String(d.candleEndAt).slice(0, 10)}
                    </span>
                  </div>
                  <strong>{d.title}</strong>
                  <p className={cms.muted} style={{ fontSize: '0.82rem', marginBottom: 0 }}>
                    {d.prompt}
                  </p>
                </div>

                {canEdit && (
                  <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => startEdit(d)}
                      className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                      aria-label={`Edit ${d.title}`}
                    >
                      <PencilSimple size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(d.id)}
                      className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                      aria-label={`Delete ${d.title}`}
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <Pagination
          page={drillsPg.page}
          totalPages={drillsPg.totalPages}
          totalItems={drillsPg.totalItems}
          pageSize={drillsPg.pageSize}
          pageSizeOptions={[5, 10, 20]}
          onPageChange={drillsPg.setPage}
          onPageSizeChange={drillsPg.setPageSize}
          itemLabel="drills"
          idPrefix="chart-drills-pg"
          standalone
        />
      </section>

      <form className={cms.panel} onSubmit={handleSubmit}>
        <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
          <h2 style={{ fontSize: '1.15rem' }}>
            {editingId ? 'Edit Chart Drill' : 'Add Historical Chart Drill'}
          </h2>
          <ChartLineUp size={18} color="var(--color-primary)" aria-hidden="true" />
        </div>

        <div className={cms.field}>
          <label htmlFor="cd-title">Drill title</label>
          <input
            id="cd-title"
            type="text"
            minLength={6}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={!canEdit}
            required
          />
        </div>

        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="cd-type">Drill type</label>
            <select
              id="cd-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              disabled={!canEdit}
            >
              {EXERCISE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className={cms.field}>
            <label htmlFor="cd-end">Historical end date (&ge; 30d old)</label>
            <DatePicker
              id="cd-end"
              mode="historical"
              value={candleEndDate}
              onChange={setCandleEndDate}
              disabled={!canEdit}
              placeholder="Select end date (≥30d ago)"
              required
            />
          </div>
        </div>

        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="cd-sym">Symbol</label>
            <input
              id="cd-sym"
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              disabled={!canEdit}
              required
            />
          </div>
          <div className={cms.gridTwo}>
            <div className={cms.field}>
              <label htmlFor="cd-ex">Exchange</label>
              <select
                id="cd-ex"
                value={exchange}
                onChange={(e) => setExchange(e.target.value)}
                disabled={!canEdit}
              >
                <option value="NSE">NSE</option>
                <option value="BSE">BSE</option>
              </select>
            </div>
            <div className={cms.field}>
              <label htmlFor="cd-tf">Timeframe</label>
              <input
                id="cd-tf"
                type="text"
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                disabled={!canEdit}
              />
            </div>
          </div>
        </div>

        <div className={cms.field}>
          <label htmlFor="cd-prompt">Student prompt (min 15 chars)</label>
          <textarea
            id="cd-prompt"
            rows={2}
            minLength={15}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={!canEdit}
            required
          />
        </div>

        {type === 'SUPPORT_RESISTANCE' ? (
          <div className={cms.gridTwo}>
            <div className={cms.field}>
              <label htmlFor="cd-sup">Expected support (INR)</label>
              <input
                id="cd-sup"
                type="number"
                step="any"
                value={expectedSupport}
                onChange={(e) => setExpectedSupport(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <div className={cms.field}>
              <label htmlFor="cd-res">Expected resistance (INR)</label>
              <input
                id="cd-res"
                type="number"
                step="any"
                value={expectedResistance}
                onChange={(e) => setExpectedResistance(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <div className={cms.field}>
              <label htmlFor="cd-tol">Zone tolerance (%)</label>
              <input
                id="cd-tol"
                type="number"
                step="0.1"
                value={tolerancePct}
                onChange={(e) => setTolerancePct(e.target.value)}
                disabled={!canEdit}
              />
            </div>
          </div>
        ) : type === 'STOP_TARGET_PLACEMENT' || type === 'SIMULATED_TRADE' ? (
          <div className={cms.gridTwo}>
            <div className={cms.field}>
              <label htmlFor="cd-dir">Expected direction</label>
              <select
                id="cd-dir"
                value={expectedDirection}
                onChange={(e) => setExpectedDirection(e.target.value)}
                disabled={!canEdit}
              >
                <option value="LONG">LONG</option>
                <option value="SHORT">SHORT</option>
              </select>
            </div>
            <div className={cms.field}>
              <label htmlFor="cd-rr">Minimum Risk:Reward</label>
              <input
                id="cd-rr"
                type="number"
                step="0.1"
                value={minRiskReward}
                onChange={(e) => setMinRiskReward(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <div className={cms.field}>
              <label htmlFor="cd-smin">Expected stop min (INR)</label>
              <input
                id="cd-smin"
                type="number"
                step="any"
                value={expectedStopMin}
                onChange={(e) => setExpectedStopMin(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <div className={cms.field}>
              <label htmlFor="cd-smax">Expected stop max (INR)</label>
              <input
                id="cd-smax"
                type="number"
                step="any"
                value={expectedStopMax}
                onChange={(e) => setExpectedStopMax(e.target.value)}
                disabled={!canEdit}
              />
            </div>
          </div>
        ) : (
          <>
            <div className={cms.field}>
              <label htmlFor="cd-opts">Answer options (one per line)</label>
              <textarea
                id="cd-opts"
                rows={3}
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <div className={cms.field}>
              <label htmlFor="cd-correct">Correct option (exact text)</label>
              <input
                id="cd-correct"
                type="text"
                value={correctOption}
                onChange={(e) => setCorrectOption(e.target.value)}
                disabled={!canEdit}
              />
            </div>
          </>
        )}

        <div className={cms.field}>
          <label htmlFor="cd-exp">Solution explanation</label>
          <input
            id="cd-exp"
            type="text"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            disabled={!canEdit}
          />
        </div>

        <div className={cms.field}>
          <div className={cms.rowBetween} style={{ marginBottom: '4px' }}>
            <label htmlFor="cd-candles" style={{ marginBottom: 0 }}>
              Historical OHLC candles JSON (min 5)
            </label>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setCandlesText(JSON.stringify(SAMPLE_30D_CANDLES, null, 2));
                  setCandleEndDate('2026-10-29');
                }}
                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
              >
                Load 30d+ sample series
              </button>
            )}
          </div>
          <textarea
            id="cd-candles"
            rows={4}
            className={cms.mono}
            style={{ fontSize: '0.78rem' }}
            value={candlesText}
            onChange={(e) => setCandlesText(e.target.value)}
            disabled={!canEdit}
            required
          />
        </div>

        {canEdit && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="submit"
              className={`${cms.btn} ${cms.btnPrimary}`}
              disabled={saving}
            >
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Chart Drill'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className={`${cms.btn} ${cms.btnSecondary}`}
              >
                Cancel edit
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
