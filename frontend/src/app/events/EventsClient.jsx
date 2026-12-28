'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Broadcast,
  CalendarBlank,
  CheckCircle,
  Clock,
  ShieldCheck,
  Users,
} from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { apiRequest } from '../../lib/api-client';
import styles from './page.module.css';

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

function formatDateTimeIst(iso) {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatTopicLabel(tag) {
  const clean = String(tag || '').trim();
  if (!clean) return '';
  if (clean.length <= 3) return clean.toUpperCase();
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

function isLiveNow(webinar) {
  if (!webinar) return false;
  if (webinar.liveState === 'LIVE' || webinar.status === 'LIVE') return true;
  return new Date(webinar.startsAt).getTime() <= Date.now() && new Date(webinar.endsAt).getTime() > Date.now();
}

export default function EventsClient({ initialWebinars = [], initialError = '' }) {
  const [webinars, setWebinars] = useState(initialWebinars);
  const [error, setError] = useState(initialError);
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [priceFilter, setPriceFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (initialWebinars.length > 0 && !initialError) return undefined;
    let active = true;
    apiRequest('/webinars/upcoming?limit=20', { fresh: true, skipAuthRefresh: true })
      .then((res) => {
        if (!active) return;
        setWebinars(Array.isArray(res?.webinars) ? res.webinars : []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Could not load upcoming events.');
      });
    return () => {
      active = false;
    };
  }, [initialWebinars.length, initialError]);

  const topics = useMemo(() => {
    const set = new Set();
    webinars.forEach((w) => {
      if (w.topicTag) set.add(String(w.topicTag).toUpperCase());
    });
    return ['ALL', ...Array.from(set)];
  }, [webinars]);

  const liveCount = useMemo(() => webinars.filter((w) => isLiveNow(w)).length, [webinars]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return webinars.filter((w) => {
      if (topicFilter !== 'ALL' && String(w.topicTag || '').toUpperCase() !== topicFilter) {
        return false;
      }
      if (priceFilter === 'FREE' && !w.isFree) return false;
      if (priceFilter === 'PAID' && w.isFree) return false;
      if (q) {
        const hay = `${w.title || ''} ${w.description || ''} ${w.topicTag || ''} ${w.host?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [webinars, topicFilter, priceFilter, query]);

  return (
    <div className={styles.page}>
      <TopBar searchValue={query} onSearchChange={setQuery} />

      <section className={styles.hero}>
        <div className={styles.heroGridBg} aria-hidden="true" />
        <div className={styles.wrap}>
          <div className={styles.heroInner}>
            <div className={styles.heroBadgeRow}>
              <span className={styles.heroBadge}>
                <Broadcast size={14} weight="fill" aria-hidden="true" />
                Live Events &amp; Webinars
              </span>
              {liveCount > 0 && (
                <span className={styles.liveCountBadge}>
                  <span className={styles.liveDot} aria-hidden="true" />
                  {liveCount} Live Now
                </span>
              )}
            </div>
            <h1 className={styles.heroTitle}>Learn live with verified mentors.</h1>
            <p className={styles.heroSub}>
              Interactive chart walkthroughs, risk reviews, and two-way Q&amp;A sessions right in your
              browser — strictly focused on 30-day+ historical market education.
            </p>
            <div className={styles.heroMetaRow}>
              <span className={styles.heroMetaPill}>
                <CalendarBlank size={15} aria-hidden="true" />
                {webinars.length} {webinars.length === 1 ? 'upcoming session' : 'upcoming sessions'}
              </span>
              <span className={styles.heroMetaPill}>
                <ShieldCheck size={15} aria-hidden="true" />
                Zero live tips · Educational only
              </span>
            </div>
          </div>
        </div>
      </section>

      <main id="main-content" className={styles.main}>
        <div className={styles.wrap}>
          {error && (
            <div role="alert" className={styles.errorBox}>
              {error}
            </div>
          )}

          {webinars.length > 0 && (
            <div className={styles.toolbar}>
              <div className={styles.chipGroup} role="group" aria-label="Filter events by topic">
                {topics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    className={`${styles.filterChip} ${topicFilter === topic ? styles.filterChipActive : ''}`}
                    onClick={() => setTopicFilter(topic)}
                    aria-pressed={topicFilter === topic}
                  >
                    {topic === 'ALL' ? 'All topics' : formatTopicLabel(topic)}
                  </button>
                ))}
              </div>

              <div className={styles.priceToggle} role="group" aria-label="Filter events by price">
                {[
                  { key: 'ALL', label: 'All' },
                  { key: 'FREE', label: 'Free' },
                  { key: 'PAID', label: 'Paid' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`${styles.priceBtn} ${priceFilter === opt.key ? styles.priceBtnActive : ''}`}
                    onClick={() => setPriceFilter(opt.key)}
                    aria-pressed={priceFilter === opt.key}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className={styles.emptyBox}>
              <h2>{webinars.length === 0 ? 'No upcoming sessions right now' : 'No matching events found'}</h2>
              <p>
                {webinars.length === 0
                  ? 'New live walkthroughs and Q&A sessions rotate in here automatically as mentors schedule them.'
                  : 'Try clearing a topic or price filter to see all scheduled sessions.'}
              </p>
              <div className={styles.emptyActions}>
                {webinars.length > 0 && (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => {
                      setTopicFilter('ALL');
                      setPriceFilter('ALL');
                      setQuery('');
                    }}
                  >
                    Reset filters
                  </button>
                )}
                <Link href="/programmes" className={styles.primaryBtn}>
                  Explore programmes
                  <ArrowRight size={16} weight="bold" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ) : (
            <div className={styles.grid}>
              {filtered.map((item) => {
                const live = isLiveNow(item);
                const hostName = item.host?.name || 'LearnNEarn Mentor';
                const initials = getInitials(hostName);
                return (
                  <Link
                    key={item.id}
                    href={`/webinars/${encodeURIComponent(item.slug)}`}
                    className={styles.card}
                  >
                    <div className={styles.cardMedia}>
                      {item.coverImageUrl ? (
                        <img src={item.coverImageUrl} alt={item.title} className={styles.cardImg} loading="lazy" />
                      ) : (
                        <div className={styles.cardFallback} aria-hidden="true">
                          <Broadcast size={34} weight="duotone" />
                        </div>
                      )}
                      <div className={styles.mediaBadges}>
                        <span className={styles.topicPill}>{item.topicTag}</span>
                        {live ? (
                          <span className={styles.livePill}>
                            <span className={styles.liveDot} aria-hidden="true" />
                            LIVE NOW
                          </span>
                        ) : (
                          <span className={item.isFree ? styles.freePill : styles.paidPill}>
                            {item.isFree ? 'FREE' : `₹${Number(item.priceInr).toLocaleString('en-IN')}`}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className={styles.cardBody}>
                      <div className={styles.cardMetaRow}>
                        <span className={styles.metaItem} suppressHydrationWarning>
                          <CalendarBlank size={14} aria-hidden="true" />
                          {formatDateTimeIst(item.startsAt)} IST
                        </span>
                        <span className={styles.metaItem}>
                          <Clock size={14} aria-hidden="true" />
                          {item.durationMin}m
                        </span>
                      </div>

                      <h2 className={styles.cardTitle}>{item.title}</h2>
                      <p className={styles.cardDesc}>{item.description}</p>

                      <div className={styles.cardFooter}>
                        <div className={styles.hostRow}>
                          <span className={styles.hostAvatar} aria-hidden="true">
                            {item.host?.photoUrl ? (
                              <img src={item.host.photoUrl} alt="" className={styles.hostAvatarImg} />
                            ) : (
                              initials
                            )}
                          </span>
                          <span className={styles.hostName}>{hostName}</span>
                          {item.host?.verified && (
                            <CheckCircle size={14} weight="fill" color="var(--color-primary)" aria-hidden="true" />
                          )}
                        </div>

                        <span className={styles.cardCta}>
                          {live ? 'Join' : 'View'}
                          <ArrowRight size={14} weight="bold" aria-hidden="true" />
                        </span>
                      </div>

                      {item.capacity ? (
                        <div className={styles.seatNote}>
                          <Users size={13} aria-hidden="true" />
                          {item.attendeeCount || 0} / {item.capacity} registered
                        </div>
                      ) : null}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
