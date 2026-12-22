'use client';

import { Children, useCallback, useRef, useState } from 'react';
import styles from './MobileCarousel.module.css';

/**
 * ClassMitra-inspired native scroll-snap mobile carousel wrapper.
 * Renders the exact multi-column `gridClassName` untouched on desktop (> 720px),
 * and transforms children into a swipeable horizontal card carousel with counter,
 * prev/next controls, next-card peek, and tap-to-jump dot indicators on mobile.
 */
export default function MobileCarousel({
  children,
  gridClassName = '',
  label = 'Swipe cards',
  slideWidth = '84%',
  ariaLabel,
  id,
}) {
  const items = Children.toArray(children).filter(Boolean);
  const total = items.length;
  const trackRef = useRef(null);
  const [activeIdx, setActiveIdx] = useState(0);

  const handleScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el || total <= 1) return;
    const firstChild = el.firstElementChild;
    const step = firstChild ? firstChild.getBoundingClientRect().width + 12 : el.clientWidth;
    if (step <= 0) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (maxScroll > 0 && el.scrollLeft >= maxScroll - 4) {
      setActiveIdx(total - 1);
      return;
    }
    const next = Math.max(0, Math.min(total - 1, Math.round(el.scrollLeft / step)));
    setActiveIdx(next);
  }, [total]);

  const scrollTo = useCallback(
    (targetIdx) => {
      const clamped = Math.max(0, Math.min(total - 1, targetIdx));
      setActiveIdx(clamped);
      const el = trackRef.current;
      if (!el) return;
      const targetChild = el.children[clamped];
      if (targetChild) {
        el.scrollTo({ left: targetChild.offsetLeft - el.offsetLeft, behavior: 'smooth' });
      }
    },
    [total]
  );

  if (total === 0) return null;

  return (
    <div
      id={id}
      className={styles.root}
      style={{ '--mc-slide-width': slideWidth }}
      aria-label={ariaLabel || label}
    >
      {total > 1 && (
        <div className={styles.headerBar}>
          <div className={styles.labelGroup}>
            <span className={styles.pulseDot} aria-hidden="true" />
            <span className={styles.label}>{label}</span>
          </div>
          <div className={styles.controls}>
            <span className={styles.counter}>
              {activeIdx + 1} / {total}
            </span>
            <div className={styles.arrowGroup}>
              <button
                type="button"
                className={styles.arrowBtn}
                disabled={activeIdx === 0}
                onClick={() => scrollTo(activeIdx - 1)}
                aria-label={`Previous ${label}`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                className={styles.arrowBtn}
                disabled={activeIdx >= total - 1}
                onClick={() => scrollTo(activeIdx + 1)}
                aria-label={`Next ${label}`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        ref={trackRef}
        onScroll={handleScroll}
        className={`${gridClassName} ${total > 1 ? styles.track : ''}`.trim()}
      >
        {children}
      </div>

      {total > 1 && (
        <div className={styles.dots} role="tablist" aria-label={`${label} slides`}>
          {items.map((_, idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={activeIdx === idx}
              aria-label={`Go to slide ${idx + 1} of ${total}`}
              className={`${styles.dot} ${activeIdx === idx ? styles.dotActive : ''}`}
              onClick={() => scrollTo(idx)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
