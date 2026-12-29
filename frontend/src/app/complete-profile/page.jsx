'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import * as Checkbox from '@radix-ui/react-checkbox';
import { Check } from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import DatePicker from '../../components/DatePicker';
import { FormSkeleton } from '../../components/Skeleton';
import { useAuth } from '../../lib/auth-context';
import { sanitizeNextPath } from '../../lib/supabase/config';
import ui from '../../styles/ui.module.css';

function CompleteProfileInner() {
  const { completeSupabaseProfile, logout } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const safeNext = sanitizeNextPath(searchParams.get('next'), '/account');

  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('English');
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [riskDisclaimerAccepted, setRiskDisclaimerAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMsg('');

    try {
      await completeSupabaseProfile({
        fullName: fullName.trim(),
        dateOfBirth,
        preferredLanguage,
        dpdpConsent,
        riskDisclaimerAccepted,
      });
      router.push(safeNext);
    } catch (err) {
      setErrorMsg(err.message || 'Could not complete your profile.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className={ui.cardBox} style={{ maxWidth: '560px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.75rem', marginBottom: '8px' }}>Complete your 18+ profile</h1>
      <p className={ui.muted} style={{ marginBottom: '20px' }}>
        Before accessing courses, confirm your age (18+) and accept the DPDP privacy &amp;
        educational risk notices.
      </p>

      {errorMsg && (
        <div role="alert" className={ui.errorBox}>
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className={ui.field}>
          <label htmlFor="cp-name">Full name</label>
          <input
            id="cp-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </div>

        <div className={ui.twoCol}>
          <div className={ui.field}>
            <label htmlFor="cp-dob">Date of birth (18+ required)</label>
            <DatePicker
              id="cp-dob"
              mode="dob"
              value={dateOfBirth}
              onChange={setDateOfBirth}
              placeholder="Select your birth date"
              required
            />
          </div>

          <div className={ui.field}>
            <label htmlFor="cp-lang">Preferred language</label>
            <select
              id="cp-lang"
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

        <div className={ui.checkboxRow}>
          <Checkbox.Root
            id="cp-dpdp"
            className={ui.checkboxRoot}
            checked={dpdpConsent}
            onCheckedChange={(v) => setDpdpConsent(Boolean(v))}
          >
            <Checkbox.Indicator>
              <Check size={14} weight="bold" aria-hidden="true" />
            </Checkbox.Indicator>
          </Checkbox.Root>
          <label htmlFor="cp-dpdp">
            I am 18 years or older and consent to data processing under the DPDP Act privacy rules.
          </label>
        </div>

        <div className={ui.checkboxRow}>
          <Checkbox.Root
            id="cp-risk"
            className={ui.checkboxRoot}
            checked={riskDisclaimerAccepted}
            onCheckedChange={(v) => setRiskDisclaimerAccepted(Boolean(v))}
          >
            <Checkbox.Indicator>
              <Check size={14} weight="bold" aria-hidden="true" />
            </Checkbox.Indicator>
          </Checkbox.Root>
          <label htmlFor="cp-risk">
            I understand this platform is strictly for stock market education and offers no stock
            tips, price predictions, or live order execution.
          </label>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="submit"
            className={`${ui.btn} ${ui.btnPrimary}`}
            disabled={submitting || !dpdpConsent || !riskDisclaimerAccepted}
          >
            {submitting ? 'Saving…' : 'Save & Continue'}
          </button>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnSecondary}`}
            onClick={async () => {
              await logout();
              router.push('/login');
            }}
          >
            Sign out
          </button>
        </div>
      </form>
    </section>
  );
}

export default function CompleteProfilePage() {
  return (
    <>
      <TopBar />
      <main id="main-content" className={ui.formShell}>
        <Suspense fallback={<FormSkeleton fields={4} />}>
          <CompleteProfileInner />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
