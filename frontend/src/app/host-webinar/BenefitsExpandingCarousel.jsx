'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  CaretLeft,
  CaretRight,
  ChartLineUp,
  CurrencyInr,
  PresentationChart,
  ShieldCheck,
  Sparkle,
} from '@phosphor-icons/react';
import styles from './BenefitsExpandingCarousel.module.css';

const BENEFITS = [
  {
    id: 'spotlight',
    tag: 'SPOTLIGHT',
    badge: 'Homepage carousel feature',
    icon: ChartLineUp,
    title: 'Prime Homepage Spotlight',
    text: 'Your upcoming live session appears right above “Who It’s For” in our rotating webinar carousel — putting your name directly in front of active learners.',
    theme: styles.themeSpotlight,
  },
  {
    id: 'live-room',
    tag: 'LIVE ROOM',
    badge: 'HD video · screen share · chat',
    icon: PresentationChart,
    title: 'Built-In Live Streaming Room',
    text: 'Host with HD video, audio, screen sharing, and real-time Q&A chat inside the browser via LiveKit — no Zoom links, downloads, or external accounts needed.',
    theme: styles.themeLiveRoom,
  },
  {
    id: 'monetise',
    tag: 'MONETISE',
    badge: 'Free open or Razorpay-paid',
    icon: CurrencyInr,
    title: 'Host Free or Paid Sessions',
    text: 'Run free open clinics to build your following or monetise deep-dive workshops with Razorpay. Paid rooms enforce private, non-shareable room tokens.',
    theme: styles.themeMonetise,
  },
  {
    id: 'profile',
    tag: 'PROFILE',
    badge: 'Ratings · bio · specialisations',
    icon: Sparkle,
    title: 'Premium Hover Profile Card',
    text: 'Attendees can hover over your name to inspect your portrait, city, experience, ratings, specialisations, languages, certifications, and full faculty link.',
    theme: styles.themeProfile,
  },
  {
    id: 'trust',
    tag: 'TRUST',
    badge: 'Verified & SEBI display',
    icon: ShieldCheck,
    title: 'Verified Trust & Credibility',
    text: 'Stand out with Quality-reviewed mentor badges and optional SEBI registration display inside an honest, education-first learning environment.',
    theme: styles.themeTrust,
  },
  {
    id: 'automation',
    tag: 'AUTOMATION',
    badge: 'Auto-expires when ended',
    icon: CalendarCheck,
    title: 'Zero Manual Cleanup',
    text: 'Webinars rotate automatically once scheduled and disappear the moment they end — or click “End Webinar for All” right inside the live room.',
    theme: styles.themeAutomation,
  },
];

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

/**
 * Plasma-inspired zero-reflow expanding horizontal carousel for mentor hosting benefits.
 * Uses `overflow: clip` + `scrollLeft = 0` reset + GPU `clip-path` so clicking peeking
 * cards never clips or shifts the track sideways.
 */
export default function BenefitsExpandingCarousel({ studioHref }) {
  const total = BENEFITS.length;
  const [activeLogicalIdx, setActiveLogicalIdx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef(null);
  const trackRef = useRef(null);
  const posRef = useRef(total);
  const animRafRef = useRef(null);
  const dragRef = useRef(null);
  const draggedUntilRef = useRef(0);

  const slots = useMemo(() => {
    const list = [];
    for (let copy = 0; copy < 3; copy += 1) {
      BENEFITS.forEach((item, idx) => {
        list.push({
          item,
          slot: copy * total + idx,
          logicalIdx: idx,
          isClone: copy !== 1,
        });
      });
    }
    return list;
  }, [total]);

  const applyPos = useCallback((val) => {
    posRef.current = val;
    if (trackRef.current) {
      trackRef.current.style.setProperty('--stories-position', String(val));
    }
  }, []);

  const stopAnimation = useCallback(() => {
    if (animRafRef.current) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
  }, []);

  useEffect(() => () => stopAnimation(), [stopAnimation]);

  const animateToSlot = useCallback(
    (targetSlot) => {
      if (viewportRef.current && viewportRef.current.scrollLeft !== 0) {
        viewportRef.current.scrollLeft = 0;
      }

      stopAnimation();
      const startPos = posRef.current;
      const logical = ((Math.round(targetSlot) % total) + total) % total;
      setActiveLogicalIdx(logical);

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (reduced || Math.abs(targetSlot - startPos) < 0.001) {
        applyPos(total + logical);
        return;
      }

      const distance = Math.abs(targetSlot - startPos);
      const duration = Math.min(800, Math.max(460, 520 * Math.sqrt(distance)));
      const startedAt = performance.now();

      const frame = (now) => {
        const elapsed = now - startedAt;
        const progress = Math.min(1, elapsed / duration);
        const eased = easeOutQuart(progress);
        applyPos(startPos + (targetSlot - startPos) * eased);

        if (progress < 1) {
          animRafRef.current = requestAnimationFrame(frame);
        } else {
          animRafRef.current = null;
          applyPos(total + logical);
        }
      };

      animRafRef.current = requestAnimationFrame(frame);
    },
    [applyPos, stopAnimation, total]
  );

  const stepBy = useCallback(
    (delta) => {
      animateToSlot(Math.round(posRef.current) + delta);
    },
    [animateToSlot]
  );

  function getSlotStridePx() {
    if (!trackRef.current) return 320;
    const cs = getComputedStyle(trackRef.current);
    const firstCard = trackRef.current.firstElementChild;
    const gap = parseFloat(cs.gap) || 20;
    if (firstCard) return firstCard.getBoundingClientRect().width + gap;
    return 320;
  }

  function handlePointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragRef.current) return;
    stopAnimation();
    const now = performance.now();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      prevX: e.clientX,
      lastTime: now,
      prevTime: now,
      startPos: posRef.current,
      stride: getSlotStridePx(),
      lockedHorizontal: false,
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

    if (!drag.lockedHorizontal) {
      const lockPx = drag.pointerType === 'touch' ? 12 : 8;
      if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null;
        if (Math.abs(posRef.current - Math.round(posRef.current)) > 0.01) {
          animateToSlot(Math.round(posRef.current));
        }
        return;
      }
      if (Math.abs(dx) > lockPx && Math.abs(dx) > Math.abs(dy)) {
        drag.lockedHorizontal = true;
        setIsDragging(true);
        try {
          viewportRef.current?.setPointerCapture(drag.pointerId);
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

    let nextPos = drag.startPos + -dx / Math.max(180, drag.stride);
    if (nextPos < 0.5) nextPos += total;
    if (nextPos > total * 2.5) nextPos -= total;
    applyPos(nextPos);
  }

  function handlePointerEnd(e) {
    const drag = dragRef.current;
    if (!drag || (e?.pointerId !== undefined && e.pointerId !== drag.pointerId)) return;
    dragRef.current = null;
    setIsDragging(false);

    if (!drag.lockedHorizontal) {
      if (Math.abs(posRef.current - Math.round(posRef.current)) > 0.01) {
        animateToSlot(Math.round(posRef.current));
      }
      return;
    }

    const finalX = e?.type === 'pointercancel' ? drag.lastX : (e?.clientX ?? drag.lastX);
    const dx = finalX - drag.startX;
    const dt = Math.max(16, drag.lastTime - drag.prevTime);
    const vx = (drag.lastX - drag.prevX) / dt;
    const deltaSlots = posRef.current - drag.startPos;

    let targetSlot = Math.round(posRef.current);
    const isFlick = Math.abs(vx) > 0.35 && Math.abs(dx) > 18;
    const isShortSwipe = Math.abs(dx) > 28 && Math.abs(deltaSlots) < 0.5;
    if (isFlick || isShortSwipe) {
      targetSlot = Math.round(drag.startPos) + (dx < 0 ? 1 : -1);
    }

    draggedUntilRef.current = Date.now() + 260;
    animateToSlot(targetSlot);
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBy(-1);
    }
  }

  const activeItem = BENEFITS[activeLogicalIdx] || BENEFITS[0];

  return (
    <section className={styles.section} aria-labelledby="host-benefits-heading">
      <div className={styles.headWrap}>
        <div className={styles.head}>
          <div className={styles.headCopy}>
            <div className={styles.eyebrow}>Why host with us</div>
            <h2 id="host-benefits-heading" className={styles.title}>
              Built for serious market educators
            </h2>
            <p className={styles.sub}>
              Everything you need to run polished live clinics, grow your faculty profile, and
              keep every session compliant and effortless to manage.
            </p>
          </div>

          <div className={styles.controls}>
            <span className={styles.countPill}>
              {String(activeLogicalIdx + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
            </span>
            <div className={styles.splitNav} role="group" aria-label="Benefits carousel controls">
              <button
                type="button"
                className={`${styles.splitBtn} ${styles.splitBtnLeft}`}
                aria-label="Previous benefit"
                onClick={() => stepBy(-1)}
              >
                <CaretLeft size={14} weight="fill" aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`${styles.splitBtn} ${styles.splitBtnRight}`}
                aria-label="Next benefit"
                onClick={() => stepBy(1)}
              >
                <CaretRight size={14} weight="fill" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <p className={styles.srOnly} aria-live="polite">
        {activeItem.title}
      </p>

      <div
        ref={viewportRef}
        className={`${styles.viewport} ${isDragging ? styles.viewportDragging : ''}`}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label="Mentor hosting benefits"
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
      >
        <div
          ref={trackRef}
          className={styles.track}
          style={{ '--stories-position': total }}
        >
          {slots.map(({ item, slot, logicalIdx, isClone }) => {
            const Icon = item.icon;
            const isActive = logicalIdx === activeLogicalIdx;

            return (
              <div
                key={`${slot}-${item.id}`}
                className={styles.slot}
                style={{ '--stories-slot': slot }}
                aria-hidden={isClone || undefined}
              >
                <article className={`${styles.card} ${item.theme}`}>
                  <div className={styles.gridOverlay} aria-hidden="true" />
                  <div className={styles.watermark} aria-hidden="true">
                    <Icon size={172} weight="duotone" />
                  </div>
                  <div className={styles.bottomScrim} aria-hidden="true" />

                  <div className={styles.topRow}>
                    <span className={styles.iconTile} aria-hidden="true">
                      <Icon size={21} weight="duotone" />
                    </span>
                    <span className={styles.tagPill}>{item.tag}</span>
                  </div>

                  <button
                    type="button"
                    className={styles.expandHit}
                    tabIndex={-1}
                    aria-hidden={isActive && !isClone}
                    aria-label={`Explore ${item.title}`}
                    onClick={(e) => {
                      if (Date.now() < draggedUntilRef.current) {
                        e.preventDefault();
                        return;
                      }
                      e.currentTarget.blur();
                      animateToSlot(slot);
                    }}
                  />

                  <div className={styles.copy}>
                    <div className={styles.titlePos}>
                      <div className={styles.titleTrack}>
                        <div className={styles.kicker}>{item.badge}</div>
                        <h3 className={styles.cardTitle}>{item.title}</h3>
                      </div>
                    </div>

                    <div className={styles.detail}>
                      <p className={styles.cardDesc}>{item.text}</p>
                      <div className={styles.actionRow}>
                        <a
                          href={studioHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.glassCta}
                          tabIndex={!isClone && isActive ? 0 : -1}
                          onClick={(e) => {
                            if (Date.now() < draggedUntilRef.current) {
                              e.preventDefault();
                            }
                          }}
                        >
                          <span>Start hosting in Studio</span>
                          <ArrowRight size={13} weight="bold" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
