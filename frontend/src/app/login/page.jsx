'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import PasswordInput from '../../components/PasswordInput';
import { useAuth } from '../../lib/auth-context';
import { sanitizeNextPath } from '../../lib/supabase/config';
import ui from '../../styles/ui.module.css';

const CALLBACK_ERRORS = {
  auth_callback_failed: 'That sign-in or verification link is invalid or has expired. Please try again.',
  supabase_not_configured: 'Supabase Auth environment variables are not configured yet.',
};

function LoginFormInner() {
  const { login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get('next') || '';
  const safeNext = sanitizeNextPath(rawNext, '/account');
  const callbackErr = CALLBACK_ERRORS[searchParams.get('error') || ''] || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMsg('');

    try {
      const account = await login(email, password);
      if (!account) {
        router.push(
          rawNext ? `/complete-profile?next=${encodeURIComponent(safeNext)}` : '/complete-profile'
        );
        return;
      }
      router.push(safeNext);
    } catch (err) {
      setErrorMsg(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <TopBar />
      <main id="main-content" className={ui.formShell}>
        <div className={ui.cardBox}>
          <h1 style={{ fontSize: '1.85rem', marginBottom: '6px' }}>Sign in to Practice Desk</h1>
          <p className={ui.muted} style={{ marginBottom: '20px' }}>
            Access your study bag, profile, and DPDP privacy settings.
          </p>

          {(errorMsg || callbackErr) && (
            <div role="alert" className={ui.errorBox}>
              {errorMsg || callbackErr}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className={ui.field}>
              <label htmlFor="login-email">Email address</label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className={ui.field}>
              <label htmlFor="login-password">Password</label>
              <PasswordInput
                id="login-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>

            <button
              type="submit"
              className={`${ui.btn} ${ui.btnPrimary}`}
              style={{ width: '100%', marginBottom: '14px' }}
              disabled={submitting}
            >
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>

            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '0.88rem' }}>
              <Link href="/forgot-password">Forgot password?</Link>
              <Link href={rawNext ? `/register?next=${encodeURIComponent(safeNext)}` : '/register'}>
                Create 18+ account
              </Link>
            </div>
          </form>
        </div>
      </main>
      <Footer />
    </>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginFormInner />
    </Suspense>
  );
}
