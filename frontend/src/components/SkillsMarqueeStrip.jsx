'use client';

import Link from 'next/link';
import {
  BookOpen,
  ChartLineUp,
  CheckCircle,
  ClockCountdown,
  Notebook,
  ShieldCheck,
  Sparkle,
  Stack,
  Target,
  UsersThree,
} from '@phosphor-icons/react';
import styles from './SkillsMarqueeStrip.module.css';

const ICON_MAP = {
  shield: ShieldCheck,
  chart: ChartLineUp,
  journal: Notebook,
  check: CheckCircle,
  clock: ClockCountdown,
  users: UsersThree,
  target: Target,
  book: BookOpen,
  sparkles: Sparkle,
  layers: Stack,
};

function HighlightChip({ item }) {
  const Icon = ICON_MAP[item.iconKey] || CheckCircle;
  return (
    <span className={styles.highlightChip}>
      <span className={styles.chipIconWrap} aria-hidden="true">
        <Icon size={15} weight="duotone" />
      </span>
      <span className={styles.chipLabel}>{item.label}</span>
    </span>
  );
}

function TopicChip({ item }) {
  if (item.href) {
    return (
      <Link href={item.href} className={styles.topicChip}>
        <span className={styles.topicDot} aria-hidden="true" />
        <span>{item.label}</span>
      </Link>
    );
  }
  return (
    <span className={styles.topicChip}>
      <span className={styles.topicDot} aria-hidden="true" />
      <span>{item.label}</span>
    </span>
  );
}

/**
 * Original LearnNEarn dual-track flowing ribbon (opposite horizontal drift,
 * pauses on hover, clickable topic chips) hydrated strictly from CMS `page:home`.
 */
export default function SkillsMarqueeStrip({ section }) {
  const highlights = Array.isArray(section?.highlights) ? section.highlights : [];
  const topics = Array.isArray(section?.topics) ? section.topics : [];

  if (!section || (highlights.length === 0 && topics.length === 0)) {
    return null;
  }

  return (
    <section
      className={styles.band}
      aria-label={section.eyebrow || 'Standards and topics'}
    >
      <div className={styles.glow} aria-hidden="true" />

      {section.eyebrow && (
        <div className={styles.eyebrowWrap}>
          <span className={styles.eyebrow}>{section.eyebrow}</span>
        </div>
      )}

      {highlights.length > 0 && (
        <div className={styles.rowViewport}>
          <div className={`${styles.track} ${styles.trackLeft}`}>
            {[0, 1].map((dup) => (
              <div
                key={`hl-${dup}`}
                className={styles.group}
                aria-hidden={dup === 1 ? 'true' : undefined}
              >
                {highlights.map((item, idx) => (
                  <HighlightChip key={`hl-${dup}-${idx}`} item={item} />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {topics.length > 0 && (
        <div className={styles.rowViewport}>
          <div className={`${styles.track} ${styles.trackRight}`}>
            {[0, 1].map((dup) => (
              <div
                key={`tp-${dup}`}
                className={styles.group}
                aria-hidden={dup === 1 ? 'true' : undefined}
              >
                {topics.map((item, idx) => (
                  <TopicChip
                    key={`tp-${dup}-${idx}`}
                    item={dup === 1 ? { label: item.label } : item}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
