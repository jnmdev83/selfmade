'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import PasswordInput from '../../components/PasswordInput';
import { FormSkeleton } from '../../components/Skeleton';
import { apiRequest } from '../../lib/api-client';
import { createClient as createSupabaseBrowserClient } from '../../lib/supabase/client';
import { isSupabaseConfigured } from '../../lib/supabase/config';
import ui from '../../styles/ui.module.css';

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const usingSupabase = isSupabaseConfigured();

  const [newPassword, setNewPassword] = useState('');
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMsg('');

    try {
      if (usingSupabase && !token) {
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) {
          throw new Error(error.message || 'Could not reset password.');
        }
        setDone(true);
        return;
      }

      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword },
        skipAuthRefresh: true,
      });
      setDone(true);
    } catch (err) {
      setErrorMsg(err.message || 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!usingSupabase && !token) {
    return (
      <section className={ui.cardBox}>
        <div role="alert" className={ui.errorBox}>
          Missing password reset token in URL.
        </div>
        <Link href="/forgot-password" className={`${ui.btn} ${ui.btnPrimary}`}>
          Request a new reset link
        </Link>
      </section>
    );
  }

  return (
    <section className={ui.cardBox}>
      <h1 style={{ fontSize: '1.75rem', marginBottom: '12px' }}>Choose a new password</h1>
      {done ? (
        <>
          <div className={ui.successBox} role="status">
            Your password has been updated and older sessions have been signed out.
          </div>
          <Link href="/login" className={`${ui.btn} ${ui.btnPrimary}`}>
            Log in with new password
          </Link>
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          {errorMsg && (
            <div role="alert" className={ui.errorBox}>
              {errorMsg}
            </div>
          )}
          <div className={ui.field}>
            <label htmlFor="new-pw">New password</label>
            <PasswordInput
              id="new-pw"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
            <span className={ui.muted} style={{ fontSize: '0.8rem' }}>
              Minimum 10 characters with uppercase, lowercase, and at least one number.
            </span>
          </div>
          <button
            type="submit"
            className={`${ui.btn} ${ui.btnPrimary}`}
            disabled={submitting}
          >
            {submitting ? 'Saving password…' : 'Save new password'}
          </button>
        </form>
      )}
    </section>
  );
}

export default function ResetPasswordPage() {
  return (
    <>
      <TopBar />
      <main id="main-content" className={ui.formShell}>
        <Suspense fallback={<FormSkeleton fields={2} />}>
          <ResetPasswordInner />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
