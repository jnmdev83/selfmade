'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Broadcast,
  CaretLeft,
  CaretRight,
  CheckCircle,
  Clock,
} from '@phosphor-icons/react';
import { apiRequest } from '../lib/api-client';
import styles from './UpcomingWebinarsStrip.module.css';

function formatCountdown(startsAt, endsAt, nowMs) {
  const startMs = new Date(startsAt).getTime();
  const endMs = new Date(endsAt).getTime();
  if (nowMs >= startMs && nowMs < endMs) {
    const minsLeft = Math.max(1, Math.round((endMs - nowMs) / 60000));
    return `Live · ${minsLeft}m left`;
  }
  const diffMin = Math.round((startMs - nowMs) / 60000);
  if (diffMin <= 0) return 'Starting now';
  if (diffMin < 60) return `In ${diffMin}m`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    const remMin = diffMin % 60;
    return remMin > 0 ? `In ${diffHours}h ${remMin}m` : `In ${diffHours}h`;
  }
  return new Date(startsAt).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Compact horizontal carousel of up to 10 upcoming/live webinars placed above "WHO IT'S FOR".
 * Automatically removes webinars once `endsAt` passes and refreshes the feed so newer
 * scheduled webinars rotate in smoothly.
 */
export default function UpcomingWebinarsStrip({ initialWebinars = [] }) {
  const [webinars, setWebinars] = useState(initialWebinars);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const trackRef = useRef(null);

  const refreshUpcoming = useCallback(async () => {
    try {
      const res = await apiRequest('/webinars/upcoming?limit=10', {
        fresh: true,
        skipAuthRefresh: true,
      });
      if (Array.isArray(res?.webinars)) {
        setWebinars(res.webinars);
      }
    } catch {
      // Keep current list cleanly on transient network issues.
    }
  }, []);

  useEffect(() => {
    if (!initialWebinars || initialWebinars.length === 0) {
      refreshUpcoming();
    }
  }, [initialWebinars, refreshUpcoming]);

  useEffect(() => {
    const tick = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => clearInterval(tick);
  }, []);

  const activeWebinars = useMemo(() => {
    return webinars.filter(
      (w) =>
        w &&
        w.status !== 'ENDED' &&
        w.status !== 'CANCELLED' &&
        new Date(w.endsAt).getTime() > nowMs
    );
  }, [webinars, nowMs]);

  useEffect(() => {
    if (webinars.length > 0 && activeWebinars.length < webinars.length) {
      refreshUpcoming();
    }
  }, [activeWebinars.length, webinars.length, refreshUpcoming]);

  function scrollByCards(dir) {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, Math.floor(el.clientWidth * 0.78));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  }

  if (activeWebinars.length === 0) {
    return null;
  }

  return (
    <section
      id="webinars"
      className={styles.section}
      aria-labelledby="upcoming-webinars-heading"
    >
      <div className={styles.wrap}>
        <div className={styles.head}>
          <div>
            <div className={styles.eyebrow}>Live Webinars</div>
            <h2 id="upcoming-webinars-heading" className={styles.title}>
              Upcoming mentor sessions
            </h2>
            <p className={styles.sub}>
              Join live market clinics &amp; Q&amp;A rooms. Ended sessions disappear automatically.
            </p>
          </div>

          <div className={styles.controls}>
            <span className={styles.countPill}>{activeWebinars.length} upcoming</span>
            <button
              type="button"
              className={styles.navBtn}
              aria-label="Scroll webinars left"
              onClick={() => scrollByCards(-1)}
            >
              <CaretLeft size={18} weight="bold" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.navBtn}
              aria-label="Scroll webinars right"
              onClick={() => scrollByCards(1)}
            >
              <CaretRight size={18} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div ref={trackRef} className={styles.track} role="list">
          {activeWebinars.slice(0, 10).map((w) => {
            const isLive =
              w.status === 'LIVE' ||
              (new Date(w.startsAt).getTime() <= nowMs &&
                new Date(w.endsAt).getTime() > nowMs);
            return (
              <Link
                key={w.id}
                href={`/webinars/${encodeURIComponent(w.slug)}`}
                className={styles.card}
                role="listitem"
              >
                <div className={styles.media}>
                  {w.coverImageUrl ? (
                    <img
                      src={w.coverImageUrl}
                      alt={w.title}
                      className={styles.mediaImg}
                      loading="lazy"
                    />
                  ) : null}

                  <div className={styles.topBadges}>
                    {isLive ? (
                      <span className={styles.liveBadge}>
                        <span className={styles.liveDot} aria-hidden="true" />
                        LIVE NOW
                      </span>
                    ) : (
                      <span className={styles.topicBadge}>{w.topicTag || 'LIVE'}</span>
                    )}
                    <span
                      className={`${styles.priceBadge} ${w.isFree ? styles.priceFree : styles.pricePaid
                        }`}
                    >
                      {w.isFree ? 'FREE' : `₹${Number(w.priceInr).toLocaleString('en-IN')}`}
                    </span>
                  </div>

                  <div className={styles.timeStrip}>
                    {isLive ? (
                      <Broadcast size={14} weight="fill" aria-hidden="true" />
                    ) : (
                      <Clock size={14} aria-hidden="true" />
                    )}
                    <span suppressHydrationWarning>{formatCountdown(w.startsAt, w.endsAt, nowMs)}</span>
                  </div>
                </div>

                <div className={styles.body}>
                  <h3 className={styles.cardTitle}>{w.title}</h3>
                  <div className={styles.hostRow}>
                    <span>{w.host?.name || 'Mentor'}</span>
                    {w.host?.verified && (
                      <CheckCircle
                        size={14}
                        weight="fill"
                        color="var(--color-primary)"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className={styles.footer}>
                    <span className={styles.duration}>{w.durationMin} min</span>
                    <span className={styles.cta}>
                      <span>{isLive ? 'Join Live' : w.isFree ? 'Reserve' : 'Unlock'}</span>
                      <ArrowRight size={13} weight="bold" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        <div className={styles.bottomRow}>
          <Link href="/host-webinar" className={styles.hostCta}>
            <Broadcast size={14} weight="fill" aria-hidden="true" />
            <span>Host a webinar</span>
            <ArrowRight size={13} weight="bold" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
