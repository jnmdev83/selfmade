'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import * as Checkbox from '@radix-ui/react-checkbox';
import { Bell, Check } from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { ListRowsSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache } from '../../lib/api-client';
import ui from '../../styles/ui.module.css';

const CMS_WEB_URL = (
  process.env.NEXT_PUBLIC_CMS_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'https://selfmade-cms.vercel.app'
    : 'http://localhost:3001')
).replace(/\/+$/, '');

function resolveNotificationLink(rawPath) {
  if (!rawPath) return null;
  if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
    return { href: rawPath, external: true };
  }
  if (rawPath.startsWith('/educator/courses/')) {
    const courseId = rawPath.slice('/educator/courses/'.length);
    return { href: `${CMS_WEB_URL}/courses/${courseId}`, external: true };
  }
  if (rawPath.startsWith('/courses/')) {
    return { href: `${CMS_WEB_URL}${rawPath}`, external: true };
  }
  return { href: rawPath, external: false };
}

const PREF_ITEMS = [
  { key: 'inAppEnabled', label: 'In-app study desk inbox notifications' },
  { key: 'emailEnrolment', label: 'Email confirmations for enrolments & certificates' },
  { key: 'emailLiveClasses', label: 'Email reminders for scheduled Google Meet / Zoom classes' },
  { key: 'emailGrading', label: 'Email alerts when educator rubric feedback is published' },
  { key: 'emailDeadlines', label: 'Email assignment deadline reminders' },
  { key: 'emailPayments', label: 'Email payment & refund receipts' },
];

/**
 * Student & Educator Notification Inbox + Channel Preferences (/notifications).
 */
export default function NotificationsPage() {
  const { user, loading } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [prefs, setPrefs] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const notifPg = usePagination(notifications, { initialPageSize: 8 });

  const loadAll = useCallback(async () => {
    const cachedN = peekApiCache('/notifications');
    const cachedP = peekApiCache('/notifications/preferences');
    if (cachedN && cachedP) {
      setNotifications(cachedN.notifications || []);
      setUnreadCount(cachedN.unreadCount || 0);
      setPrefs(cachedP.preferences || null);
      setFetching(false);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const [nRes, pRes] = await Promise.all([
        apiRequest('/notifications'),
        apiRequest('/notifications/preferences'),
      ]);
      setNotifications(nRes.notifications || []);
      setUnreadCount(nRes.unreadCount || 0);
      setPrefs(pRes.preferences || null);
    } catch (err) {
      if (!cachedN) setErrorMsg(err.message || 'Could not load notifications.');
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadAll();
    } else if (!loading) {
      setFetching(false);
    }
  }, [user, loading, loadAll]);

  async function markOneRead(id) {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
      await loadAll();
    } catch {
      // ignore
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/notifications/read-all', { method: 'POST' });
      await loadAll();
    } catch {
      // ignore
    }
  }

  async function savePreferences(nextPrefs) {
    setSavingPrefs(true);
    setNotice('');
    try {
      const payload = {};
      for (const item of PREF_ITEMS) {
        payload[item.key] = Boolean(nextPrefs[item.key]);
      }
      const res = await apiRequest('/notifications/preferences', {
        method: 'PUT',
        body: payload,
      });
      setPrefs(res.preferences);
      setNotice('Notification preferences updated.');
    } catch (err) {
      setErrorMsg(err.message || 'Could not save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  }

  return (
    <>
      <TopBar />
      <main id="main-content" className={ui.wideShell}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px', flexWrap: 'wrap', marginBottom: '20px' }}>
          <div>
            <h1 style={{ fontSize: '2rem', marginBottom: '4px' }}>Notifications</h1>
            <p className={ui.muted} style={{ marginBottom: 0 }}>
              Updates on live classes, educator grading feedback, payments, and certificates.
            </p>
          </div>
          {unreadCount > 0 && (
            <button type="button" onClick={markAllRead} className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
              Mark all read ({unreadCount})
            </button>
          )}
        </div>

        {loading || fetching ? (
          <ListRowsSkeleton count={5} />
        ) : !user ? (
          <div className={ui.cardBox}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '8px' }}>Sign in required</h2>
            <p className={ui.muted}>Sign in to view your notification inbox and alert settings.</p>
            <Link href="/login" className={`${ui.btn} ${ui.btnPrimary}`}>
              Sign in
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {errorMsg && (
              <div className={ui.errorBox} role="alert">
                {errorMsg}
              </div>
            )}
            {notice && (
              <div className={ui.noticeBox} role="status">
                {notice}
              </div>
            )}

            <section className={ui.cardBox}>
              <h2 style={{ fontSize: '1.2rem', marginBottom: '14px' }}>Recent alerts</h2>
              {notifications.length === 0 ? (
                <p className={ui.muted} style={{ marginBottom: 0 }}>
                  No notifications yet. Live class reminders, assignment feedback, and receipts will
                  appear here.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {notifPg.pageItems.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        border: '1px solid var(--color-outline-variant)',
                        borderLeft: n.readAt ? '3px solid var(--color-outline-variant)' : '4px solid var(--color-primary)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '12px 14px',
                        backgroundColor: n.readAt ? 'var(--color-surface)' : 'var(--color-surface-low)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '12px',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Bell size={15} color="var(--color-primary)" aria-hidden="true" />
                          <strong>{n.title}</strong>
                          {!n.readAt && (
                            <span className={`${ui.badge} ${ui.badgeBestseller}`}>New</span>
                          )}
                        </div>
                        <p className={ui.muted} style={{ margin: '4px 0', fontSize: '0.88rem' }}>
                          {n.body}
                        </p>
                        <span className={ui.muted} style={{ fontSize: '0.76rem' }}>
                          {new Date(n.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        {(() => {
                          const target = resolveNotificationLink(n.linkPath);
                          if (!target) return null;
                          return target.external ? (
                            <a
                              href={target.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                            >
                              Open in Studio
                            </a>
                          ) : (
                            <Link href={target.href} className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
                              Open
                            </Link>
                          );
                        })()}
                        {!n.readAt && (
                          <button
                            type="button"
                            onClick={() => markOneRead(n.id)}
                            className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <Pagination
                page={notifPg.page}
                totalPages={notifPg.totalPages}
                totalItems={notifPg.totalItems}
                pageSize={notifPg.pageSize}
                pageSizeOptions={[8, 16, 30]}
                onPageChange={notifPg.setPage}
                onPageSizeChange={notifPg.setPageSize}
                itemLabel="notifications"
                idPrefix="notifications-pg"
                standalone
              />
            </section>

            {prefs && (
              <section className={ui.cardBox}>
                <h2 style={{ fontSize: '1.2rem', marginBottom: '12px' }}>Alert preferences</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {PREF_ITEMS.map((item) => (
                    <label
                      key={item.key}
                      style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.92rem' }}
                    >
                      <Checkbox.Root
                        checked={Boolean(prefs[item.key])}
                        disabled={savingPrefs}
                        onCheckedChange={(checked) => {
                          const updated = { ...prefs, [item.key]: Boolean(checked) };
                          setPrefs(updated);
                          savePreferences(updated);
                        }}
                        style={{
                          width: '20px',
                          height: '20px',
                          border: '1px solid var(--color-outline)',
                          borderRadius: '4px',
                          backgroundColor: prefs[item.key] ? 'var(--color-primary)' : '#fff',
                          color: '#fff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Checkbox.Indicator>
                          <Check size={14} weight="bold" />
                        </Checkbox.Indicator>
                      </Checkbox.Root>
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
