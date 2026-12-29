'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import * as Checkbox from '@radix-ui/react-checkbox';
import { Check } from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import PasswordInput from '../../components/PasswordInput';
import DatePicker from '../../components/DatePicker';
import { FormSkeleton } from '../../components/Skeleton';
import { apiRequest, setAccessToken } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import { createClient as createSupabaseBrowserClient } from '../../lib/supabase/client';
import { isSupabaseConfigured, sanitizeNextPath } from '../../lib/supabase/config';
import ui from '../../styles/ui.module.css';

function isAdultDate(isoDate) {
  const dob = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(dob.getTime())) return false;
  const today = new Date();
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = today.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 18;
}

function RegisterFormInner() {
  const router = useRouter();
  const { refreshMe } = useAuth();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get('next') || '';
  const safeNext = rawNext ? sanitizeNextPath(rawNext, '') : '';

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('English');
  const [password, setPassword] = useState('');
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [riskDisclaimerAccepted, setRiskDisclaimerAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [devVerifyPath, setDevVerifyPath] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    setFieldErrors({});

    try {
      if (isSupabaseConfigured()) {
        const localErrors = {};
        if (fullName.trim().length < 2) localErrors.fullName = ['Enter your full name.'];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || !isAdultDate(dateOfBirth)) {
          localErrors.dateOfBirth = ['You must be 18 years or older to create an account.'];
        }
        if (
          password.length < 10 ||
          !/[A-Z]/.test(password) ||
          !/[a-z]/.test(password) ||
          !/[0-9]/.test(password)
        ) {
          localErrors.password = [
            'Minimum 10 characters with uppercase, lowercase, and at least one number.',
          ];
        }
        if (!dpdpConsent) localErrors.dpdpConsent = ['DPDP privacy consent is required.'];
        if (!riskDisclaimerAccepted) {
          localErrors.riskDisclaimerAccepted = [
            'You must acknowledge the educational risk disclaimer.',
          ];
        }
        if (Object.keys(localErrors).length > 0) {
          setFieldErrors(localErrors);
          setErrorMsg('Please fix the highlighted fields.');
          return;
        }

        const supabase = createSupabaseBrowserClient();
        const redirectTarget = safeNext || '/account';
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTarget)}`,
            data: {
              full_name: fullName.trim(),
              date_of_birth: dateOfBirth,
              preferred_language: preferredLanguage,
              dpdp_consent: true,
              risk_disclaimer_accepted: true,
            },
          },
        });
        if (error) {
          setErrorMsg(error.message || 'Registration failed.');
          return;
        }
        if (data.session?.access_token) {
          setAccessToken(data.session.access_token);
          await apiRequest('/auth/supabase/sync', {
            method: 'POST',
            body: {
              fullName: fullName.trim(),
              dateOfBirth,
              preferredLanguage,
              dpdpConsent: true,
              riskDisclaimerAccepted: true,
            },
          });
          await refreshMe();
          router.push(redirectTarget);
          return;
        }
        setRegisteredEmail(email.trim());
        return;
      }

      const result = await apiRequest('/auth/register', {
        method: 'POST',
        body: {
          fullName,
          email,
          dateOfBirth,
          preferredLanguage,
          password,
          dpdpConsent,
          riskDisclaimerAccepted,
        },
        skipAuthRefresh: true,
      });
      setRegisteredEmail(result.user.email);
      setDevVerifyPath(result.devVerifyPath || '');
    } catch (err) {
      setErrorMsg(err.message || 'Registration failed.');
      setFieldErrors(err.fields || {});
    } finally {
      setSubmitting(false);
    }
  }

  const loginHref = safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : '/login';
  const verifyHref = devVerifyPath
    ? `${devVerifyPath}${safeNext ? `&next=${encodeURIComponent(safeNext)}` : ''}`
    : '';

  return (
    <main id="main-content" className={ui.formShell} style={{ maxWidth: '560px' }}>
      {registeredEmail ? (
        <section className={ui.cardBox}>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '8px' }}>Verify your email</h1>
          <p className={ui.muted}>
            We sent a verification link to <strong>{registeredEmail}</strong>. Open the link
            within 24 hours to activate your account.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {verifyHref ? (
              <Link href={verifyHref} className={`${ui.btn} ${ui.btnPrimary}`}>
                Verify &amp; Activate Account →
              </Link>
            ) : null}
            <Link
              href={loginHref}
              className={`${ui.btn} ${verifyHref ? ui.btnSecondary : ui.btnPrimary}`}
            >
              Go to Log in
            </Link>
          </div>
        </section>
      ) : (
        <section className={ui.cardBox}>
          <h1 style={{ fontSize: '1.85rem', marginBottom: '6px' }}>Join LearnNEarn</h1>
          <p className={ui.muted} style={{ marginBottom: '20px' }}>
            Open to learners aged 18+. Educational market courses only — no stock tips or live
            order execution.
          </p>

          {errorMsg && (
            <div role="alert" className={ui.errorBox}>
              <strong>{errorMsg}</strong>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className={ui.field}>
              <label htmlFor="fullName">Full name</label>
              <input
                id="fullName"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              {fieldErrors.fullName && (
                <span style={{ color: 'var(--color-danger)', fontSize: '0.82rem' }}>
                  {fieldErrors.fullName[0]}
                </span>
              )}
            </div>

            <div className={ui.field}>
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              {fieldErrors.email && (
                <span style={{ color: 'var(--color-danger)', fontSize: '0.82rem' }}>
                  {fieldErrors.email[0]}
                </span>
              )}
            </div>

            <div className={ui.twoCol}>
              <div className={ui.field}>
                <label htmlFor="dob">Date of birth (18+ required)</label>
                <DatePicker
                  id="dob"
                  mode="dob"
                  value={dateOfBirth}
                  onChange={setDateOfBirth}
                  placeholder="Select your birth date"
                  required
                />
                {fieldErrors.dateOfBirth && (
                  <span style={{ color: 'var(--color-danger)', fontSize: '0.82rem' }}>
                    {fieldErrors.dateOfBirth[0]}
                  </span>
                )}
              </div>

              <div className={ui.field}>
                <label htmlFor="lang">Preferred language</label>
                <select
                  id="lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                >
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Marathi">Marathi</option>
                  <option value="Gujarati">Gujarati</option>
                  <option value="Tamil">Tamil</option>
                </select>
              </div>
            </div>

            <div className={ui.field}>
              <label htmlFor="password">Password</label>
              <PasswordInput
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
              <span className={ui.muted} style={{ fontSize: '0.8rem' }}>
                Minimum 10 characters with uppercase, lowercase, and at least one number.
              </span>
              {fieldErrors.password && (
                <span style={{ color: 'var(--color-danger)', fontSize: '0.82rem' }}>
                  {fieldErrors.password[0]}
                </span>
              )}
            </div>

            <div className={ui.checkboxRow}>
              <Checkbox.Root
                id="dpdp"
                className={ui.checkboxRoot}
                checked={dpdpConsent}
                onCheckedChange={(v) => setDpdpConsent(Boolean(v))}
              >
                <Checkbox.Indicator>
                  <Check size={14} weight="bold" aria-hidden="true" />
                </Checkbox.Indicator>
              </Checkbox.Root>
              <label htmlFor="dpdp">
                I am 18 years or older and consent to data processing under the DPDP Act privacy
                rules.
              </label>
            </div>
            {fieldErrors.dpdpConsent && (
              <p style={{ color: 'var(--color-danger)', fontSize: '0.82rem', marginTop: '-10px' }}>
                {fieldErrors.dpdpConsent[0]}
              </p>
            )}

            <div className={ui.checkboxRow}>
              <Checkbox.Root
                id="risk"
                className={ui.checkboxRoot}
                checked={riskDisclaimerAccepted}
                onCheckedChange={(v) => setRiskDisclaimerAccepted(Boolean(v))}
              >
                <Checkbox.Indicator>
                  <Check size={14} weight="bold" aria-hidden="true" />
                </Checkbox.Indicator>
              </Checkbox.Root>
              <label htmlFor="risk">
                I understand this platform is strictly for stock market education and offers no
                stock tips, price predictions, or live order execution.
              </label>
            </div>
            {fieldErrors.riskDisclaimerAccepted && (
              <p style={{ color: 'var(--color-danger)', fontSize: '0.82rem', marginTop: '-10px' }}>
                {fieldErrors.riskDisclaimerAccepted[0]}
              </p>
            )}

            <button
              type="submit"
              className={`${ui.btn} ${ui.btnPrimary}`}
              style={{ width: '100%', marginBottom: '12px' }}
              disabled={submitting}
            >
              {submitting ? 'Creating account…' : 'Create 18+ account'}
            </button>

            <p className={ui.muted} style={{ textAlign: 'center', marginBottom: 0 }}>
              Already have an account? <Link href={loginHref}>Sign in</Link>
            </p>
          </form>
        </section>
      )}
    </main>
  );
}

export default function RegisterPage() {
  return (
    <>
      <TopBar />
      <Suspense fallback={<main className={ui.formShell}><FormSkeleton fields={5} /></main>}>
        <RegisterFormInner />
      </Suspense>
      <Footer />
    </>
  );
}
