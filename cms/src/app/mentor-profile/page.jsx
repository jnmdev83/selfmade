'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Checkbox from '@radix-ui/react-checkbox';
import {
  ArrowSquareOut,
  Check,
  FileText,
  Trash,
  UploadSimple,
} from '@phosphor-icons/react';
import { FormSkeleton, PageHeaderSkeleton } from '../../components/Skeleton';
import { useAuth } from '../../lib/auth-context';
import {
  apiRequest,
  peekApiCache,
  peekMemoryCache,
  uploadFileWithPresign,
} from '../../lib/api-client';
import cms from '../../styles/cms.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';

function parseCommaList(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Mentor Onboarding Application & Profile Management (/mentor-profile)
 * backed by GET/PATCH /api/v1/educators/me/profile and POST /api/v1/educators/apply.
 */
export default function MentorProfilePage() {
  const router = useRouter();
  const { user, loading, refreshMe } = useAuth();

  const [profile, setProfile] = useState(
    () => peekMemoryCache('/educators/me/profile')?.educatorProfile || null
  );
  const [fetching, setFetching] = useState(() => !peekMemoryCache('/educators/me/profile'));
  const [hasLoaded, setHasLoaded] = useState(() => Boolean(peekMemoryCache('/educators/me/profile')));
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Form fields
  const [headline, setHeadline] = useState('');
  const [biography, setBiography] = useState('');
  const [tradingExperienceYears, setTradingExperienceYears] = useState('5');
  const [teachingExperience, setTeachingExperience] = useState('');
  const [specialisationsText, setSpecialisationsText] = useState('Delivery, Swing, Risk management');
  const [methodSummary, setMethodSummary] = useState('');
  const [educationText, setEducationText] = useState('');
  const [certificationsText, setCertificationsText] = useState('');
  const [languagesText, setLanguagesText] = useState('English, Hindi');
  const [sebiRegistered, setSebiRegistered] = useState(false);
  const [sebiRegistrationNo, setSebiRegistrationNo] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [photoS3Key, setPhotoS3Key] = useState(null);
  const [documentS3Keys, setDocumentS3Keys] = useState([]);

  const applyProfileData = useCallback((ep) => {
    setProfile(ep);
    if (ep) {
      setHeadline(ep.headline || '');
      setBiography(ep.biography || '');
      setTradingExperienceYears(String(ep.tradingExperienceYears || 1));
      setTeachingExperience(ep.teachingExperience || '');
      setSpecialisationsText((ep.specialisations || []).join(', '));
      setMethodSummary(ep.methodSummary || '');
      setEducationText((ep.education || []).join(', '));
      setCertificationsText((ep.certifications || []).join(', '));
      setLanguagesText((ep.languages || ['English']).join(', '));
      setSebiRegistered(Boolean(ep.sebiRegistered));
      setSebiRegistrationNo(ep.sebiRegistrationNo || '');
      setWebsiteUrl(ep.websiteUrl || '');
      setPhotoS3Key(ep.photoS3Key || null);
      setDocumentS3Keys(ep.documentS3Keys || []);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    const cached = peekApiCache('/educators/me/profile');
    if (cached) {
      applyProfileData(cached.educatorProfile || null);
      setFetching(false);
      setHasLoaded(true);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const res = await apiRequest('/educators/me/profile');
      applyProfileData(res?.educatorProfile || null);
      setHasLoaded(true);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load mentor profile.');
    } finally {
      setFetching(false);
    }
  }, [applyProfileData]);

  useEffect(() => {
    if (user) {
      loadProfile();
    } else if (!loading) {
      setFetching(false);
      router.replace('/');
    }
  }, [user, loading, loadProfile, router]);

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setErrorMsg('');
    try {
      const uploaded = await uploadFileWithPresign(file, 'avatars');
      setPhotoS3Key(uploaded.s3Key);
      setNotice('Portrait uploaded. Save your profile below to persist.');
    } catch (err) {
      setErrorMsg(err.message || 'Portrait upload failed.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleDocUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    setErrorMsg('');
    try {
      const uploaded = await uploadFileWithPresign(file, 'educator-docs');
      setDocumentS3Keys((prev) => [...prev, uploaded.s3Key]);
      setNotice(`Uploaded ${uploaded.fileName}. Save or submit your application below.`);
    } catch (err) {
      setErrorMsg(err.message || 'Document upload failed.');
    } finally {
      setUploadingDoc(false);
    }
  }

  async function openSignedFile(key) {
    try {
      const res = await apiRequest(`/files/presign-download?key=${encodeURIComponent(key)}`);
      if (res?.downloadUrl) {
        window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not generate download link.');
    }
  }

  async function saveProfile(resubmitFlag = false) {
    setSaving(true);
    setNotice('');
    setErrorMsg('');

    const payload = {
      headline: headline.trim(),
      biography: biography.trim(),
      tradingExperienceYears: Number(tradingExperienceYears),
      teachingExperience: teachingExperience.trim() || null,
      specialisations: parseCommaList(specialisationsText),
      methodSummary: methodSummary.trim(),
      education: parseCommaList(educationText),
      certifications: parseCommaList(certificationsText),
      sebiRegistered,
      sebiRegistrationNo: sebiRegistered ? sebiRegistrationNo.trim() : null,
      languages: parseCommaList(languagesText),
      websiteUrl: websiteUrl.trim() || null,
      photoS3Key: photoS3Key || null,
      documentS3Keys,
    };

    try {
      if (!profile) {
        const created = await apiRequest('/educators/apply', {
          method: 'POST',
          body: payload,
        });
        setProfile(created.educatorProfile);
        setNotice('Educator application submitted for Quality Manager review.');
      } else {
        const updated = await apiRequest('/educators/me/profile', {
          method: 'PATCH',
          body: {
            ...payload,
            ...(resubmitFlag ? { resubmit: true } : {}),
          },
        });
        setProfile(updated.educatorProfile);
        setNotice(
          resubmitFlag
            ? 'Updated and resubmitted for Quality Manager review.'
            : 'Mentor profile changes saved.'
        );
      }
      await refreshMe();
      await loadProfile();
    } catch (err) {
      setErrorMsg(err.message || 'Could not save mentor profile.');
    } finally {
      setSaving(false);
    }
  }

  const isLocked =
    profile && ['SUSPENDED', 'REJECTED'].includes(profile.verificationStatus);

  return (
    <div className={cms.container}>
        {loading || (fetching && !hasLoaded) ? (
          <div className={cms.stack}>
            <PageHeaderSkeleton withAction={false} />
            <FormSkeleton fields={8} />
          </div>
        ) : !user ? null : (
          <div className={cms.stack}>
            <div className={cms.pageHead}>
              <div>
                <h1 className={cms.pageTitle}>
                  {profile ? 'Mentor Profile & Verification' : 'Apply as a LearnNEarn Mentor'}
                </h1>
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  Everything here powers your public faculty profile and Quality verification audit.
                  Self-declared market returns are never accepted as proof.
                </p>
              </div>

              {profile?.verificationStatus === 'VERIFIED' && (
                <a
                  href={`${PUBLIC_WEB_URL}/educators/${profile.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${cms.btn} ${cms.btnSecondary}`}
                >
                  <span>View live public profile</span>
                  <ArrowSquareOut size={15} aria-hidden="true" />
                </a>
              )}
            </div>

            {notice && (
              <div className={cms.noticeBox} role="status">
                {notice}
              </div>
            )}
            {errorMsg && (
              <div className={cms.errorBox} role="alert">
                {errorMsg}
              </div>
            )}

            {profile && (
              <div className={cms.panel}>
                <div className={cms.rowBetween}>
                  <div>
                    <span className={cms.muted} style={{ fontSize: '0.82rem', display: 'block' }}>
                      Current verification status
                    </span>
                    <strong style={{ fontSize: '1.08rem' }}>
                      {profile.verificationStatus === 'VERIFIED'
                        ? 'Approved educator account'
                        : profile.verificationStatus === 'CHANGES_REQUESTED'
                        ? 'Revisions requested by Quality'
                        : profile.verificationStatus === 'UNDER_REVIEW'
                        ? 'Under Quality Manager review'
                        : profile.verificationStatus === 'PENDING'
                        ? 'Pending Quality review'
                        : profile.verificationStatus}
                    </strong>
                  </div>
                  <span
                    className={`${cms.badge} ${
                      profile.verificationStatus === 'VERIFIED'
                        ? cms.badgeSuccess
                        : profile.verificationStatus === 'CHANGES_REQUESTED'
                        ? cms.badgeWarn
                        : isLocked
                        ? cms.badgeDanger
                        : cms.badgeOutline
                    }`}
                  >
                    {profile.verificationStatus}
                  </span>
                </div>

                {profile.verifications?.length > 0 && (
                  <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--color-outline-variant)' }}>
                    <strong style={{ fontSize: '0.86rem', display: 'block', marginBottom: '8px' }}>
                      Verification audit history
                    </strong>
                    <div className={cms.stack} style={{ gap: '8px' }}>
                      {profile.verifications.map((v) => (
                        <div
                          key={v.id}
                          style={{
                            fontSize: '0.85rem',
                            padding: '8px 10px',
                            borderRadius: 'var(--radius-sm)',
                            backgroundColor: 'var(--color-surface-low)',
                          }}
                        >
                          <span className={cms.mono}>{v.toStatus}</span>
                          {' · '}
                          {new Date(v.reviewedAt).toLocaleString('en-IN')}
                          {v.notes ? ` — ${v.notes}` : ''}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <form
              className={cms.cardBox}
              onSubmit={(e) => {
                e.preventDefault();
                saveProfile(false);
              }}
            >
              <div className={cms.gridTwo}>
                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="mp-headline">Headline (10–140 chars)</label>
                  <input
                    id="mp-headline"
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g. Swing structure, volume confirmation & 1% position sizing"
                    disabled={isLocked}
                    required
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="mp-years">Trading experience (years)</label>
                  <input
                    id="mp-years"
                    type="number"
                    min={1}
                    max={60}
                    value={tradingExperienceYears}
                    onChange={(e) => setTradingExperienceYears(e.target.value)}
                    disabled={isLocked}
                    required
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="mp-langs">Teaching languages (comma-separated)</label>
                  <input
                    id="mp-langs"
                    type="text"
                    value={languagesText}
                    onChange={(e) => setLanguagesText(e.target.value)}
                    placeholder="English, Hindi"
                    disabled={isLocked}
                    required
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="mp-specs">Specialisations (comma-separated, 1–8)</label>
                  <input
                    id="mp-specs"
                    type="text"
                    value={specialisationsText}
                    onChange={(e) => setSpecialisationsText(e.target.value)}
                    placeholder="Delivery, Swing, Risk management"
                    disabled={isLocked}
                    required
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="mp-certs">Certifications (comma-separated, optional)</label>
                  <input
                    id="mp-certs"
                    type="text"
                    value={certificationsText}
                    onChange={(e) => setCertificationsText(e.target.value)}
                    placeholder="NISM Series VIII Equity Derivatives"
                    disabled={isLocked}
                  />
                </div>

                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="mp-education">Education &amp; degrees (comma-separated, optional)</label>
                  <input
                    id="mp-education"
                    type="text"
                    value={educationText}
                    onChange={(e) => setEducationText(e.target.value)}
                    placeholder="e.g. MBA Finance — IIM Bangalore, B.Com (Hons) — SRCC"
                    disabled={isLocked}
                  />
                </div>

                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="mp-bio">Biography (min 40 chars)</label>
                  <textarea
                    id="mp-bio"
                    rows={4}
                    value={biography}
                    onChange={(e) => setBiography(e.target.value)}
                    disabled={isLocked}
                    required
                  />
                </div>

                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="mp-teaching">Teaching experience (optional)</label>
                  <textarea
                    id="mp-teaching"
                    rows={2}
                    value={teachingExperience}
                    onChange={(e) => setTeachingExperience(e.target.value)}
                    disabled={isLocked}
                  />
                </div>

                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="mp-method">Study &amp; risk management method (min 20 chars)</label>
                  <textarea
                    id="mp-method"
                    rows={3}
                    value={methodSummary}
                    onChange={(e) => setMethodSummary(e.target.value)}
                    disabled={isLocked}
                    required
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="mp-website">External website (optional https:// URL)</label>
                  <input
                    id="mp-website"
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://example.in"
                    disabled={isLocked}
                  />
                </div>

                <div className={cms.field}>
                  <label>SEBI registration disclosure</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '6px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem' }}>
                      <Checkbox.Root
                        checked={sebiRegistered}
                        onCheckedChange={(v) => setSebiRegistered(Boolean(v))}
                        disabled={isLocked}
                        style={{
                          width: '20px',
                          height: '20px',
                          border: '1px solid var(--color-outline)',
                          borderRadius: '4px',
                          background: sebiRegistered ? 'var(--color-primary)' : '#fff',
                          color: '#fff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Checkbox.Indicator>
                          <Check size={14} weight="bold" />
                        </Checkbox.Indicator>
                      </Checkbox.Root>
                      <span>SEBI-registered entity (optional; otherwise listed as Educator only)</span>
                    </label>
                    {sebiRegistered && (
                      <input
                        type="text"
                        value={sebiRegistrationNo}
                        onChange={(e) => setSebiRegistrationNo(e.target.value)}
                        placeholder="e.g. INA000012345"
                        disabled={isLocked}
                        required
                      />
                    )}
                  </div>
                </div>

                {/* Photo upload */}
                <div className={cms.field}>
                  <label htmlFor="mp-photo">Profile portrait (JPEG/PNG/WebP, max 5 MB)</label>
                  <input
                    id="mp-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    disabled={isLocked || uploadingPhoto}
                  />
                  {photoS3Key && (
                    <span className={cms.muted} style={{ fontSize: '0.8rem' }}>
                      Stored portrait key: <code>{photoS3Key}</code>
                    </span>
                  )}
                </div>

                {/* Verification documents upload */}
                <div className={cms.field}>
                  <label htmlFor="mp-docs">Verification documents (at least 1 PDF/image required)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <input
                      id="mp-docs"
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      onChange={handleDocUpload}
                      disabled={isLocked || uploadingDoc || documentS3Keys.length >= 5}
                    />
                    {uploadingDoc && <UploadSimple size={18} aria-hidden="true" />}
                  </div>

                  {documentS3Keys.length > 0 && (
                    <div className={cms.stack} style={{ gap: '6px', marginTop: '8px' }}>
                      {documentS3Keys.map((key) => (
                        <div
                          key={key}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 10px',
                            border: '1px solid var(--color-outline-variant)',
                            borderRadius: 'var(--radius-xs)',
                            fontSize: '0.82rem',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => openSignedFile(key)}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--color-primary)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              cursor: 'pointer',
                              padding: 0,
                              fontWeight: 600,
                            }}
                          >
                            <FileText size={15} aria-hidden="true" />
                            <span>{key.split('/').pop()}</span>
                          </button>
                          {!isLocked && (
                            <button
                              type="button"
                              aria-label="Remove document"
                              onClick={() =>
                                setDocumentS3Keys((prev) => prev.filter((k) => k !== key))
                              }
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--color-danger)',
                                cursor: 'pointer',
                              }}
                            >
                              <Trash size={15} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {!isLocked && (
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '8px' }}>
                  <button
                    type="submit"
                    className={`${cms.btn} ${cms.btnPrimary}`}
                    disabled={saving || uploadingPhoto || uploadingDoc}
                  >
                    {saving
                      ? 'Saving…'
                      : profile
                      ? 'Save mentor profile'
                      : 'Submit educator application'}
                  </button>

                  {profile?.verificationStatus === 'CHANGES_REQUESTED' && (
                    <button
                      type="button"
                      className={`${cms.btn} ${cms.btnAccent}`}
                      disabled={saving}
                      onClick={() => saveProfile(true)}
                    >
                      Save &amp; resubmit for verification
                    </button>
                  )}
                </div>
              )}
            </form>
          </div>
        )}
    </div>
  );
}
