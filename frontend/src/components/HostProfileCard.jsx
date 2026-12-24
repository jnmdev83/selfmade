'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowSquareOut,
  CaretRight,
  CheckCircle,
  Globe,
  MapPin,
  SealCheck,
  Star,
  X,
} from '@phosphor-icons/react';
import styles from './HostProfileCard.module.css';

function MentorCardContent({ host, name, initial, hasPhoto, expYears, ratingAvg, ratingCount, specs, langs, profileHref, onClose, isSheet = false }) {
  return (
    <div className={`${styles.card} ${isSheet ? styles.cardSheet : ''}`}>
      {isSheet && (
        <div className={styles.sheetTopBar}>
          <span className={styles.sheetHandle} aria-hidden="true" />
          <button
            type="button"
            className={styles.sheetCloseBtn}
            onClick={onClose}
            aria-label="Close mentor details"
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>
      )}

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
              <MapPin size={12} weight="fill" color="#f0c4ce" aria-hidden="true" />
              {host.city}
            </span>
          )}
        </div>

        <div className={styles.nameRow}>
          <h4 className={styles.name}>{name}</h4>
          {host?.verified && (
            <CheckCircle
              size={17}
              weight="fill"
              color="#e8a8b7"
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
            <Link href={profileHref} className={styles.profileBtn} onClick={onClose}>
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
  );
}

/**
 * Interactive mentor profile card anchored to a host pill:
 * - Desktop (`> 720px` with hover): smooth hover popover with hover-bridge
 * - Mobile / touch (`<= 720px`): full-width frosted bottom sheet via Portal (above BottomNav)
 * Avoids the mobile mouseenter+focus+click double-toggle race bug.
 */
export default function HostProfileCard({ host }) {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mounted, setMounted] = useState(false);
  const closeTimerRef = useRef(null);
  const lastHoverOpenRef = useRef(0);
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

  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia('(max-width: 720px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  function canHover() {
    if (typeof window === 'undefined') return false;
    return (
      window.innerWidth > 720 &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches
    );
  }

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

  // Lock body scroll while mobile bottom sheet is open
  useEffect(() => {
    if (!open || !isMobile) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, isMobile]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    function onClickOutside(e) {
      if (!isMobile && anchorRef.current && !anchorRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [open, isMobile]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const sharedProps = {
    host,
    name,
    initial,
    hasPhoto,
    expYears,
    ratingAvg,
    ratingCount,
    specs,
    langs,
    profileHref,
    onClose: () => setOpen(false),
  };

  return (
    <div
      ref={anchorRef}
      className={styles.anchor}
      onMouseEnter={() => {
        if (!canHover()) return;
        cancelClose();
        if (!open) {
          lastHoverOpenRef.current = Date.now();
          setOpen(true);
        }
      }}
      onMouseLeave={() => {
        if (!canHover()) return;
        scheduleClose();
      }}
      onFocus={() => {
        if (!canHover()) return;
        cancelClose();
        if (!open) {
          lastHoverOpenRef.current = Date.now();
          setOpen(true);
        }
      }}
      onBlur={(e) => {
        if (!canHover()) return;
        if (!anchorRef.current?.contains(e.relatedTarget)) {
          scheduleClose();
        }
      }}
    >
      <button
        type="button"
        className={`${styles.trigger} ${open ? styles.triggerOpen : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-describedby={open && !isMobile ? cardId : undefined}
        onClick={() => {
          cancelClose();
          // Guard against mouseenter/focus opening the card on the very same click/tap.
          if (open && Date.now() - lastHoverOpenRef.current < 400) {
            return;
          }
          setOpen((prev) => !prev);
        }}
      >
        <span className={styles.chipAvatar} aria-hidden="true">
          {hasPhoto ? (
            <img src={host.photoUrl} alt="" className={styles.chipAvatarImg} />
          ) : (
            initial
          )}
        </span>
        <span className={styles.chipTextWrap}>
          <span className={styles.chipNameRow}>
            <span className={styles.chipName}>{name}</span>
            {host?.verified && (
              <CheckCircle
                size={15}
                weight="fill"
                color="var(--color-primary)"
                aria-label="Verified mentor"
              />
            )}
          </span>
          <span className={styles.chipHint}>
            {host?.headline || 'Tap to view mentor details'}
          </span>
        </span>
        <span className={styles.chipActionPill} aria-hidden="true">
          <span>View</span>
          <CaretRight size={13} weight="bold" />
        </span>
      </button>

      {!isMobile && (
        <div
          id={cardId}
          role="region"
          aria-label={`${name} profile card`}
          className={`${styles.popoverWrap} ${open ? styles.popoverOpen : ''}`}
        >
          <MentorCardContent {...sharedProps} />
        </div>
      )}

      {mounted &&
        isMobile &&
        open &&
        createPortal(
          <div className={styles.sheetPortal} role="dialog" aria-modal="true" aria-label={`${name} profile`}>
            <button
              type="button"
              className={styles.sheetBackdrop}
              aria-label="Close mentor details"
              onClick={() => setOpen(false)}
            />
            <div className={styles.sheetContainer}>
              <MentorCardContent {...sharedProps} isSheet />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
