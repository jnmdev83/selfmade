'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash, PencilSimple, ArrowSquareOut } from '@phosphor-icons/react';
import { apiRequest, clearApiCache } from '../lib/api-client';
import Pagination, { usePagination } from './Pagination';
import DatePicker from './DatePicker';
import cms from '../styles/cms.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';

const EXERCISE_TYPES = [
  'TREND_IDENTIFICATION',
  'SUPPORT_RESISTANCE',
  'CHART_PATTERN',
  'ENTRY_EXIT_REASONING',
  'STOP_TARGET_PLACEMENT',
  'SIMULATED_TRADE',
];

function defaultHistoricalDateIso() {
  return new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Admin CRUD manager for Practice Lab 30-day+ historical chart drills (`Exercise` table).
 */
export default function PracticeDrillsManager({ courses = [], onNotice, onError }) {
  const [exercises, setExercises] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null); // null = closed, 'new' = creating, uuid = editing
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    courseId: '',
    title: '',
    prompt: '',
    type: 'TREND_IDENTIFICATION',
    symbol: 'NIFTY 50',
    exchange: 'NSE',
    timeframe: '1D',
    candleEndDate: defaultHistoricalDateIso(),
    isPublicDemo: false,
    candlesJsonText: '[]',
    solutionJsonText: '{}',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/practice/admin/exercises', { fresh: true });
      setExercises(res?.exercises || []);
    } catch (err) {
      onError?.(err.message || 'Could not load Practice Lab drills.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filtered = exercises.filter((ex) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${ex.title} ${ex.symbol} ${ex.type} ${ex.course?.title || ''}`.toLowerCase().includes(q);
  });

  const pg = usePagination(filtered, { initialPageSize: 6, resetKey: search });

  function startCreate() {
    setEditingId('new');
    const baseDate = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    const sampleCandles = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(baseDate.getTime() - (5 - i) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const o = 1000 + i * 8;
      return { time: d, open: o, high: o + 12, low: o - 6, close: o + 7 };
    });
    setForm({
      courseId: '',
      title: '',
      prompt: '',
      type: 'TREND_IDENTIFICATION',
      symbol: 'NIFTY 50',
      exchange: 'NSE',
      timeframe: '1D',
      candleEndDate: baseDate.toISOString().slice(0, 10),
      isPublicDemo: false,
      candlesJsonText: JSON.stringify(sampleCandles, null, 2),
      solutionJsonText: JSON.stringify(
        {
          options: [
            { id: 'uptrend', label: 'Higher highs & higher lows (uptrend)' },
            { id: 'range', label: 'Sideways range' },
          ],
          correctOption: 'uptrend',
          explanation: 'Price prints consecutive higher lows on the 30-day+ series.',
        },
        null,
        2
      ),
    });
  }

  function startEdit(ex) {
    setEditingId(ex.id);
    setForm({
      courseId: ex.courseId || '',
      title: ex.title || '',
      prompt: ex.prompt || '',
      type: ex.type || 'TREND_IDENTIFICATION',
      symbol: ex.symbol || '',
      exchange: ex.exchange || 'NSE',
      timeframe: ex.timeframe || '1D',
      candleEndDate: ex.candleEndAt ? String(ex.candleEndAt).slice(0, 10) : defaultHistoricalDateIso(),
      isPublicDemo: Boolean(ex.isPublicDemo),
      candlesJsonText: JSON.stringify(ex.candlesJson || [], null, 2),
      solutionJsonText: JSON.stringify(ex.solutionJson || {}, null, 2),
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    onNotice?.('');
    onError?.('');
    let candlesJson;
    let solutionJson;
    try {
      candlesJson = JSON.parse(form.candlesJsonText);
      if (!Array.isArray(candlesJson) || candlesJson.length < 5) {
        throw new Error('candlesJson must be a JSON array with at least 5 OHLC bars.');
      }
      solutionJson = JSON.parse(form.solutionJsonText);
      if (!solutionJson || typeof solutionJson !== 'object' || Array.isArray(solutionJson)) {
        throw new Error('solutionJson must be a valid JSON object.');
      }
    } catch (parseErr) {
      onError?.(`Invalid JSON: ${parseErr.message}`);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        courseId: form.courseId || null,
        title: form.title.trim(),
        prompt: form.prompt.trim(),
        type: form.type,
        symbol: form.symbol.trim(),
        exchange: form.exchange,
        timeframe: form.timeframe.trim(),
        candleEndAt: new Date(`${form.candleEndDate}T00:00:00.000Z`).toISOString(),
        isPublicDemo: Boolean(form.isPublicDemo),
        candlesJson,
        solutionJson,
      };
      if (editingId === 'new') {
        await apiRequest('/practice/exercises', { method: 'POST', body: payload });
        onNotice?.('Practice Lab drill created.');
      } else {
        await apiRequest(`/practice/exercises/${editingId}`, { method: 'PATCH', body: payload });
        onNotice?.('Practice Lab drill updated.');
      }
      clearApiCache('/practice');
      setEditingId(null);
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'Could not save Practice Lab drill.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(ex) {
    onNotice?.('');
    onError?.('');
    try {
      await apiRequest(`/practice/exercises/${ex.id}`, { method: 'DELETE' });
      clearApiCache('/practice');
      onNotice?.(`Deleted drill "${ex.title}".`);
      if (editingId === ex.id) setEditingId(null);
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'Could not delete drill.');
    }
  }

  return (
    <div className={cms.stack}>
      <div className={cms.panel}>
        <div className={cms.rowBetween} style={{ marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', marginBottom: '2px' }}>Practice Lab Drills (30d+ Historical)</h2>
            <p className={cms.muted} style={{ marginBottom: 0, fontSize: '0.84rem' }}>
              Create, edit, or delete historical NSE/BSE chart exercises rendered on /practice.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={`${PUBLIC_WEB_URL}/practice`}
              target="_blank"
              rel="noreferrer"
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <span>Open /practice</span>
              <ArrowSquareOut size={14} />
            </a>
            <button type="button" onClick={startCreate} className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}>
              <Plus size={14} />
              <span>New Drill</span>
            </button>
          </div>
        </div>

        <div className={cms.field} style={{ maxWidth: '340px' }}>
          <label htmlFor="pd-search">Search drills</label>
          <input
            id="pd-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Symbol, title, or type…"
          />
        </div>

        {loading ? (
          <p className={cms.muted}>Loading drills from PostgreSQL…</p>
        ) : (
          <>
            <div className={cms.tableWrap}>
              <table className={cms.table}>
                <thead>
                  <tr>
                    <th>Drill</th>
                    <th>Type</th>
                    <th>Series</th>
                    <th>Course</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.pageItems.map((ex) => (
                    <tr key={ex.id}>
                      <td>
                        <strong>{ex.title}</strong>
                        <div className={cms.muted} style={{ fontSize: '0.78rem' }}>
                          {ex.isPublicDemo ? 'Public Demo · ' : ''}
                          {ex.slug}
                        </div>
                      </td>
                      <td>
                        <span className={`${cms.badge} ${cms.badgeOutline}`}>{ex.type}</span>
                      </td>
                      <td className="tabular">
                        {ex.symbol} ({ex.exchange} · {ex.timeframe})
                        <div className={cms.muted} style={{ fontSize: '0.76rem' }}>
                          End: {String(ex.candleEndAt).slice(0, 10)}
                        </div>
                      </td>
                      <td>{ex.course?.title || 'Standalone'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button type="button" onClick={() => startEdit(ex)} className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}>
                            <PencilSimple size={14} />
                            <span>Edit</span>
                          </button>
                          <button type="button" onClick={() => handleDelete(ex)} aria-label={`Delete ${ex.title}`} className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}>
                            <Trash size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={pg.page}
              totalPages={pg.totalPages}
              totalItems={pg.totalItems}
              pageSize={pg.pageSize}
              pageSizeOptions={[6, 12, 24]}
              onPageChange={pg.setPage}
              onPageSizeChange={pg.setPageSize}
              itemLabel="drills"
              idPrefix="admin-drills-pg"
            />
          </>
        )}
      </div>

      {editingId && (
        <form onSubmit={handleSubmit} className={cms.panel}>
          <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
            <h3 style={{ fontSize: '1.06rem', margin: 0 }}>
              {editingId === 'new' ? 'Create New Practice Drill' : 'Edit Practice Drill'}
            </h3>
            <button type="button" onClick={() => setEditingId(null)} className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}>
              Cancel
            </button>
          </div>
          <div className={cms.gridThree}>
            <div className={`${cms.field} ${cms.fullSpan}`}>
              <label htmlFor="dr-title">Title</label>
              <input id="dr-title" type="text" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} required minLength={6} />
            </div>
            <div className={cms.field}>
              <label htmlFor="dr-type">Type</label>
              <select id="dr-type" value={form.type} onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}>
                {EXERCISE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className={cms.field}>
              <label htmlFor="dr-sym">Symbol</label>
              <input id="dr-sym" type="text" value={form.symbol} onChange={(e) => setForm((p) => ({ ...p, symbol: e.target.value }))} required />
            </div>
            <div className={cms.field}>
              <label htmlFor="dr-ex">Exchange</label>
              <select id="dr-ex" value={form.exchange} onChange={(e) => setForm((p) => ({ ...p, exchange: e.target.value }))}>
                <option value="NSE">NSE</option>
                <option value="BSE">BSE</option>
              </select>
            </div>
            <div className={cms.field}>
              <label htmlFor="dr-tf">Timeframe</label>
              <input id="dr-tf" type="text" value={form.timeframe} onChange={(e) => setForm((p) => ({ ...p, timeframe: e.target.value }))} required />
            </div>
            <div className={cms.field}>
              <label htmlFor="dr-date">Candle end date (must be ≥30d ago)</label>
              <DatePicker
                id="dr-date"
                mode="historical"
                value={form.candleEndDate}
                onChange={(val) => setForm((p) => ({ ...p, candleEndDate: val }))}
                placeholder="Select end date (≥30d ago)"
                required
              />
            </div>
            <div className={cms.field}>
              <label htmlFor="dr-course">Linked course (optional)</label>
              <select id="dr-course" value={form.courseId} onChange={(e) => setForm((p) => ({ ...p, courseId: e.target.value }))}>
                <option value="">Standalone drill</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>
            <div className={`${cms.field} ${cms.fullSpan}`}>
              <label htmlFor="dr-prompt">Prompt / Instructions</label>
              <textarea id="dr-prompt" rows={2} value={form.prompt} onChange={(e) => setForm((p) => ({ ...p, prompt: e.target.value }))} required minLength={15} />
            </div>
            <div className={`${cms.field} ${cms.fullSpan}`}>
              <label htmlFor="dr-candles">Candles JSON (array of time, open, high, low, close)</label>
              <textarea id="dr-candles" rows={6} value={form.candlesJsonText} onChange={(e) => setForm((p) => ({ ...p, candlesJsonText: e.target.value }))} style={{ fontFamily: 'var(--font-code)', fontSize: '0.8rem' }} required />
            </div>
            <div className={`${cms.field} ${cms.fullSpan}`}>
              <label htmlFor="dr-solution">Solution JSON</label>
              <textarea id="dr-solution" rows={5} value={form.solutionJsonText} onChange={(e) => setForm((p) => ({ ...p, solutionJsonText: e.target.value }))} style={{ fontFamily: 'var(--font-code)', fontSize: '0.8rem' }} required />
            </div>
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '14px', fontSize: '0.88rem' }}>
            <input type="checkbox" checked={form.isPublicDemo} onChange={(e) => setForm((p) => ({ ...p, isPublicDemo: e.target.checked }))} />
            <span>Mark as public demo exercise</span>
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary}`}>
              {saving ? 'Saving…' : editingId === 'new' ? 'Create Drill' : 'Save Drill'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
