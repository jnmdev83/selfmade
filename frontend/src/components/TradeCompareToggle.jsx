'use client';

import { useState } from 'react';
import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import styles from './TradeCompareToggle.module.css';

const CANDLES = [
  { x: 24, open: 146, close: 132, high: 126, low: 152 },
  { x: 52, open: 132, close: 120, high: 112, low: 138 },
  { x: 80, open: 120, close: 128, high: 116, low: 134 },
  { x: 108, open: 128, close: 110, high: 104, low: 131 },
  { x: 136, open: 110, close: 96, high: 88, low: 114 },
  { x: 164, open: 96, close: 104, high: 92, low: 110 },
  { x: 192, open: 104, close: 118, high: 100, low: 122 },
  { x: 220, open: 118, close: 102, high: 96, low: 121 },
  { x: 248, open: 102, close: 62, high: 52, low: 105 },
  { x: 276, open: 62, close: 78, high: 58, low: 88 },
  { x: 304, open: 78, close: 96, high: 74, low: 102 },
];

function HistoricalSnippetChart({ isReviewed }) {
  return (
    <div className={styles.chartBox}>
      <div className={styles.chartTopRow}>
        <span className={styles.chartChip}>
          {isReviewed ? 'PLANNED SETUP · 1:2.4 R:R' : 'CHASING EXTENDED CANDLE'}
        </span>
        <span
          className={`${styles.chartStatus} ${
            isReviewed ? styles.chartStatusGood : styles.chartStatusWarn
          }`}
        >
          {isReviewed ? 'Stop defined' : 'No stop set'}
        </span>
      </div>

      <svg
        viewBox="0 0 340 184"
        className={styles.chartSvg}
        role="img"
        aria-label={
          isReviewed
            ? 'Historical candlestick diagram showing disciplined pullback entry with defined invalidation stop and reward target'
            : 'Historical candlestick diagram showing impulsive late entry near the top of a green candle with no defined stop loss'
        }
      >
        {/* Subtle horizontal reference grid */}
        {[40, 80, 120, 160].map((gy) => (
          <line
            key={gy}
            x1="10"
            y1={gy}
            x2="330"
            y2={gy}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="3 4"
          />
        ))}

        {/* Prior resistance / support zone */}
        <line
          x1="10"
          y1="96"
          x2="330"
          y2="96"
          stroke="rgba(243, 188, 201, 0.35)"
          strokeDasharray="4 4"
          strokeWidth="1.2"
        />
        <text x="14" y="90" fill="rgba(243, 188, 201, 0.65)" fontSize="8.5" fontFamily="monospace">
          PRIOR ZONE
        </text>

        {/* Risk / Reward overlay zones */}
        {isReviewed ? (
          <>
            <rect
              x="210"
              y="42"
              width="116"
              height="60"
              rx="4"
              fill="rgba(52, 211, 153, 0.14)"
              stroke="rgba(52, 211, 153, 0.45)"
              strokeWidth="1"
            />
            <rect
              x="210"
              y="102"
              width="116"
              height="26"
              rx="4"
              fill="rgba(248, 113, 113, 0.16)"
              stroke="rgba(248, 113, 113, 0.45)"
              strokeWidth="1"
            />
            <line
              x1="205"
              y1="128"
              x2="328"
              y2="128"
              stroke="#f87171"
              strokeWidth="1.4"
              strokeDasharray="3 3"
            />
            <text x="215" y="54" fill="#6ee7b7" fontSize="8.5" fontWeight="700" fontFamily="monospace">
              TARGET ZONE
            </text>
            <text x="215" y="140" fill="#fca5a5" fontSize="8.5" fontWeight="700" fontFamily="monospace">
              INVALIDATION (-1R)
            </text>
          </>
        ) : (
          <>
            <rect
              x="240"
              y="56"
              width="86"
              height="96"
              rx="4"
              fill="rgba(245, 158, 11, 0.1)"
              stroke="rgba(248, 113, 113, 0.45)"
              strokeDasharray="4 3"
              strokeWidth="1"
            />
            <text x="246" y="146" fill="#fcd34d" fontSize="8.5" fontWeight="700" fontFamily="monospace">
              OPEN RISK ???
            </text>
          </>
        )}

        {/* Candles */}
        {CANDLES.map((c, idx) => {
          const bullish = c.close <= c.open;
          const top = Math.min(c.open, c.close);
          const height = Math.max(5, Math.abs(c.open - c.close));
          const color = bullish ? '#34d399' : '#f87171';
          const dim = isReviewed && idx > 7 ? 0.55 : !isReviewed && idx > 8 ? 0.72 : 1;
          return (
            <g key={idx} opacity={dim}>
              <line x1={c.x} y1={c.high} x2={c.x} y2={c.low} stroke={color} strokeWidth="1.6" />
              <rect
                x={c.x - 6}
                y={top}
                width="12"
                height={height}
                rx="2"
                fill={color}
              />
            </g>
          );
        })}

        {/* Entry marker */}
        {isReviewed ? (
          <g>
            <circle cx="220" cy="102" r="6" fill="#1b0c13" stroke="#6ee7b7" strokeWidth="2.4" />
            <rect x="136" y="150" width="90" height="20" rx="10" fill="rgba(16, 185, 129, 0.2)" stroke="#34d399" strokeWidth="1" />
            <text x="181" y="163" textAnchor="middle" fill="#a7f3d0" fontSize="8.5" fontWeight="700" fontFamily="monospace">
              PLANNED ENTRY
            </text>
          </g>
        ) : (
          <g>
            <circle cx="248" cy="56" r="6" fill="#1b0c13" stroke="#fbbf24" strokeWidth="2.4" />
            <rect x="192" y="14" width="116" height="20" rx="10" fill="rgba(245, 158, 11, 0.22)" stroke="#fbbf24" strokeWidth="1" />
            <text x="250" y="27" textAnchor="middle" fill="#fde68a" fontSize="8.5" fontWeight="700" fontFamily="monospace">
              LATE FOMO BUY
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

/**
 * Signature original LearnNEarn interactive journal teardown toggling between
 * an unplanned Impulse Entry and a 5x20 Reviewed Entry on the exact same chart.
 * Strictly hydrated from CMS `page:home` (`journalCompareSection`).
 */
export default function TradeCompareToggle({ section }) {
  const [mode, setMode] = useState('reviewed');

  if (!section || !section.impulse || !section.reviewed) return null;

  const isReviewed = mode === 'reviewed';
  const active = isReviewed ? section.reviewed : section.impulse;
  const clampedScore = Math.min(100, Math.max(0, Number(active.score) || 0));

  return (
    <section
      id="compare"
      className={styles.section}
      aria-labelledby="trade-compare-heading"
    >
      <div className={styles.wrap}>
        <header className={styles.header}>
          <div className={styles.eyebrow}>{section.eyebrow}</div>
          <h2 id="trade-compare-heading" className={styles.heading}>
            {section.heading}
          </h2>
          <p className={styles.subheading}>{section.subheading}</p>

          <div
            className={styles.toggleShell}
            role="tablist"
            aria-label="Compare impulse versus reviewed trade note"
          >
            <span
              className={`${styles.toggleThumb} ${
                isReviewed ? styles.toggleThumbRight : styles.toggleThumbLeft
              }`}
              aria-hidden="true"
            />
            <button
              type="button"
              role="tab"
              aria-selected={!isReviewed}
              className={`${styles.toggleBtn} ${!isReviewed ? styles.toggleBtnActive : ''}`}
              onClick={() => setMode('impulse')}
            >
              <WarningCircle size={16} weight={!isReviewed ? 'fill' : 'regular'} aria-hidden="true" />
              <span>{section.impulse.tabLabel}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isReviewed}
              className={`${styles.toggleBtn} ${isReviewed ? styles.toggleBtnActive : ''}`}
              onClick={() => setMode('reviewed')}
            >
              <CheckCircle size={16} weight={isReviewed ? 'fill' : 'regular'} aria-hidden="true" />
              <span>{section.reviewed.tabLabel}</span>
            </button>
          </div>
        </header>

        <article
          key={mode}
          className={`${styles.notebookCard} ${
            isReviewed ? styles.notebookReviewed : styles.notebookImpulse
          }`}
          role="tabpanel"
          aria-live="polite"
        >
          <div className={styles.cardTopBar}>
            <span className={styles.sampleTag}>{section.sampleTag}</span>
            <span
              className={`${styles.modeBadge} ${
                isReviewed ? styles.modeBadgeGood : styles.modeBadgeWarn
              }`}
            >
              {active.badgeLabel}
            </span>
          </div>

          <div className={styles.grid}>
            <HistoricalSnippetChart isReviewed={isReviewed} />

            <div className={styles.notesCol}>
              <div className={styles.rowsList}>
                {active.rows.map((row, idx) => (
                  <div key={`${mode}-${idx}`} className={styles.noteRow}>
                    <span className={styles.noteLabel}>{row.label}</span>
                    <span className={styles.noteValue}>{row.value}</span>
                  </div>
                ))}
              </div>

              <div className={styles.scoreCard}>
                <div className={styles.scoreHead}>
                  <span className={styles.scoreTitle}>5×20 Process Score</span>
                  <span
                    className={`${styles.scoreNumber} ${
                      isReviewed ? styles.scoreGood : styles.scoreWarn
                    }`}
                  >
                    {clampedScore} / 100 · {active.verdict}
                  </span>
                </div>
                <div className={styles.meterTrack} aria-hidden="true">
                  <div
                    className={`${styles.meterFill} ${
                      isReviewed ? styles.meterGood : styles.meterWarn
                    }`}
                    style={{ width: `${clampedScore}%` }}
                  />
                </div>
                <p className={styles.takeaway}>{active.takeaway}</p>
              </div>
            </div>
          </div>
        </article>

        <p className={styles.footnote}>{section.footnote}</p>
      </div>
    </section>
  );
}
