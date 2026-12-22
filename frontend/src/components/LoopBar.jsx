'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { prefetchApiGet } from '../lib/api-client';
import { useSiteConfig } from '../lib/site-config-context';
import styles from './LoopBar.module.css';

const API_PATHS_BY_KEY = {
  learn: ['/learning/home'],
  practise: ['/practice/exercises'],
  review: ['/journal?'],
  improve: ['/performance'],
};

/**
 * Practice Desk study loop bar strictly hydrated from CMS `site:global` (`loopBar`).
 * Zero hardcoded step labels or subtitles.
 */
export default function LoopBar({
  activeStep = 'learn',
  statusSummary = {},
  onSelectStep = null,
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { siteConfig } = useSiteConfig();
  const isClassroomMode = typeof onSelectStep === 'function';
  const steps = siteConfig?.loopBar?.steps || [];

  useEffect(() => {
    if (isClassroomMode || steps.length === 0) return undefined;
    const timer = setTimeout(() => {
      steps.forEach((step) => {
        if (step.href !== pathname) {
          router.prefetch(step.href);
        }
      });
    }, 120);
    return () => clearTimeout(timer);
  }, [isClassroomMode, pathname, router, steps]);

  if (steps.length === 0) {
    return null;
  }

  function handleStepIntent(step) {
    if (isClassroomMode) return;
    router.prefetch(step.href);
    (API_PATHS_BY_KEY[step.key] || []).forEach((apiPath) => {
      prefetchApiGet(apiPath);
    });
  }

  return (
    <nav className={styles.bar} aria-label={siteConfig.loopBar.ariaLabel}>
      <div className={styles.inner}>
        {steps.map((step) => {
          const isActive = step.key === activeStep;
          const content = (
            <>
              <span className={styles.stepTitle}>
                {step.num}. {step.label}
              </span>
              <span className={styles.stepMeta}>
                {statusSummary[step.key] || step.meta}
              </span>
            </>
          );

          if (isClassroomMode) {
            return (
              <button
                key={step.key}
                type="button"
                onClick={() => onSelectStep(step.key)}
                className={`${styles.step} ${isActive ? styles.stepActive : ''}`}
                aria-current={isActive ? 'step' : undefined}
              >
                {content}
              </button>
            );
          }

          return (
            <Link
              key={step.key}
              href={step.href}
              prefetch={true}
              onMouseEnter={() => handleStepIntent(step)}
              onFocus={() => handleStepIntent(step)}
              className={`${styles.step} ${isActive ? styles.stepActive : ''}`}
              aria-current={isActive ? 'step' : undefined}
            >
              {content}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
