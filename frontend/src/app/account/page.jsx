'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { FormSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, setAccessToken, uploadFileWithPresign } from '../../lib/api-client';
import ui from '../../styles/ui.module.css';

export default function AccountPage() {
  const { user, loading, refreshMe } = useAuth();
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [bio, setBio] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('English');
  const [avatarS3Key, setAvatarS3Key] = useState(null);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [orders, setOrders] = useState([]);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const ordersPg = usePagination(orders, { initialPageSize: 6 });

  useEffect(() => {
    if (user?.profile) {
      setFullName(user.profile.fullName || '');
      setDisplayName(user.profile.displayName || '');
      setPhone(user.profile.phone || '');
      setCity(user.profile.city || '');
      setStateName(user.profile.state || '');
      setBio(user.profile.bio || '');
      setPreferredLanguage(user.profile.preferredLanguage || 'English');
      setAvatarS3Key(user.profile.avatarS3Key || null);
    }
    if (user) {
      apiRequest('/payments/my-orders')
        .then((res) => setOrders(res.orders || []))
        .catch(() => setOrders([]));
    }
  }, [user]);

  async function handleSaveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    setErrorMsg('');

    try {
      await apiRequest('/users/me', {
        method: 'PATCH',
        body: {
          fullName,
          displayName: displayName || null,
          phone: phone || null,
          city: city || null,
          state: stateName || null,
          bio: bio || null,
          preferredLanguage,
          avatarS3Key,
        },
      });
      await refreshMe();
      setNotice('Profile saved.');
    } catch (err) {
      setErrorMsg(err.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg('');
    try {
      const key = await uploadFileWithPresign(file, 'avatars');
      setAvatarS3Key(key);
      setNotice('Photo uploaded. Click Save profile to confirm.');
    } catch (err) {
      setErrorMsg(err.message || 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleExportData() {
    try {
      const snapshot = await apiRequest('/users/me/export');
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `practice-desk-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err.message || 'Could not export personal data.');
    }
  }

  async function handleDeleteAccount() {
    try {
      await apiRequest('/users/me', { method: 'DELETE' });
      setAccessToken(null);
      await refreshMe();
      router.push('/register');
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete account.');
    }
  }

  return (
    <>
      <TopBar />
      <main id="main-content" className={ui.wideShell}>
        <h1 style={{ fontSize: '2.1rem', marginBottom: '6px' }}>Account &amp; DPDP privacy</h1>
        <p className={ui.muted} style={{ marginBottom: '24px' }}>
          Manage your profile, role status, and personal data export or account deletion.
        </p>

        {loading ? (
          <FormSkeleton fields={5} />
        ) : !user ? (
          <section className={ui.cardBox}>
            <h2 style={{ fontSize: '1.35rem', marginBottom: '8px' }}>Log in required</h2>
            <p className={ui.muted}>Log in to view and manage your account profile.</p>
            <Link href="/login" className={`${ui.btn} ${ui.btnPrimary}`}>
              Log in
            </Link>
          </section>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <section className={ui.cardBox}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                <h2 style={{ fontSize: '1.25rem' }}>Roles &amp; identity</h2>
                <span className={ui.muted}>{user.email}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {user.roles.map((role) => (
                  <span key={role} className={`${ui.badge} ${ui.badgeOutline}`}>
                    {role.replace('_', ' ')}
                  </span>
                ))}
              </div>
            </section>

            <section className={ui.cardBox}>
              <h2 style={{ fontSize: '1.25rem', marginBottom: '14px' }}>Profile details</h2>

              {notice && (
                <div role="status" className={ui.noticeBox}>
                  {notice}
                </div>
              )}
              {errorMsg && (
                <div role="alert" className={ui.errorBox}>
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSaveProfile}>
                <div className={ui.twoCol}>
                  <div className={ui.field}>
                    <label htmlFor="acc-fullName">Full name</label>
                    <input
                      id="acc-fullName"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>

                  <div className={ui.field}>
                    <label htmlFor="acc-displayName">Display name (optional)</label>
                    <input
                      id="acc-displayName"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                    />
                  </div>

                  <div className={ui.field}>
                    <label htmlFor="acc-phone">Phone (optional)</label>
                    <input
                      id="acc-phone"
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>

                  <div className={ui.field}>
                    <label htmlFor="acc-lang">Preferred language</label>
                    <input
                      id="acc-lang"
                      type="text"
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value)}
                    />
                  </div>

                  <div className={ui.field}>
                    <label htmlFor="acc-city">City</label>
                    <input
                      id="acc-city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                    />
                  </div>

                  <div className={ui.field}>
                    <label htmlFor="acc-state">State</label>
                    <input
                      id="acc-state"
                      type="text"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                    />
                  </div>

                  <div className={`${ui.field} ${ui.fullSpan}`}>
                    <label htmlFor="acc-bio">Learning goals / biography</label>
                    <textarea
                      id="acc-bio"
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                    />
                  </div>

                  <div className={`${ui.field} ${ui.fullSpan}`}>
                    <label htmlFor="acc-avatar">Profile photo (JPEG, PNG, WebP — max 5 MB)</label>
                    <input
                      id="acc-avatar"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarChange}
                      disabled={uploading}
                    />
                    {avatarS3Key && (
                      <span className={ui.muted} style={{ fontSize: '0.8rem' }}>
                        Stored file key: {avatarS3Key}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  className={`${ui.btn} ${ui.btnPrimary}`}
                  disabled={saving || uploading}
                >
                  {saving ? 'Saving…' : 'Save profile'}
                </button>
              </form>
            </section>

            <section className={ui.cardBox}>
              <h2 style={{ fontSize: '1.25rem', marginBottom: '8px' }}>Orders &amp; receipts</h2>
              {orders.length === 0 ? (
                <p className={ui.muted} style={{ marginBottom: 0 }}>
                  No paid orders yet. Free and paid enrolments appear on{' '}
                  <Link href="/my-learning" style={{ textDecoration: 'underline' }}>
                    My Study Desk
                  </Link>
                  .
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {ordersPg.pageItems.map((ord) => (
                    <div
                      key={ord.id}
                      style={{
                        border: '1px solid var(--color-outline-variant)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '12px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '10px',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <strong>{ord.course?.title}</strong>
                        <div className={ui.muted} style={{ fontSize: '0.82rem' }}>
                          Receipt {ord.receiptNumber} ·{' '}
                          {new Date(ord.createdAt).toLocaleDateString('en-IN')} ·{' '}
                          <span className="tabular">₹{(ord.amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <span className={`${ui.badge} ${ord.status === 'PAID' ? ui.badgeSuccess : ui.badgeOutline}`}>
                          {ord.status}
                        </span>
                        {ord.enrolment?.status === 'ACTIVE' && ord.course?.slug && (
                          <Link
                            href={`/learn/${ord.course.slug}`}
                            className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                          >
                            Open player
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <Pagination
                page={ordersPg.page}
                totalPages={ordersPg.totalPages}
                totalItems={ordersPg.totalItems}
                pageSize={ordersPg.pageSize}
                pageSizeOptions={[6, 12, 24]}
                onPageChange={ordersPg.setPage}
                onPageSizeChange={ordersPg.setPageSize}
                itemLabel="orders"
                idPrefix="account-orders-pg"
                standalone
              />
            </section>

            <section className={ui.cardBox}>
              <h2 style={{ fontSize: '1.25rem', marginBottom: '8px' }}>Data privacy (DPDP Act)</h2>
              <p className={ui.muted}>
                Download a JSON copy of your account, consent records, and profile, or permanently
                anonymise and close your account.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                <button
                  type="button"
                  onClick={handleExportData}
                  className={`${ui.btn} ${ui.btnSecondary}`}
                >
                  Download my data
                </button>

                <Dialog.Root>
                  <Dialog.Trigger asChild>
                    <button type="button" className={`${ui.btn} ${ui.btnDanger}`}>
                      Delete account
                    </button>
                  </Dialog.Trigger>
                  <Dialog.Portal>
                    <Dialog.Overlay className={ui.dialogOverlay} />
                    <Dialog.Content className={ui.dialogContent}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <Dialog.Title asChild>
                          <h2 style={{ fontSize: '1.25rem' }}>Confirm account deletion</h2>
                        </Dialog.Title>
                        <Dialog.Close asChild>
                          <button
                            type="button"
                            style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                            aria-label="Close"
                          >
                            <X size={18} />
                          </button>
                        </Dialog.Close>
                      </div>
                      <Dialog.Description asChild>
                        <p className={ui.muted}>
                          This will anonymise your profile, revoke active sessions, and close your
                          account. This cannot be undone.
                        </p>
                      </Dialog.Description>
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={handleDeleteAccount}
                          className={`${ui.btn} ${ui.btnDanger}`}
                        >
                          Yes, delete my account
                        </button>
                        <Dialog.Close asChild>
                          <button type="button" className={`${ui.btn} ${ui.btnSecondary}`}>
                            Cancel
                          </button>
                        </Dialog.Close>
                      </div>
                    </Dialog.Content>
                  </Dialog.Portal>
                </Dialog.Root>
              </div>
            </section>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
