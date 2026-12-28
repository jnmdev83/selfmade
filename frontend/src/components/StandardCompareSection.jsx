'use client';

import { useState } from 'react';
import { Check, X } from '@phosphor-icons/react';
import styles from './StandardCompareSection.module.css';

/**
 * Clean two-column LearnNEarn standard comparison with synced paired-row hover highlights.
 * Strictly hydrated from CMS `page:home` (`standardSection`) with zero hardcoded fallback copy.
 */
export default function StandardCompareSection({ section }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const pairs = Array.isArray(section?.pairs) ? section.pairs : [];

  if (!section || pairs.length === 0) return null;

  return (
    <section
      id="standard"
      className={styles.section}
      aria-labelledby="standard-compare-heading"
    >
      <div className={styles.wrap}>
        <header className={styles.header}>
          <div className={styles.eyebrow}>{section.eyebrow}</div>
          <h2 id="standard-compare-heading" className={styles.heading}>
            <span className={styles.headingPrimary}>{section.headingPrimary}</span>{' '}
            <span className={styles.headingMuted}>{section.headingMuted}</span>
          </h2>
        </header>

        <div
          className={styles.grid}
          style={{ '--pair-count': pairs.length }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Left card: What we leave behind */}
          <div className={`${styles.card} ${styles.cardLeft}`}>
            <div className={styles.cardEyebrowLeft}>{section.leftTitle}</div>
            <ul className={styles.list}>
              {pairs.map((pair, idx) => {
                const isActive = hoveredIdx === idx;
                const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;
                return (
                  <li
                    key={`bf-${idx}`}
                    className={`${styles.row} ${isActive ? styles.rowActiveLeft : ''} ${
                      isDimmed ? styles.rowDim : ''
                    }`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                  >
                    <span className={`${styles.iconBadge} ${styles.iconBad}`} aria-hidden="true">
                      <X size={12} weight="bold" />
                    </span>
                    <span className={styles.textLeft}>{pair.before}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Right card: What you get here */}
          <div className={`${styles.card} ${styles.cardRight}`}>
            <div className={styles.cardEyebrowRight}>{section.rightTitle}</div>
            <ul className={styles.list}>
              {pairs.map((pair, idx) => {
                const isActive = hoveredIdx === idx;
                const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;
                return (
                  <li
                    key={`af-${idx}`}
                    className={`${styles.row} ${isActive ? styles.rowActiveRight : ''} ${
                      isDimmed ? styles.rowDim : ''
                    }`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                  >
                    <span className={`${styles.iconBadge} ${styles.iconGood}`} aria-hidden="true">
                      <Check size={12} weight="bold" />
                    </span>
                    <span className={styles.textRight}>{pair.after}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {section.footerNote && (
          <p className={styles.footerNote}>{section.footerNote}</p>
        )}
      </div>
    </section>
  );
}
