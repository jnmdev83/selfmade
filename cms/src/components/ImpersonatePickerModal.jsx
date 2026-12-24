'use client';

import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { MagnifyingGlass, UserSwitch, X } from '@phosphor-icons/react';
import { apiRequest } from '../lib/api-client';
import { useAuth } from '../lib/auth-context';
import cms from '../styles/cms.module.css';

/**
 * Searchable modal allowing real ADMIN users to jump into any active account's
 * Studio workspace from anywhere in the CMS.
 */
export default function ImpersonatePickerModal({ open, onOpenChange, onPickUser }) {
  const { user, impersonation } = useAuth();
  const [query, setQuery] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const actorId = impersonation?.actor?.id || user?.id;

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setLoading(true);
    setErrorMsg('');

    const timer = setTimeout(() => {
      const qs = new URLSearchParams({ limit: '50' });
      if (query.trim()) qs.set('q', query.trim());
      apiRequest(`/admin/impersonate/candidates?${qs.toString()}`, { fresh: true })
        .then((res) => {
          if (active) setCandidates(res?.users || []);
        })
        .catch((err) => {
          if (active) setErrorMsg(err.message || 'Could not load accounts.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, query ? 180 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  async function handleSelect(cand) {
    setBusyId(cand.id);
    setErrorMsg('');
    try {
      await onPickUser?.(cand);
      onOpenChange(false);
      setQuery('');
    } catch (err) {
      setErrorMsg(err.message || 'Could not impersonate selected account.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={cms.dialogOverlay} />
        <Dialog.Content className={cms.dialogContent} aria-describedby="imp-dialog-desc">
          <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
            <div>
              <Dialog.Title style={{ margin: 0, fontSize: '1.2rem', fontFamily: 'var(--font-headline)', fontWeight: 800 }}>
                Impersonate Profile
              </Dialog.Title>
              <p id="imp-dialog-desc" className={cms.muted} style={{ margin: '4px 0 0', fontSize: '0.84rem' }}>
                Preview the Studio workspace exactly as another active user sees it. All actions are audit-logged.
              </p>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                aria-label="Close impersonate dialog"
              >
                <X size={16} />
              </button>
            </Dialog.Close>
          </div>

          <div className={cms.field} style={{ position: 'relative', marginBottom: '12px' }}>
            <label htmlFor="imp-search-input">Search by name or email</label>
            <div style={{ position: 'relative' }}>
              <MagnifyingGlass
                size={16}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--color-on-surface-variant)',
                  pointerEvents: 'none',
                }}
              />
              <input
                id="imp-search-input"
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. meera, arjun, rohan@..."
                style={{ paddingLeft: '36px' }}
              />
            </div>
          </div>

          {errorMsg && (
            <div className={cms.errorBox} role="alert" style={{ marginBottom: '12px' }}>
              {errorMsg}
            </div>
          )}

          <div
            style={{
              maxHeight: '360px',
              overflowY: 'auto',
              border: '1px solid var(--color-outline-variant)',
              borderRadius: 'var(--radius-sm)',
            }}
          >
            {loading ? (
              <div className={cms.muted} style={{ padding: '20px', textAlign: 'center', fontSize: '0.88rem' }}>
                Loading accounts…
              </div>
            ) : candidates.length === 0 ? (
              <div className={cms.muted} style={{ padding: '20px', textAlign: 'center', fontSize: '0.88rem' }}>
                No matching active profiles found.
              </div>
            ) : (
              candidates.map((cand) => {
                const isViewing = cand.id === user?.id;
                const isActorSelf = actorId && cand.id === actorId;
                return (
                  <div
                    key={cand.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '11px 14px',
                      borderBottom: '1px solid var(--color-outline-variant)',
                      backgroundColor: isViewing ? 'var(--color-primary-container)' : 'transparent',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '0.9rem' }}>
                          {cand.fullName || 'Unnamed user'}
                        </strong>
                        {isActorSelf && (
                          <span className={`${cms.badge} ${cms.badgeOutline}`}>You</span>
                        )}
                      </div>
                      <div className={cms.muted} style={{ fontSize: '0.78rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {cand.email}
                      </div>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '4px' }}>
                        {(cand.roles || []).map((r) => (
                          <span key={r} className={`${cms.badge} ${cms.badgeOutline}`} style={{ fontSize: '0.66rem', padding: '2px 7px' }}>
                            {r.replace('_', ' ')}
                          </span>
                        ))}
                      </div>
                    </div>

                    {isViewing ? (
                      <span className={`${cms.badge} ${cms.badgeSuccess}`}>Current</span>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={() => handleSelect(cand)}
                        className={`${cms.btn} ${isActorSelf ? cms.btnSecondary : cms.btnPrimary} ${cms.btnSm}`}
                      >
                        <UserSwitch size={14} aria-hidden="true" />
                        <span>
                          {busyId === cand.id
                            ? 'Switching…'
                            : isActorSelf
                              ? 'Back to You'
                              : 'Impersonate'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
