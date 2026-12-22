'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Certificate, SealCheck, ShieldCheck } from '@phosphor-icons/react';
import TopBar from '../../../components/TopBar';
import Footer from '../../../components/Footer';
import { DashboardSkeleton } from '../../../components/Skeleton';
import { apiRequest } from '../../../lib/api-client';
import ui from '../../../styles/ui.module.css';

/**
 * Public Completion Certificate verification route (/certificates/[code])
 * strictly hydrated from PostgreSQL `page:certificate-detail` and certificate API.
 */
export default function CertificateVerifyPage() {
  const params = useParams();
  const code = typeof params?.code === 'string' ? params.code : '';
  const [pageConfig, setPageConfig] = useState(null);
  const [pageConfigError, setPageConfigError] = useState('');
  const [cert, setCert] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest('/public/pages/certificate-detail', { fresh: true, skipAuthRefresh: true })
      .then((res) => {
        if (!active) return;
        if (res?.config) {
          setPageConfig(res.config);
          setPageConfigError('');
        } else {
          setPageConfigError('Certificate page CMS config (page:certificate-detail) is unavailable.');
        }
      })
      .catch((err) => {
        if (active) setPageConfigError(err.message || 'Could not load certificate page CMS config.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!code) return;
    let active = true;
    setLoading(true);
    apiRequest(`/certificates/verify/${encodeURIComponent(code)}`, { skipAuthRefresh: true })
      .then((res) => {
        if (active) setCert(res.certificate || null);
      })
      .catch((err) => {
        if (active) setErrorMsg(err.message || 'Certificate could not be verified.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <>
      <TopBar />
      <main id="main-content" className={ui.wideShell}>
        {pageConfigError && !pageConfig ? (
          <div className={ui.errorBox} role="alert">{pageConfigError}</div>
        ) : loading || !pageConfig ? (
          <DashboardSkeleton panels={1} />
        ) : errorMsg || !cert ? (
          <div className={ui.cardBox}>
            <h1 style={{ fontSize: '1.6rem', marginBottom: '8px' }}>{pageConfig.notFoundHeading}</h1>
            <p className={ui.muted}>{pageConfig.notFoundFallbackText}</p>
            <Link href="/programmes" className={`${ui.btn} ${ui.btnPrimary}`}>
              {pageConfig.exploreCtaLabel}
            </Link>
          </div>
        ) : (
          <article
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '2px solid var(--color-primary)',
              borderTop: '8px solid var(--color-accent)',
              borderRadius: 'var(--radius-md)',
              padding: '36px 32px',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
              <span className={`${ui.badge} ${ui.badgeSuccess}`}>
                <SealCheck size={16} weight="fill" aria-hidden="true" />
                {pageConfig.verifiedRecordBadge}
              </span>
              <span className={ui.mono} style={{ color: 'var(--color-on-surface-variant)' }}>
                {pageConfig.idPrefix} {cert.certificateCode}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              <Certificate size={38} color="var(--color-primary)" weight="duotone" aria-hidden="true" />
              <span className={ui.muted} style={{ fontWeight: 700 }}>
                {cert.type} {pageConfig.typeSuffix}
              </span>
            </div>

            <h1 style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.4rem)', marginBottom: '12px' }}>
              {cert.studentName}
            </h1>

            <p style={{ fontSize: '1.08rem', maxWidth: '64ch', marginBottom: '18px' }}>
              {pageConfig.bodyPrefix} <strong>{cert.courseTitle}</strong>
              {pageConfig.bodyGuidedBy} <strong>{cert.educatorName}</strong>.
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '16px',
                padding: '16px 0',
                borderTop: '1px solid var(--color-outline-variant)',
                borderBottom: '1px solid var(--color-outline-variant)',
                marginBottom: '18px',
              }}
            >
              <div>
                <div className={ui.muted} style={{ fontSize: '0.8rem' }}>{pageConfig.issuedOnLabel}</div>
                <strong className="tabular">
                  {new Date(cert.issuedAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </strong>
              </div>
              <div>
                <div className={ui.muted} style={{ fontSize: '0.8rem' }}>{pageConfig.certificateIdLabel}</div>
                <strong className={ui.mono}>{cert.certificateCode}</strong>
              </div>
              <div>
                <div className={ui.muted} style={{ fontSize: '0.8rem' }}>{pageConfig.leadEducatorLabel}</div>
                <strong>{cert.educatorName}</strong>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                backgroundColor: 'var(--color-surface-low)',
                border: '1px solid var(--color-outline-variant)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px 14px',
                fontSize: '0.86rem',
                color: 'var(--color-on-surface-variant)',
                marginBottom: '18px',
              }}
            >
              <ShieldCheck size={18} color="var(--color-success)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{cert.disclaimerText}</span>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              {cert.courseSlug && (
                <Link href={`/programmes/${cert.courseSlug}`} className={`${ui.btn} ${ui.btnPrimary}`}>
                  {pageConfig.viewSyllabusCta}
                </Link>
              )}
              <Link href="/my-learning" className={`${ui.btn} ${ui.btnSecondary}`}>
                {pageConfig.backToDeskCta}
              </Link>
            </div>
          </article>
        )}
      </main>
      <Footer />
    </>
  );
}
