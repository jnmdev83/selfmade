'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Infinity as InfinityIcon,
  Lightbulb,
  PenNib,
  TrendUp,
} from '@phosphor-icons/react';
import styles from './HowItWorksCarousel.module.css';

const STEP_ICONS = {
  book: Lightbulb,
  chart: TrendUp,
  journal: PenNib,
  repeat: InfinityIcon,
};

function StepIcon({ iconKey }) {
  const Icon = STEP_ICONS[iconKey] || Lightbulb;
  return <Icon size="100%" weight="thin" aria-hidden="true" />;
}

const ART_THEMES = [
  styles.themeCrimson,
  styles.themeAmber,
  styles.themeSilver,
  styles.themeOculus,
];

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Pure 3D curved dark card transform for a signed float offset relative to center (0).
 * Produces a convex rainbow-crown arch with subtle Y-axis perspective recession and
 * luminance dimming (matching Daria's Dark Card Carousel without harsh bounce).
 */
function applyCardTransform(el, offset, isMobile) {
  const abs = Math.abs(offset);
  const sign = offset < 0 ? -1 : 1;

  // Responsive arc coordinates: desktop unchanged; mobile uses a softly tucked deck peek
  // so neighbor cards layer cleanly behind the hero card without jagged edge clipping.
  const step1X = isMobile ? 192 : 292;
  const step2X = isMobile ? 350 : 538;
  const step3X = isMobile ? 490 : 748;

  let x = 0;
  let y = 0;
  let scale = 1;
  let rotateY = 0;
  let brightness = 1;
  let opacity = 1;

  if (abs <= 1) {
    x = sign * abs * step1X;
    y = abs * (isMobile ? 14 : 22);
    scale = 1 - abs * (isMobile ? 0.14 : 0.14);
    rotateY = -sign * abs * (isMobile ? 7 : 14);
    brightness = 1 - abs * (isMobile ? 0.18 : 0.1);
    opacity = 1 - abs * (isMobile ? 0.36 : 0.1);
  } else if (abs <= 2) {
    const t = abs - 1;
    x = sign * (step1X + t * (step2X - step1X));
    y = (isMobile ? 14 : 22) + t * (isMobile ? 20 : 28);
    scale = 0.86 - t * (isMobile ? 0.14 : 0.15);
    rotateY = -sign * ((isMobile ? 7 : 14) + t * (isMobile ? 6 : 12));
    brightness = (isMobile ? 0.82 : 0.9) - t * 0.12;
    opacity = isMobile ? Math.max(0, 0.64 - t * 0.64) : 0.9 - t * 0.24;
  } else {
    const t = Math.min(1, abs - 2);
    x = sign * (step2X + t * (step3X - step2X));
    y = (isMobile ? 34 : 50) + t * 34;
    scale = 0.71 - t * 0.12;
    rotateY = -sign * ((isMobile ? 13 : 26) + t * 8);
    brightness = Math.max(0.68, 0.78 - t * 0.1);
    opacity = isMobile ? 0 : Math.max(0, 0.66 - t * 0.9);
  }

  const zIndex = Math.max(1, 20 - Math.round(abs * 5));
  const detailOpacity = Math.max(0, 1 - abs * 1.35);
  const pointerEvents = opacity < 0.15 ? 'none' : 'auto';

  el.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotateY(${rotateY.toFixed(2)}deg)`;
  el.style.filter = `brightness(${brightness.toFixed(3)})`;
  el.style.opacity = opacity.toFixed(3);
  el.style.zIndex = String(zIndex);
  el.style.pointerEvents = pointerEvents;
  el.style.setProperty('--detail-alpha', detailOpacity.toFixed(3));
}

/**
 * 5-card 3D curved Dark Card Carousel strictly hydrated from CMS `page:home` `howItWorks`.
 * Zero hardcoded copy; supports grab/drag, click-to-center, and keyboard Left/Right arrows.
 */
export default function HowItWorksCarousel({ section }) {
  const steps = useMemo(() => (Array.isArray(section?.steps) ? section.steps : []), [section]);
  const total = steps.length;

  const [activeIdx, setActiveIdx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef(null);
  const cardRefs = useRef(new Map());
  const posRef = useRef(0);
  const animRafRef = useRef(null);
  const dragRef = useRef(null);
  const draggedUntilRef = useRef(0);
  const isMobileRef = useRef(false);
  const windowCenterRef = useRef(0);

  // Render a circular virtual ring of 7 slots centered on the current rounded position
  // so dragging or clicking across wrap boundaries glides smoothly with zero pops.
  const [windowCenter, setWindowCenter] = useState(0);
  windowCenterRef.current = windowCenter;

  const visibleSlots = useMemo(() => {
    if (total === 0) return [];
    const list = [];
    const radius = total <= 1 ? 0 : 3;
    for (let rel = -radius; rel <= radius; rel += 1) {
      const virtualIdx = windowCenter + rel;
      const stepIdx = ((virtualIdx % total) + total) % total;
      list.push({ virtualIdx, stepIdx, step: steps[stepIdx] });
    }
    return list;
  }, [steps, total, windowCenter]);

  const paintAll = useCallback((pos) => {
    posRef.current = pos;
    const isMob = isMobileRef.current;
    for (const [vIdxStr, el] of cardRefs.current.entries()) {
      if (!el) continue;
      applyCardTransform(el, Number(vIdxStr) - pos, isMob);
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const sync = () => {
      isMobileRef.current = mq.matches;
      paintAll(posRef.current);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [paintAll]);

  useEffect(() => {
    paintAll(posRef.current);
  }, [visibleSlots, paintAll]);

  const stopAnim = useCallback(() => {
    if (animRafRef.current) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
  }, []);

  useEffect(() => () => stopAnim(), [stopAnim]);

  const animateTo = useCallback(
    (targetPos) => {
      if (total <= 1) return;
      stopAnim();
      const startPos = posRef.current;
      const rounded = Math.round(targetPos);
      const nextLogical = ((rounded % total) + total) % total;
      setActiveIdx(nextLogical);

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (reduced || Math.abs(targetPos - startPos) < 0.001) {
        setWindowCenter(rounded);
        paintAll(rounded);
        return;
      }

      const distance = Math.abs(targetPos - startPos);
      const duration = Math.min(720, Math.max(420, 480 * Math.sqrt(distance)));
      const startedAt = performance.now();

      const frame = (now) => {
        const elapsed = now - startedAt;
        const progress = Math.min(1, elapsed / duration);
        const eased = easeOutCubic(progress);
        paintAll(startPos + (targetPos - startPos) * eased);

        if (progress < 1) {
          animRafRef.current = requestAnimationFrame(frame);
        } else {
          animRafRef.current = null;
          setWindowCenter(rounded);
          paintAll(rounded);
        }
      };

      animRafRef.current = requestAnimationFrame(frame);
    },
    [paintAll, stopAnim, total]
  );

  function handlePointerDown(e) {
    if (total <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragRef.current) return;
    stopAnim();
    const now = performance.now();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      prevX: e.clientX,
      lastTime: now,
      prevTime: now,
      startPos: posRef.current,
      locked: false,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
    };
  }

  function handlePointerMove(e) {
    const drag = dragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const now = performance.now();

    if (!drag.locked) {
      // Generous threshold so a slight finger wiggle during a tap still registers as a click.
      const lockPx = drag.pointerType === 'touch' ? 12 : 8;
      if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null;
        if (Math.abs(posRef.current - Math.round(posRef.current)) > 0.01) {
          animateTo(Math.round(posRef.current));
        }
        return;
      }
      if (Math.abs(dx) > lockPx && Math.abs(dx) > Math.abs(dy)) {
        drag.locked = true;
        setIsDragging(true);
        try {
          stageRef.current?.setPointerCapture(drag.pointerId);
        } catch {
          // Ignore pointer capture restrictions cleanly.
        }
      } else {
        return;
      }
    }

    drag.prevX = drag.lastX;
    drag.prevTime = drag.lastTime;
    drag.lastX = e.clientX;
    drag.lastTime = now;

    const stride = isMobileRef.current ? 190 : 270;
    const nextPos = drag.startPos + -dx / stride;
    paintAll(nextPos);

    // Keep the virtual ring recentered during long multi-card drags.
    const nextCenter = Math.round(nextPos);
    if (Math.abs(nextCenter - windowCenterRef.current) >= 1) {
      setWindowCenter(nextCenter);
    }
  }

  function handlePointerEnd(e) {
    const drag = dragRef.current;
    if (!drag || (e?.pointerId !== undefined && e.pointerId !== drag.pointerId)) return;
    dragRef.current = null;
    setIsDragging(false);

    if (!drag.locked) {
      // Never leave cards stranded halfway if a previous glide was interrupted by touch/cancel.
      if (Math.abs(posRef.current - Math.round(posRef.current)) > 0.01) {
        animateTo(Math.round(posRef.current));
      }
      return;
    }

    // Track lastX so pointercancel (where e.clientX can be 0) still resolves cleanly.
    const finalX = e?.type === 'pointercancel' ? drag.lastX : (e?.clientX ?? drag.lastX);
    const dx = finalX - drag.startX;
    const dt = Math.max(16, drag.lastTime - drag.prevTime);
    const vx = (drag.lastX - drag.prevX) / dt;
    const deltaSlots = posRef.current - drag.startPos;

    let target = Math.round(posRef.current);
    const isFlick = Math.abs(vx) > 0.35 && Math.abs(dx) > 18;
    const isShortSwipe = Math.abs(dx) > 28 && Math.abs(deltaSlots) < 0.5;
    if (isFlick || isShortSwipe) {
      target = Math.round(drag.startPos) + (dx < 0 ? 1 : -1);
    }

    draggedUntilRef.current = Date.now() + 260;
    animateTo(target);
  }

  function handleKeyDown(e) {
    if (total <= 1) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      animateTo(Math.round(posRef.current) + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      animateTo(Math.round(posRef.current) - 1);
    }
  }

  if (!section || total === 0) return null;

  const activeStep = steps[activeIdx] || steps[0];

  return (
    <section id="how" className={styles.section} aria-labelledby="how-it-works-heading">
      <div className={styles.headWrap}>
        <div className={styles.eyebrow}>{section.eyebrow}</div>
        <h2 id="how-it-works-heading" className={styles.heading}>
          {section.heading}
        </h2>
      </div>

      <p className={styles.srOnly} aria-live="polite">
        {activeStep ? `${activeStep.number} ${activeStep.title}: ${activeStep.description}` : ''}
      </p>

      <div
        ref={stageRef}
        className={`${styles.stage} ${isDragging ? styles.stageDragging : ''}`}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label={section.carouselLabel}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
      >
        <div className={styles.perspective}>
          {visibleSlots.map(({ virtualIdx, stepIdx, step }) => {
            const themeClass = ART_THEMES[stepIdx % ART_THEMES.length];
            const isCenter = virtualIdx === windowCenter;

            return (
              <button
                key={virtualIdx}
                type="button"
                ref={(node) => {
                  if (node) cardRefs.current.set(String(virtualIdx), node);
                  else cardRefs.current.delete(String(virtualIdx));
                }}
                className={`${styles.card} ${themeClass}`}
                tabIndex={isCenter ? 0 : -1}
                aria-label={`${step.number} ${step.title}. ${step.description}`}
                onClick={(e) => {
                  if (Date.now() < draggedUntilRef.current) {
                    e.preventDefault();
                    return;
                  }
                  e.currentTarget.blur();
                  if (
                    Math.round(posRef.current) !== virtualIdx ||
                    Math.abs(posRef.current - virtualIdx) > 0.01
                  ) {
                    animateTo(virtualIdx);
                  }
                }}
              >
                <span className={styles.artOrb} aria-hidden="true" />
                <span className={styles.artIcon} aria-hidden="true">
                  <StepIcon iconKey={step.iconKey} />
                </span>
                <span className={styles.scrim} aria-hidden="true" />

                <span className={styles.caption}>
                  <span className={styles.metaLine}>{step.number}</span>
                  <span className={styles.titleLine}>{step.title}</span>
                  <span className={styles.descLine}>{step.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {total > 1 && (
        <div className={styles.mobileDots} role="tablist" aria-label="Carousel steps">
          {steps.map((step, idx) => {
            const isSelected = idx === activeIdx;
            return (
              <button
                key={step.number || idx}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={`Go to ${step.number} ${step.title}`}
                className={`${styles.mobileDot} ${isSelected ? styles.mobileDotActive : ''}`}
                onClick={() => {
                  const base = Math.round(posRef.current);
                  const currentLogical = ((base % total) + total) % total;
                  let delta = idx - currentLogical;
                  if (delta > total / 2) delta -= total;
                  if (delta < -total / 2) delta += total;
                  animateTo(base + delta);
                }}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
