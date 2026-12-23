'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowSquareOut,
  CheckCircle,
  Globe,
  MapPin,
  SealCheck,
  Star,
} from '@phosphor-icons/react';
import styles from './HostProfileCard.module.css';

/**
 * Premium interactive mentor profile hover card anchored to a host pill.
 * Supports smooth desktop hover with hover-bridge, keyboard focus, Escape close,
 * and tap-to-toggle on mobile screens.
 */
export default function HostProfileCard({ host }) {
  const [open, setOpen] = useState(false);
  const closeTimerRef = useRef(null);
  const anchorRef = useRef(null);
  const cardId = useId();

  const name = host?.name || 'Practice Desk Mentor';
  const initial = String(name).trim().charAt(0).toUpperCase() || 'M';
  const hasPhoto = Boolean(host?.photoUrl);
  const ratingAvg = Number(host?.ratingAvg || 0);
  const ratingCount = Number(host?.ratingCount || 0);
  const expYears = host?.tradingExperienceYears;
  const specs = Array.isArray(host?.specialisations) ? host.specialisations.slice(0, 4) : [];
  const langs = Array.isArray(host?.languages) ? host.languages : [];
  const profileHref =
    host?.verified && host?.educatorProfileId ? `/educators/${host.educatorProfileId}` : null;

  function scheduleClose() {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setOpen(false), 140);
  }

  function cancelClose() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    function onClickOutside(e) {
      if (anchorRef.current && !anchorRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  return (
    <div
      ref={anchorRef}
      className={styles.anchor}
      onMouseEnter={() => {
        cancelClose();
        setOpen(true);
      }}
      onMouseLeave={scheduleClose}
      onFocus={() => {
        cancelClose();
        setOpen(true);
      }}
      onBlur={(e) => {
        if (!anchorRef.current?.contains(e.relatedTarget)) {
          scheduleClose();
        }
      }}
    >
      <button
        type="button"
        className={`${styles.trigger} ${open ? styles.triggerOpen : ''}`}
        aria-expanded={open}
        aria-describedby={open ? cardId : undefined}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={styles.chipAvatar} aria-hidden="true">
          {hasPhoto ? (
            <img src={host.photoUrl} alt="" className={styles.chipAvatarImg} />
          ) : (
            initial
          )}
        </span>
        <span className={styles.chipName}>{name}</span>
        {host?.verified && (
          <CheckCircle
            size={15}
            weight="fill"
            color="var(--color-primary)"
            aria-label="Verified mentor"
          />
        )}
      </button>

      <div
        id={cardId}
        role="region"
        aria-label={`${name} profile card`}
        className={`${styles.popoverWrap} ${open ? styles.popoverOpen : ''}`}
      >
        <div className={styles.card}>
          <div className={styles.banner}>
            {host?.verified && (
              <span className={styles.bannerBadge}>
                <SealCheck size={12} weight="fill" aria-hidden="true" />
                Verified Mentor
              </span>
            )}
            {host?.sebiRegistered && (
              <span className={`${styles.bannerBadge} ${styles.bannerBadgeSebi}`}>
                SEBI Reg.
              </span>
            )}
          </div>

          <div className={styles.body}>
            <div className={styles.avatarRow}>
              <div className={styles.avatarLg} aria-hidden="true">
                {hasPhoto ? (
                  <img src={host.photoUrl} alt={name} className={styles.avatarLgImg} />
                ) : (
                  initial
                )}
              </div>
              {host?.city && (
                <span className={styles.locationPill}>
                  <MapPin size={12} weight="fill" color="#c4b5fd" aria-hidden="true" />
                  {host.city}
                </span>
              )}
            </div>

            <div className={styles.nameRow}>
              <h4 className={styles.name}>{name}</h4>
              {host?.verified && (
                <CheckCircle
                  size={16}
                  weight="fill"
                  color="#a78bfa"
                  aria-hidden="true"
                />
              )}
            </div>

            {host?.headline && <p className={styles.headline}>{host.headline}</p>}

            <div className={styles.statsGrid}>
              <div className={styles.statTile}>
                <span className={styles.statVal}>
                  {expYears ? `${expYears}+ yrs` : '—'}
                </span>
                <span className={styles.statLabel}>Experience</span>
              </div>
              <div className={styles.statTile}>
                <span className={styles.statVal}>
                  {ratingCount > 0 ? (
                    <>
                      <Star size={12} weight="fill" color="#f59e0b" aria-hidden="true" />
                      {ratingAvg.toFixed(1)}
                    </>
                  ) : (
                    'New'
                  )}
                </span>
                <span className={styles.statLabel}>
                  {ratingCount > 0 ? `${ratingCount} reviews` : 'Mentor'}
                </span>
              </div>
              <div className={styles.statTile}>
                <span className={styles.statVal}>
                  {host?.coursesCount > 0
                    ? host.coursesCount
                    : host?.webinarsCount || 1}
                </span>
                <span className={styles.statLabel}>
                  {host?.coursesCount > 0 ? 'Courses' : 'Webinars'}
                </span>
              </div>
            </div>

            {host?.biography && <p className={styles.bio}>{host.biography}</p>}

            {specs.length > 0 && (
              <div className={styles.tags}>
                {specs.map((sp) => (
                  <span key={sp} className={styles.specTag}>
                    {sp}
                  </span>
                ))}
              </div>
            )}

            {langs.length > 0 && (
              <div className={styles.langRow}>
                <Globe size={14} aria-hidden="true" />
                <span>{langs.join(' · ')}</span>
              </div>
            )}

            <div className={styles.footer}>
              {profileHref ? (
                <Link href={profileHref} className={styles.profileBtn}>
                  <span>View full profile</span>
                  <ArrowRight size={14} weight="bold" aria-hidden="true" />
                </Link>
              ) : (
                <span className={styles.pendingNote}>Live Session Host</span>
              )}

              {host?.websiteUrl && (
                <a
                  href={host.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.webBtn}
                  aria-label={`Visit ${name}'s website`}
                  title="Website"
                >
                  <ArrowSquareOut size={16} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
