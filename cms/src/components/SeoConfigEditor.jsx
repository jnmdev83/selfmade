'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowSquareOut, Globe, Plus, Trash } from '@phosphor-icons/react';
import { apiRequest, clearApiCache } from '../lib/api-client';
import cms from '../styles/cms.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';

const CHANGE_FREQS = ['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'];

function keywordsToString(arr) {
  return Array.isArray(arr) ? arr.join(', ') : '';
}

function stringToKeywords(text) {
  return String(text || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Dedicated strict CMS editor for `seo:global` (global metadata, Open Graph,
 * Twitter cards, robots.txt, sitemap.xml, JSON-LD, and per-page meta overrides).
 * Zero hardcoded fallback content is injected if the DB row is missing or invalid.
 */
export default function SeoConfigEditor({ onNotice, onError }) {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [newDisallow, setNewDisallow] = useState('');

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiRequest('/admin/seo', { fresh: true });
      if (!res?.exists || !res?.config) {
        setForm(null);
        setLoadError(
          res?.validationError
            ? `Stored seo:global config failed validation: ${res.validationError}`
            : 'No seo:global record exists in PostgreSQL settings yet. Run backend/prisma/seed-seo-config.js to initialize it.'
        );
      } else {
        setForm(res.config);
      }
    } catch (err) {
      setForm(null);
      setLoadError(err.message || 'Could not load SEO configuration.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  async function handleSave(e) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    onNotice?.('');
    onError?.('');
    try {
      const res = await apiRequest('/admin/seo', {
        method: 'PUT',
        body: {
          ...form,
          siteUrl: form.siteUrl.trim().replace(/\/+$/, ''),
        },
      });
      if (res?.config) setForm(res.config);
      clearApiCache('/public/seo');
      onNotice?.('Saved global SEO, Open Graph, robots.txt, sitemap.xml & page overrides (seo:global).');
    } catch (err) {
      onError?.(err.message || 'Could not save SEO configuration.');
    } finally {
      setSaving(false);
    }
  }

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function addDisallowPath() {
    const clean = newDisallow.trim();
    if (!clean) return;
    const normalized = clean.startsWith('/') ? clean : `/${clean}`;
    setForm((prev) => ({
      ...prev,
      robotsDisallowPaths: prev.robotsDisallowPaths.includes(normalized)
        ? prev.robotsDisallowPaths
        : [...prev.robotsDisallowPaths, normalized],
    }));
    setNewDisallow('');
  }

  function removeDisallowPath(idx) {
    setForm((prev) => ({
      ...prev,
      robotsDisallowPaths: prev.robotsDisallowPaths.filter((_, i) => i !== idx),
    }));
  }

  function addPageOverride() {
    setForm((prev) => ({
      ...prev,
      pages: [
        ...prev.pages,
        {
          path: '/new-page',
          title: 'New Page Title',
          description: 'Describe what learners will find on this page.',
          keywords: [],
          ogImageUrl: '',
          canonicalUrl: '',
          noIndex: false,
          includeInSitemap: true,
          changeFrequency: 'weekly',
          priority: 0.7,
        },
      ],
    }));
  }

  function updatePage(idx, patch) {
    setForm((prev) => ({
      ...prev,
      pages: prev.pages.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    }));
  }

  function removePage(idx) {
    setForm((prev) => ({
      ...prev,
      pages: prev.pages.filter((_, i) => i !== idx),
    }));
  }

  if (loading) {
    return <div className={cms.panel}>Loading SEO configuration from PostgreSQL…</div>;
  }

  if (loadError || !form) {
    return (
      <div className={cms.panel}>
        <div className={cms.errorBox} role="alert" style={{ marginBottom: '12px' }}>
          {loadError || 'SEO configuration is unavailable.'}
        </div>
        <button
          type="button"
          onClick={loadConfig}
          className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
        >
          Retry
        </button>
      </div>
    );
  }

  const previewUrl = form.siteUrl || PUBLIC_WEB_URL;
  const ogPreviewSrc = form.defaultOgImageUrl
    ? form.defaultOgImageUrl.startsWith('/')
      ? `${PUBLIC_WEB_URL}${form.defaultOgImageUrl}`
      : form.defaultOgImageUrl
    : '';

  return (
    <form onSubmit={handleSave} className={cms.stack}>
      <div className={cms.panel}>
        <div className={cms.rowBetween} style={{ marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', marginBottom: '2px' }}>
              SEO, Open Graph, Sitemap &amp; Robots (seo:global)
            </h2>
            <p className={cms.muted} style={{ marginBottom: 0, fontSize: '0.84rem' }}>
              Single source of truth for search metadata across every public route — zero hardcoded static metadata or fallbacks.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={`${PUBLIC_WEB_URL}/sitemap.xml`}
              target="_blank"
              rel="noreferrer"
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <span>sitemap.xml</span>
              <ArrowSquareOut size={14} />
            </a>
            <a
              href={`${PUBLIC_WEB_URL}/robots.txt`}
              target="_blank"
              rel="noreferrer"
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <span>robots.txt</span>
              <ArrowSquareOut size={14} />
            </a>
            <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}>
              {saving ? 'Saving…' : 'Save SEO Config'}
            </button>
          </div>
        </div>

        {/* Google SERP Preview */}
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--color-outline-variant)',
            background: '#ffffff',
            marginBottom: '18px',
          }}
        >
          <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-primary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <Globe size={13} aria-hidden="true" />
            <span>Search Snippet Preview (Default)</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#4d5156', marginBottom: '2px' }}>{previewUrl}</div>
          <div style={{ fontSize: '1.08rem', color: '#1a0dab', fontWeight: 600, marginBottom: '3px', lineHeight: 1.3 }}>
            {form.defaultTitle || 'Untitled'}
          </div>
          <div style={{ fontSize: '0.84rem', color: '#4d5156', lineHeight: 1.45, maxWidth: '640px' }}>
            {form.defaultDescription}
          </div>
        </div>

        {/* 1. Global Defaults */}
        <h3 style={{ fontSize: '0.98rem', marginBottom: '10px' }}>1. Global Defaults &amp; Canonical Origin</h3>
        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="seo-site-url">Canonical Site URL (no trailing slash)</label>
            <input
              id="seo-site-url"
              type="url"
              placeholder="https://selfmade-mocha.vercel.app"
              value={form.siteUrl}
              onChange={(e) => updateField('siteUrl', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="seo-site-name">Site Name (Open Graph)</label>
            <input
              id="seo-site-name"
              type="text"
              value={form.siteName}
              onChange={(e) => updateField('siteName', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="seo-title-tpl">Title Template (include %s)</label>
            <input
              id="seo-title-tpl"
              type="text"
              placeholder="%s | Practice Desk"
              value={form.titleTemplate}
              onChange={(e) => updateField('titleTemplate', e.target.value)}
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="seo-locale">Locale</label>
            <input
              id="seo-locale"
              type="text"
              placeholder="en_IN"
              value={form.locale}
              onChange={(e) => updateField('locale', e.target.value)}
              required
            />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="seo-def-title">
              Default Title <span className={cms.muted}>({form.defaultTitle.length}/60 recommended)</span>
            </label>
            <input
              id="seo-def-title"
              type="text"
              value={form.defaultTitle}
              onChange={(e) => updateField('defaultTitle', e.target.value)}
              required
            />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="seo-def-desc">
              Default Meta Description <span className={cms.muted}>({form.defaultDescription.length}/160 recommended)</span>
            </label>
            <textarea
              id="seo-def-desc"
              rows={2}
              value={form.defaultDescription}
              onChange={(e) => updateField('defaultDescription', e.target.value)}
              required
            />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="seo-def-kw">Default Keywords (comma-separated)</label>
            <input
              id="seo-def-kw"
              type="text"
              value={keywordsToString(form.defaultKeywords)}
              onChange={(e) => updateField('defaultKeywords', stringToKeywords(e.target.value))}
              placeholder="Indian stock market education, paper trading simulator, ..."
            />
          </div>
        </div>

        {/* 2. Open Graph, Twitter & Structured Data */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>2. Social Share Cards &amp; Verification</h3>
        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="seo-og-img">Default OG Share Image URL (1200×630)</label>
            <input
              id="seo-og-img"
              type="text"
              placeholder="https://... or /images/og-share.jpg"
              value={form.defaultOgImageUrl}
              onChange={(e) => updateField('defaultOgImageUrl', e.target.value)}
            />
            {ogPreviewSrc && (
              <img
                src={ogPreviewSrc}
                alt="OG preview"
                style={{ marginTop: '6px', width: '200px', height: '105px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--color-outline-variant)' }}
              />
            )}
          </div>
          <div className={cms.field}>
            <label htmlFor="seo-logo-url">Organization Logo URL (JSON-LD)</label>
            <input
              id="seo-logo-url"
              type="text"
              placeholder="/icon.svg or https://..."
              value={form.organizationLogoUrl}
              onChange={(e) => updateField('organizationLogoUrl', e.target.value)}
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="seo-og-type">Open Graph Type</label>
            <select
              id="seo-og-type"
              value={form.ogType}
              onChange={(e) => updateField('ogType', e.target.value)}
            >
              <option value="website">website</option>
              <option value="article">article</option>
            </select>
          </div>
          <div className={cms.field}>
            <label htmlFor="seo-tw-card">Twitter Card Type</label>
            <select
              id="seo-tw-card"
              value={form.twitterCard}
              onChange={(e) => updateField('twitterCard', e.target.value)}
            >
              <option value="summary_large_image">summary_large_image</option>
              <option value="summary">summary</option>
            </select>
          </div>
          <div className={cms.field}>
            <label htmlFor="seo-tw-handle">Twitter / X Handle (optional)</label>
            <input
              id="seo-tw-handle"
              type="text"
              placeholder="@practicedesk"
              value={form.twitterHandle}
              onChange={(e) => updateField('twitterHandle', e.target.value)}
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="seo-gsv">Google Site Verification Code (optional)</label>
            <input
              id="seo-gsv"
              type="text"
              placeholder="verification token"
              value={form.googleSiteVerification}
              onChange={(e) => updateField('googleSiteVerification', e.target.value)}
            />
          </div>
        </div>

        {/* 3. Robots & Sitemap */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>3. Crawling, Robots.txt &amp; Sitemap.xml</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', marginBottom: '14px' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.88rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={form.robotsIndex}
              onChange={(e) => updateField('robotsIndex', e.target.checked)}
            />
            <span>Allow search indexing (index)</span>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.88rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={form.robotsFollow}
              onChange={(e) => updateField('robotsFollow', e.target.checked)}
            />
            <span>Allow following links (follow)</span>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.88rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={form.sitemapEnabled}
              onChange={(e) => updateField('sitemapEnabled', e.target.checked)}
            />
            <span>Publish dynamic sitemap.xml</span>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.88rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={form.enableStructuredData}
              onChange={(e) => updateField('enableStructuredData', e.target.checked)}
            />
            <span>Emit JSON-LD structured data</span>
          </label>
        </div>

        <div className={cms.listEditorCard}>
          <div className={cms.listEditorHead}>
            <span className={cms.listEditorTitle}>robots.txt Disallow Paths</span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {form.robotsDisallowPaths.map((p, idx) => (
              <span
                key={`${p}-${idx}`}
                className={`${cms.badge} ${cms.badgeOutline}`}
                style={{ gap: '6px', padding: '5px 10px' }}
              >
                <code>{p}</code>
                <button
                  type="button"
                  onClick={() => removeDisallowPath(idx)}
                  aria-label={`Remove ${p}`}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, display: 'inline-flex', color: 'var(--color-danger)' }}
                >
                  <Trash size={12} />
                </button>
              </span>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="/private-path"
              value={newDisallow}
              onChange={(e) => setNewDisallow(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addDisallowPath();
                }
              }}
              style={{ maxWidth: '240px', minHeight: '36px', padding: '6px 10px', border: '1px solid var(--color-outline-variant)', borderRadius: 'var(--radius-sm)' }}
            />
            <button
              type="button"
              onClick={addDisallowPath}
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <Plus size={14} />
              <span>Add Disallow</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4. Per-Page SEO Overrides */}
      <div className={cms.panel}>
        <div className={cms.rowBetween} style={{ marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', marginBottom: '2px' }}>
              4. Per-Page SEO Overrides ({form.pages.length})
            </h3>
            <p className={cms.muted} style={{ marginBottom: 0, fontSize: '0.82rem' }}>
              Courses (`/programmes/[slug]`), webinars (`/webinars/[slug]`), and verified educators (`/educators/[id]`) auto-generate metadata from their live database records using the global template above.
            </p>
          </div>
          <button
            type="button"
            onClick={addPageOverride}
            className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
          >
            <Plus size={14} />
            <span>Add Page</span>
          </button>
        </div>

        <div className={cms.stack} style={{ gap: '12px' }}>
          {form.pages.map((page, idx) => (
            <div key={idx} className={cms.listEditorCard}>
              <div className={cms.rowBetween} style={{ marginBottom: '4px' }}>
                <span className={cms.listEditorTitle}>
                  <code>{page.path || '/'}</code>
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}>
                    <input
                      type="checkbox"
                      checked={page.includeInSitemap}
                      onChange={(e) => updatePage(idx, { includeInSitemap: e.target.checked })}
                    />
                    <span>Sitemap</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}>
                    <input
                      type="checkbox"
                      checked={page.noIndex}
                      onChange={(e) => updatePage(idx, { noIndex: e.target.checked })}
                    />
                    <span>noindex</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => removePage(idx)}
                    className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                    aria-label={`Remove SEO entry for ${page.path}`}
                  >
                    <Trash size={14} />
                  </button>
                </div>
              </div>

              <div className={cms.gridThree}>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label>Route path</label>
                  <input
                    type="text"
                    value={page.path}
                    onChange={(e) => updatePage(idx, { path: e.target.value })}
                    required
                  />
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label>Change frequency</label>
                  <select
                    value={page.changeFrequency}
                    onChange={(e) => updatePage(idx, { changeFrequency: e.target.value })}
                  >
                    {CHANGE_FREQS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label>Priority (0.0–1.0)</label>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={page.priority}
                    onChange={(e) => updatePage(idx, { priority: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className={cms.gridTwo}>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label>
                    Meta Title <span className={cms.muted}>({(page.title || '').length}/60)</span>
                  </label>
                  <input
                    type="text"
                    value={page.title}
                    onChange={(e) => updatePage(idx, { title: e.target.value })}
                    required
                  />
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label>Keywords (comma-separated)</label>
                  <input
                    type="text"
                    value={keywordsToString(page.keywords)}
                    onChange={(e) => updatePage(idx, { keywords: stringToKeywords(e.target.value) })}
                  />
                </div>
                <div className={`${cms.field} ${cms.fullSpan}`} style={{ marginBottom: 0 }}>
                  <label>
                    Meta Description <span className={cms.muted}>({(page.description || '').length}/160)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={page.description}
                    onChange={(e) => updatePage(idx, { description: e.target.value })}
                    required
                  />
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label>OG Image URL override (optional)</label>
                  <input
                    type="text"
                    value={page.ogImageUrl || ''}
                    onChange={(e) => updatePage(idx, { ogImageUrl: e.target.value })}
                    placeholder="Defaults to global OG image"
                  />
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label>Canonical URL override (optional)</label>
                  <input
                    type="text"
                    value={page.canonicalUrl || ''}
                    onChange={(e) => updatePage(idx, { canonicalUrl: e.target.value })}
                    placeholder={`${previewUrl}${page.path === '/' ? '' : page.path}`}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
          <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary}`}>
            {saving ? 'Saving…' : 'Save SEO Config'}
          </button>
        </div>
      </div>
    </form>
  );
}

