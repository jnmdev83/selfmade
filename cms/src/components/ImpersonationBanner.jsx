'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, CaretDown, ShieldCheck } from '@phosphor-icons/react';
import { useAuth } from '../lib/auth-context';
import { apiRequest } from '../lib/api-client';
import styles from './ImpersonationBanner.module.css';

/**
 * Sticky wine-burgundy admin impersonation banner matching the Classmitra preview UX.
 * Provides an inline profile switcher dropdown and one-click exit back to Admin.
 */
export default function ImpersonationBanner({ onSwitchProfile, onExit }) {
  const { user, impersonation } = useAuth();
  const [candidates, setCandidates] = useState([]);
  const [busy, setBusy] = useState(false);

  const isActive = Boolean(impersonation?.active && user);

  useEffect(() => {
    if (!isActive) return undefined;
    let mounted = true;
    apiRequest('/admin/impersonate/candidates?limit=60', { fresh: true })
      .then((res) => {
        if (mounted && Array.isArray(res?.users)) {
          setCandidates(res.users);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isActive, user?.id]);

  if (!isActive) return null;

  const targetName = user.profile?.fullName || user.fullName || user.email;
  const targetRoles = (user.roles || []).join(', ');
  const actorId = impersonation.actor?.id;

  async function handleSelectChange(e) {
    const nextId = e.target.value;
    if (!nextId || nextId === user.id) return;
    setBusy(true);
    try {
      if (actorId && nextId === actorId) {
        await onExit?.();
      } else {
        const picked = candidates.find((c) => c.id === nextId) || null;
        await onSwitchProfile?.(nextId, picked);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleExitClick() {
    setBusy(true);
    try {
      await onExit?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className={styles.banner} aria-label="Admin Impersonation Mode Banner">
      <div className={styles.left}>
        <span className={styles.modePill}>
          <ShieldCheck size={13} weight="fill" className={styles.pillIcon} aria-hidden="true" />
          <span>Impersonating</span>
        </span>
        <div className={styles.identity}>
          <span>Viewing as</span>
          <strong className={styles.targetName}>{targetName}</strong>
          <span className={styles.targetMeta}>
            {user.email}
            {targetRoles ? ` · ${targetRoles}` : ''}
          </span>
        </div>
      </div>

      <div className={styles.actions}>
        {candidates.length > 0 && (
          <div className={styles.selectWrap}>
            <select
              aria-label="Switch impersonated profile"
              className={styles.select}
              value={user.id}
              disabled={busy}
              onChange={handleSelectChange}
            >
              {candidates.map((cand) => {
                const labelName = cand.fullName || cand.email;
                const isSelf = actorId && cand.id === actorId;
                const primaryRole = (cand.roles || [])
                  .filter((r) => r !== 'STUDENT' || cand.roles.length === 1)
                  .join('/');
                return (
                  <option key={cand.id} value={cand.id}>
                    {labelName}
                    {isSelf ? ' (You · Admin)' : primaryRole ? ` · ${primaryRole}` : ''}
                  </option>
                );
              })}
            </select>
            <CaretDown size={12} weight="bold" className={styles.selectChevron} aria-hidden="true" />
          </div>
        )}

        <button
          type="button"
          className={styles.exitBtn}
          disabled={busy}
          onClick={handleExitClick}
        >
          <ArrowLeft size={13} weight="bold" aria-hidden="true" />
          <span>{busy ? 'Switching…' : 'Exit to Admin'}</span>
        </button>
      </div>
    </aside>
  );
}
