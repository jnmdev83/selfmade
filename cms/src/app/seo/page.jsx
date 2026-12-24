'use client';

import { useState } from 'react';
import Link from 'next/link';
import SeoConfigEditor from '../../components/SeoConfigEditor';
import { PageContentSkeleton } from '../../components/Skeleton';
import { useAuth } from '../../lib/auth-context';
import cms from '../../styles/cms.module.css';

/**
 * Dedicated Studio Admin page (/seo) for managing `seo:global`
 * (titles, descriptions, Open Graph, robots.txt, sitemap.xml, and per-page meta).
 */
export default function SeoAdminPage() {
  const { user, loading } = useAuth();
  const isAdmin = Boolean(user?.roles?.includes('ADMIN'));
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (loading) {
    return (
      <div className={cms.container}>
        <PageContentSkeleton variant="form" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className={cms.container}>
        <div className={cms.cardBox}>
          <h1 className={cms.pageTitle}>Admin access required</h1>
          <p className={cms.muted}>
            Sign in with an <code>ADMIN</code> account to manage SEO, social share cards,{' '}
            <code>robots.txt</code>, and <code>sitemap.xml</code>.
          </p>
          <Link href="/" className={`${cms.btn} ${cms.btnPrimary}`}>
            Go to Studio Overview
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={cms.container}>
      <div className={cms.stack}>
        <div className={cms.pageHead}>
          <div>
            <h1 className={cms.pageTitle}>SEO &amp; Sitemap</h1>
            <p className={cms.muted} style={{ marginBottom: 0 }}>
              Control search metadata, social share previews, indexing rules, and dynamic sitemaps
              for the public learner site.
            </p>
          </div>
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

        <SeoConfigEditor onNotice={setNotice} onError={setErrorMsg} />
      </div>
    </div>
  );
}
