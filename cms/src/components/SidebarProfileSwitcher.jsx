'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CaretDown,
  CaretUp,
  MagnifyingGlass,
  UserSwitch,
} from '@phosphor-icons/react';
import { useAuth } from '../lib/auth-context';
import { apiRequest } from '../lib/api-client';
import styles from './SidebarProfileSwitcher.module.css';

function getInitials(name, email) {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatRoleLabel(roles = []) {
  const display = roles.filter((r) => r !== 'STUDENT' || roles.length === 1);
  if (display.length === 0) return 'STUDENT';
  return display
    .map((r) => r.replace('QUALITY_MANAGER', 'QUALITY').replace('_', ' '))
    .join(' · ');
}

/**
 * Collapsible bottom-left sidebar section for real ADMIN users to expand
 * and switch directly into any other profile / entity account.
 */
export default function SidebarProfileSwitcher({
  onSwitchProfile,
  onExit,
  defaultExpanded = false,
}) {
  const { user, impersonation, isRealAdmin } = useAuth();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [candidates, setCandidates] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const actorId = impersonation?.actor?.id || user?.id;
  const isImpersonating = Boolean(impersonation?.active);

  useEffect(() => {
    if (!isRealAdmin || !user) return undefined;
    let active = true;
    setLoading(true);
    setErrorMsg('');
    apiRequest('/admin/impersonate/candidates?limit=60', { fresh: true })
      .then((res) => {
        if (active && Array.isArray(res?.users)) {
          setCandidates(res.users);
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err.message || 'Could not load profiles.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isRealAdmin, user?.id, expanded]);

  const otherEntities = useMemo(() => {
    const q = query.trim().toLowerCase();
    return candidates
      .filter((cand) => cand.id !== actorId)
      .filter((cand) => {
        if (!q) return true;
        return (
          (cand.fullName || '').toLowerCase().includes(q) ||
          (cand.email || '').toLowerCase().includes(q) ||
          (cand.roles || []).some((r) => r.toLowerCase().includes(q))
        );
      });
  }, [candidates, actorId, query]);

  const totalOtherCount = useMemo(
    () => candidates.filter((cand) => cand.id !== actorId).length,
    [candidates, actorId]
  );

  if (!isRealAdmin || !user) return null;

  const activeName = user.profile?.fullName || user.fullName || user.email;

  async function handleSelect(cand) {
    if (cand.id === user.id || busyId) return;
    setBusyId(cand.id);
    setErrorMsg('');
    try {
      await onSwitchProfile?.(cand.id, cand);
    } catch (err) {
      setErrorMsg(err.message || 'Could not switch profile.');
    } finally {
      setBusyId('');
    }
  }

  async function handleExit() {
    if (busyId) return;
    setBusyId('exit');
    setErrorMsg('');
    try {
      await onExit?.();
    } catch (err) {
      setErrorMsg(err.message || 'Could not return to Admin.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <section className={styles.root} aria-label="Other profiles switcher">
      {expanded && (
        <div className={styles.panel}>
          {candidates.length > 5 && (
            <div className={styles.searchWrap}>
              <MagnifyingGlass size={13} className={styles.searchIcon} aria-hidden="true" />
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Filter profiles…"
                aria-label="Filter profiles"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          )}

          {errorMsg && (
            <div className={styles.errorMsg} role="alert">
              {errorMsg}
            </div>
          )}

          <div className={styles.list}>
            {loading && candidates.length === 0 ? (
              <div className={styles.statusMsg}>Loading profiles…</div>
            ) : otherEntities.length === 0 ? (
              <div className={styles.statusMsg}>
                {query.trim() ? 'No matching profiles.' : 'No other profiles found.'}
              </div>
            ) : (
              otherEntities.map((cand) => {
                const isCurrent = cand.id === user.id;
                const displayName = cand.fullName || cand.email;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    disabled={Boolean(busyId)}
                    onClick={() => handleSelect(cand)}
                    className={`${styles.entityBtn} ${isCurrent ? styles.entityActive : ''}`}
                    title={`${displayName} (${cand.email})`}
                    aria-current={isCurrent ? 'true' : undefined}
                  >
                    <span className={styles.avatar} aria-hidden="true">
                      {getInitials(cand.fullName, cand.email)}
                    </span>
                    <span className={styles.entityInfo}>
                      <span className={styles.entityName}>{displayName}</span>
                      <span className={styles.entityMeta}>
                        {busyId === cand.id ? 'Switching…' : formatRoleLabel(cand.roles)}
                      </span>
                    </span>
                    {isCurrent && <span className={styles.activeDot} aria-label="Active profile" />}
                  </button>
                );
              })
            )}
          </div>

          {isImpersonating && (
            <button
              type="button"
              disabled={Boolean(busyId)}
              onClick={handleExit}
              className={styles.exitRowBtn}
            >
              <ArrowLeft size={12} weight="bold" aria-hidden="true" />
              <span>{busyId === 'exit' ? 'Returning…' : 'Exit to Admin'}</span>
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        className={`${styles.toggleBtn} ${expanded || isImpersonating ? styles.toggleBtnActive : ''}`}
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span className={styles.toggleLeft}>
          <span className={styles.toggleIcon} aria-hidden="true">
            <UserSwitch size={16} weight={isImpersonating ? 'fill' : 'regular'} />
          </span>
          <span className={styles.toggleText}>
            <span className={styles.toggleTitle}>
              {isImpersonating ? activeName : 'Other Profiles'}
            </span>
            <span className={styles.toggleSub}>
              {isImpersonating
                ? 'Impersonating'
                : expanded
                  ? 'Click to switch'
                  : 'Expand to switch'}
            </span>
          </span>
        </span>
        <span className={styles.toggleRight}>
          {totalOtherCount > 0 && <span className={styles.countPill}>{totalOtherCount}</span>}
          {expanded ? (
            <CaretDown size={14} weight="bold" className={styles.chevron} aria-hidden="true" />
          ) : (
            <CaretUp size={14} weight="bold" className={styles.chevron} aria-hidden="true" />
          )}
        </span>
      </button>
    </section>
  );
}
