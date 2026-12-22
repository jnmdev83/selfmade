'use client';

import { useState } from 'react';
import Link from 'next/link';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { apiRequest } from '../../lib/api-client';
import { createClient as createSupabaseBrowserClient } from '../../lib/supabase/client';
import { isSupabaseConfigured } from '../../lib/supabase/config';
import ui from '../../styles/ui.module.css';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMsg('');

    try {
      if (isSupabaseConfigured()) {
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        });
        if (error) {
          throw new Error(error.message || 'Could not process request.');
        }
        setSent(true);
        return;
      }

      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: { email },
        skipAuthRefresh: true,
      });
      setSent(true);
    } catch (err) {
      setErrorMsg(err.message || 'Could not process request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <TopBar />
      <main id="main-content" className={ui.formShell}>
        <section className={ui.cardBox}>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '8px' }}>Reset your password</h1>
          {sent ? (
            <>
              <div className={ui.noticeBox} role="status">
                If an active account exists for <strong>{email}</strong>, a password reset link
                has been sent.
              </div>
              <Link href="/login" className={`${ui.btn} ${ui.btnPrimary}`}>
                Return to Log in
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
                <label htmlFor="fp-email">Account email address</label>
                <input
                  id="fp-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="submit"
                  className={`${ui.btn} ${ui.btnPrimary}`}
                  disabled={submitting}
                >
                  {submitting ? 'Sending link…' : 'Send reset link'}
                </button>
                <Link href="/login" className={`${ui.btn} ${ui.btnSecondary}`}>
                  Back to Log in
                </Link>
              </div>
            </form>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
