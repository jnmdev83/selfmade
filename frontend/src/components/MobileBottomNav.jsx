'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  ChartLineUp,
  GraduationCap,
  House,
  UserCircle,
  UsersThree,
} from '@phosphor-icons/react';
import { useAuth } from '../lib/auth-context';
import { useSiteConfig } from '../lib/site-config-context';
import styles from './MobileBottomNav.module.css';

const ICON_MAP = {
  home: House,
  courses: BookOpen,
  practice: ChartLineUp,
  mentors: UsersThree,
  learning: GraduationCap,
  login: UserCircle,
};

/**
 * Mobile bottom tab bar strictly hydrated from CMS `site:global` (no hardcoded fallbacks).
 */
export default function MobileBottomNav() {
  const pathname = usePathname() || '/';
  const { user } = useAuth();
  const { siteConfig } = useSiteConfig();

  if (!siteConfig?.mobileNav?.tabs?.length) {
    return null;
  }

  const tabs = siteConfig.mobileNav.tabs.filter((t) => {
    if (t.authMode === 'auth-slot') return Boolean(user);
    if (t.authMode === 'guest-slot') return !user;
    return true;
  });

  const isActive = (tab) => {
    if (tab.exact) return pathname === '/';
    if (tab.href === '/my-learning' && pathname.startsWith('/learn/')) return true;
    return pathname === tab.href || pathname.startsWith(`${tab.href}/`);
  };

  return (
    <nav className={styles.nav} aria-label={siteConfig.mobileNav.ariaLabel}>
      <div className={styles.inner}>
        {tabs.map((tab) => {
          const Icon = ICON_MAP[tab.iconKey] || House;
          const active = isActive(tab);
          return (
            <Link
              key={`${tab.href}-${tab.label}`}
              href={tab.href}
              className={`${styles.item} ${active ? styles.itemActive : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              <span className={styles.iconWrap} aria-hidden="true">
                <Icon size={19} weight={active ? 'fill' : 'regular'} />
              </span>
              <span className={styles.label}>{tab.label}</span>
              {active && <span className={styles.dot} aria-hidden="true" />}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
