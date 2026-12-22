'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import { apiRequest } from '../../lib/api-client';
import ui from '../../styles/ui.module.css';

const verifyTokenPromises = new Map();

function verifyTokenOnce(token) {
  if (!verifyTokenPromises.has(token)) {
    verifyTokenPromises.set(
      token,
      apiRequest('/auth/verify-email', {
        method: 'POST',
        body: { token },
        skipAuthRefresh: true,
      })
    );
  }
  return verifyTokenPromises.get(token);
}

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const rawNext = searchParams.get('next') || '';
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '';
  const loginHref = safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : '/login';
  const [status, setStatus] = useState(token ? 'verifying' : 'missing');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    let active = true;
    async function verify() {
      try {
        await verifyTokenOnce(token);
        if (active) {
          setStatus('success');
          setMessage('Your email address is verified. You can now log in.');
        }
      } catch (err) {
        if (active) {
          setStatus('error');
          setMessage(err.message || 'Verification failed or link expired.');
        }
      }
    }
    verify();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <section className={ui.cardBox}>
      <h1 style={{ fontSize: '1.75rem', marginBottom: '12px' }}>Verify your email</h1>
      {status === 'verifying' && <p>Verifying your email address…</p>}
      {status === 'missing' && (
        <div className={ui.errorBox} role="alert">
          No verification token was found in this URL.
        </div>
      )}
      {status === 'error' && (
        <div className={ui.errorBox} role="alert">
          {message}
        </div>
      )}
      {status === 'success' && (
        <div className={ui.successBox} role="status">
          {message}
        </div>
      )}
      <Link href={loginHref} className={`${ui.btn} ${ui.btnPrimary}`}>
        Continue to Log in
      </Link>
    </section>
  );
}

export default function VerifyEmailPage() {
  return (
    <>
      <TopBar />
      <main id="main-content" className={ui.formShell}>
        <Suspense fallback={<section className={ui.cardBox}>Checking token…</section>}>
          <VerifyEmailInner />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
