'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CaretLeft, CaretRight, Star } from '@phosphor-icons/react';
import styles from './TestimonialsCarousel.module.css';

const TONE_CLASSES = {
  sand: styles.toneSand,
  blush: styles.toneBlush,
  ivory: styles.toneIvory,
  sage: styles.toneSage,
};

const AUTO_TONE_ORDER = ['sand', 'blush', 'ivory', 'sage'];

function getInitials(name) {
  return (
    String(name || 'LN')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || '')
      .join('')
      .toUpperCase() || 'LN'
  );
}

/**
 * Editorial learner testimonials carousel strictly hydrated from CMS `page:home`
 * (`testimonialsSection`). Supports prev/next buttons, pill dots, keyboard arrows,
 * and mobile touch swipe with zero hardcoded fallback copy.
 */
export default function TestimonialsCarousel({ section }) {
  const items = Array.isArray(section?.items) ? section.items : [];
  const total = items.length;
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState('next');
  const [inView, setInView] = useState(false);
  const sectionRef = useRef(null);
  const swipeStartRef = useRef(null);

  const safeIndex = total > 0 ? activeIndex % total : 0;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.95 && rect.bottom > 0) {
      setInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (activeIndex >= total && total > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, total]);

  const goTo = useCallback(
    (nextIdx, dir) => {
      if (total <= 1) return;
      const wrapped = ((nextIdx % total) + total) % total;
      setInView(true);
      setDirection(dir || (nextIdx >= safeIndex ? 'next' : 'prev'));
      setActiveIndex(wrapped);
    },
    [safeIndex, total]
  );

  const handlePrev = useCallback(() => goTo(safeIndex - 1, 'prev'), [goTo, safeIndex]);
  const handleNext = useCallback(() => goTo(safeIndex + 1, 'next'), [goTo, safeIndex]);

  const handleKeyDown = (e) => {
    if (total <= 1) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    }
  };

  const handleTouchStart = (e) => {
    if (total <= 1 || !e.touches?.[0]) return;
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e) => {
    if (!swipeStartRef.current || !e.changedTouches?.[0]) return;
    const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
    const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) handleNext();
      else handlePrev();
    }
  };

  if (!section || total === 0) return null;

  const active = items[safeIndex];
  const quoteWords = String(active.quote || '').trim().split(/\s+/).filter(Boolean);
  const starsCount = Math.min(5, Math.max(1, Number(active.rating) || 5));
  const toneKey =
    active.tone && TONE_CLASSES[active.tone]
      ? active.tone
      : AUTO_TONE_ORDER[safeIndex % AUTO_TONE_ORDER.length];
  const toneClass = TONE_CLASSES[toneKey] || styles.toneSand;

  return (
    <section
      ref={sectionRef}
      id="stories"
      className={styles.section}
      aria-labelledby="testimonials-heading"
    >
      <div className={styles.wrap}>
        <header className={styles.header}>
          <div className={styles.eyebrow}>{section.eyebrow}</div>
          <h2 id="testimonials-heading" className={styles.heading}>
            <span className={styles.headingPrimary}>{section.headingPrimary}</span>{' '}
            <span className={styles.headingMuted}>{section.headingMuted}</span>
          </h2>
        </header>

        <div
          className={styles.carouselShell}
          role="region"
          aria-roledescription="carousel"
          aria-label={section.carouselLabel}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {total > 1 && (
            <button
              type="button"
              className={`${styles.arrowBtn} ${styles.arrowDesktop}`}
              onClick={handlePrev}
              aria-label="Previous testimonial"
            >
              <CaretLeft size={18} weight="bold" aria-hidden="true" />
            </button>
          )}

          <div className={styles.cardViewport}>
            <article
              key={`${active.id || safeIndex}-${direction}`}
              className={`${styles.card} ${toneClass} ${
                direction === 'prev' ? styles.enterFromLeft : styles.enterFromRight
              }`}
              aria-live="polite"
            >
              <div
                className={styles.stars}
                aria-label={`${starsCount} out of 5 stars`}
              >
                {Array.from({ length: starsCount }).map((_, idx) => (
                  <Star
                    key={idx}
                    size={18}
                    weight="fill"
                    className={styles.starIcon}
                    aria-hidden="true"
                  />
                ))}
              </div>

              <blockquote
                className={styles.quote}
                aria-label={`“${active.quote}”`}
              >
                <span aria-hidden="true">
                  &ldquo;
                  {quoteWords.map((word, idx) => (
                    <span key={`${active.id || safeIndex}-w-${idx}`}>
                      <span
                        className={`${styles.word} ${inView ? styles.wordReveal : ''}`}
                        style={{
                          animationDelay: `${Math.min(idx * 85, 2200)}ms`,
                        }}
                      >
                        {word}
                      </span>
                      {idx < quoteWords.length - 1 ? ' ' : ''}
                    </span>
                  ))}
                  &rdquo;
                </span>
              </blockquote>

              <footer className={styles.authorRow}>
                <span className={styles.avatar} aria-hidden="true">
                  {getInitials(active.authorName)}
                </span>
                <div className={styles.authorText}>
                  <span className={styles.authorName}>{active.authorName}</span>
                  <span className={styles.authorMeta}>{active.authorMeta}</span>
                </div>
              </footer>
            </article>
          </div>

          {total > 1 && (
            <button
              type="button"
              className={`${styles.arrowBtn} ${styles.arrowDesktop}`}
              onClick={handleNext}
              aria-label="Next testimonial"
            >
              <CaretRight size={18} weight="bold" aria-hidden="true" />
            </button>
          )}
        </div>

        {total > 1 && (
          <div className={styles.controlsRow}>
            <button
              type="button"
              className={`${styles.arrowBtn} ${styles.arrowMobile}`}
              onClick={handlePrev}
              aria-label="Previous testimonial"
            >
              <CaretLeft size={16} weight="bold" aria-hidden="true" />
            </button>

            <div className={styles.dots} role="tablist" aria-label="Choose testimonial">
              {items.map((item, idx) => {
                const isSelected = idx === safeIndex;
                return (
                  <button
                    key={item.id || idx}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`Show testimonial ${idx + 1} of ${total} by ${item.authorName}`}
                    className={`${styles.dot} ${isSelected ? styles.dotActive : ''}`}
                    onClick={() => goTo(idx, idx > safeIndex ? 'next' : 'prev')}
                  />
                );
              })}
            </div>

            <button
              type="button"
              className={`${styles.arrowBtn} ${styles.arrowMobile}`}
              onClick={handleNext}
              aria-label="Next testimonial"
            >
              <CaretRight size={16} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
