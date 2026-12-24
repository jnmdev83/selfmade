'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowRight, Broadcast } from '@phosphor-icons/react';
import { useAuth } from '../lib/auth-context';
import { useSiteConfig } from '../lib/site-config-context';
import styles from './Footer.module.css';

function BrandMark() {
  return (
    <span className={styles.mark} aria-hidden="true">
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 17l5-6 4 4 8-9" />
        <path d="M15 6h6v6" />
      </svg>
    </span>
  );
}

/**
 * Shared dark footer strictly driven by CMS `site:global` (no hardcoded fallbacks).
 * Handles `/#section` links as buttons so homepage URLs stay clean without `#` hashes.
 */
export default function Footer() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { siteConfig } = useSiteConfig();

  if (!siteConfig) {
    return null;
  }

  const { brandName, footer } = siteConfig;
  const isHome = pathname === '/';

  function handleSectionClick(sectionId) {
    if (!sectionId) return;
    if (!isHome) {
      try {
        window.sessionStorage.setItem('pd_pending_section', sectionId);
      } catch {
        // Ignore storage restrictions cleanly.
      }
      router.push('/');
      return;
    }
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  return (
    <footer className={styles.footer}>
      <div className={styles.wrap}>
        <div className={styles.fgrid}>
          <div>
            <Link href="/" className={styles.brand}>
              <BrandMark />
              {brandName}
            </Link>
            <p className={styles.desc}>{footer.description}</p>
            <Link href="/host-webinar" className={styles.hostBtn}>
              <Broadcast size={14} weight="fill" aria-hidden="true" />
              <span>Host a webinar</span>
              <ArrowRight size={13} weight="bold" aria-hidden="true" />
            </Link>
          </div>

          {footer.columns.map((col) => (
            <div key={col.heading}>
              <h4 className={styles.colHeading}>{col.heading}</h4>
              <ul>
                {col.links
                  .filter((lnk) => {
                    if (lnk.authVisibility === 'auth') return Boolean(user);
                    if (lnk.authVisibility === 'guest') return !user;
                    return true;
                  })
                  .map((lnk) => {
                    const isHashLink =
                      typeof lnk.href === 'string' &&
                      (lnk.href.startsWith('#') || lnk.href.startsWith('/#'));
                    return (
                      <li key={`${col.heading}-${lnk.label}-${lnk.href}`}>
                        {isHashLink ? (
                          <button
                            type="button"
                            className={styles.footerLinkBtn}
                            onClick={() =>
                              handleSectionClick(lnk.href.replace(/^\/?#/, ''))
                            }
                          >
                            {lnk.label}
                          </button>
                        ) : (
                          <Link href={lnk.href}>{lnk.label}</Link>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </div>

        <div className={styles.legal}>
          <span>{footer.legalText}</span>
          <span>{footer.copyrightText}</span>
        </div>
      </div>
    </footer>
  );
}
