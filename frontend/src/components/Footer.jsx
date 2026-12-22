'use client';

import Link from 'next/link';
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
 */
export default function Footer() {
  const { user } = useAuth();
  const { siteConfig } = useSiteConfig();

  if (!siteConfig) {
    return null;
  }

  const { brandName, footer } = siteConfig;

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
          </div>

          {footer.columns.map((col) => (
            <div key={col.heading}>
              <h4>{col.heading}</h4>
              <ul>
                {col.links
                  .filter((lnk) => {
                    if (lnk.authVisibility === 'auth') return Boolean(user);
                    if (lnk.authVisibility === 'guest') return !user;
                    return true;
                  })
                  .map((lnk) => (
                    <li key={`${col.heading}-${lnk.label}-${lnk.href}`}>
                      <Link href={lnk.href}>{lnk.label}</Link>
                    </li>
                  ))}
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
