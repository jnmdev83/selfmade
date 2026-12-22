'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowSquareOut, Plus, Trash } from '@phosphor-icons/react';
import { apiRequest, clearApiCache } from '../lib/api-client';
import cms from '../styles/cms.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';

/**
 * Full visual CMS editor for `site:global` (brand, TopBar links, Footer columns/legal, MobileBottomNav tabs).
 * Never substitutes hardcoded fallback content if the DB row is missing or invalid.
 */
export default function SiteConfigEditor({ onNotice, onError }) {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiRequest('/admin/site', { fresh: true });
      if (!res?.exists || !res?.config) {
        setForm(null);
        setLoadError(
          res?.validationError
            ? `Stored site:global config failed validation: ${res.validationError}`
            : 'No site:global record exists in PostgreSQL settings yet. Run backend/prisma/seed-home-and-site.js to initialize it.'
        );
      } else {
        setForm(res.config);
      }
    } catch (err) {
      setForm(null);
      setLoadError(err.message || 'Could not load global site configuration.');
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
      const res = await apiRequest('/admin/site', {
        method: 'PUT',
        body: form,
      });
      if (res?.config) setForm(res.config);
      clearApiCache('/public/site');
      onNotice?.('Saved global brand, header, footer & mobile nav (site:global).');
    } catch (err) {
      onError?.(err.message || 'Could not save site configuration.');
    } finally {
      setSaving(false);
    }
  }

  function setHeaderField(key, val) {
    setForm((prev) => ({ ...prev, header: { ...prev.header, [key]: val } }));
  }

  function setFooterField(key, val) {
    setForm((prev) => ({ ...prev, footer: { ...prev.footer, [key]: val } }));
  }

  function updateNavLink(listKey, idx, patch) {
    setForm((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        [listKey]: prev.header[listKey].map((item, i) =>
          i === idx ? { ...item, ...patch } : item
        ),
      },
    }));
  }

  function addNavLink(listKey) {
    setForm((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        [listKey]: [...prev.header[listKey], { label: 'New link', href: '/' }],
      },
    }));
  }

  function removeNavLink(listKey, idx) {
    setForm((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        [listKey]: prev.header[listKey].filter((_, i) => i !== idx),
      },
    }));
  }

  function updateColumn(colIdx, patch) {
    setForm((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        columns: prev.footer.columns.map((c, i) => (i === colIdx ? { ...c, ...patch } : c)),
      },
    }));
  }

  function updateColLink(colIdx, linkIdx, patch) {
    setForm((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        columns: prev.footer.columns.map((c, ci) =>
          ci === colIdx
            ? {
                ...c,
                links: c.links.map((l, li) => (li === linkIdx ? { ...l, ...patch } : l)),
              }
            : c
        ),
      },
    }));
  }

  function addColLink(colIdx) {
    setForm((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        columns: prev.footer.columns.map((c, ci) =>
          ci === colIdx
            ? { ...c, links: [...c.links, { label: 'Link', href: '/', authVisibility: 'all' }] }
            : c
        ),
      },
    }));
  }

  function removeColLink(colIdx, linkIdx) {
    setForm((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        columns: prev.footer.columns.map((c, ci) =>
          ci === colIdx ? { ...c, links: c.links.filter((_, li) => li !== linkIdx) } : c
        ),
      },
    }));
  }

  function updateLoopStep(idx, patch) {
    setForm((prev) => ({
      ...prev,
      loopBar: {
        ...prev.loopBar,
        steps: prev.loopBar.steps.map((st, i) => (i === idx ? { ...st, ...patch } : st)),
      },
    }));
  }

  function updateTab(idx, patch) {
    setForm((prev) => ({
      ...prev,
      mobileNav: {
        ...prev.mobileNav,
        tabs: prev.mobileNav.tabs.map((t, i) => (i === idx ? { ...t, ...patch } : t)),
      },
    }));
  }

  if (loading) {
    return <div className={cms.panel}>Loading global site configuration from PostgreSQL…</div>;
  }

  if (loadError || !form) {
    return (
      <div className={cms.panel}>
        <div className={cms.errorBox} role="alert" style={{ marginBottom: '12px' }}>
          {loadError || 'Site configuration is unavailable.'}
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

  return (
    <form onSubmit={handleSave} className={cms.stack}>
      <div className={cms.panel}>
        <div className={cms.rowBetween} style={{ marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', marginBottom: '2px' }}>
              Brand, Header, Footer &amp; Mobile Nav (site:global)
            </h2>
            <p className={cms.muted} style={{ marginBottom: 0, fontSize: '0.84rem' }}>
              Shared across every learner page on the web platform with zero hardcoded fallbacks.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={PUBLIC_WEB_URL}
              target="_blank"
              rel="noreferrer"
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <span>Open /</span>
              <ArrowSquareOut size={14} />
            </a>
            <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}>
              {saving ? 'Saving…' : 'Save Site Config'}
            </button>
          </div>
        </div>

        {/* Brand & SEO */}
        <h3 style={{ fontSize: '0.98rem', marginBottom: '10px' }}>1. Brand &amp; Metadata</h3>
        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="st-brand">Brand name</label>
            <input id="st-brand" type="text" value={form.brandName} onChange={(e) => setForm((p) => ({ ...p, brandName: e.target.value }))} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="st-title">HTML page title</label>
            <input id="st-title" type="text" value={form.siteTitle} onChange={(e) => setForm((p) => ({ ...p, siteTitle: e.target.value }))} required />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="st-desc">Meta description</label>
            <textarea id="st-desc" rows={2} value={form.siteDescription} onChange={(e) => setForm((p) => ({ ...p, siteDescription: e.target.value }))} required />
          </div>
        </div>

        {/* Header */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>2. Header (TopBar)</h3>
        <div className={cms.gridThree}>
          <div className={cms.field}>
            <label htmlFor="st-hd-srch">Search placeholder</label>
            <input id="st-hd-srch" type="text" value={form.header.searchPlaceholder} onChange={(e) => setHeaderField('searchPlaceholder', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="st-hd-log">Log in label</label>
            <input id="st-hd-log" type="text" value={form.header.loginLabel} onChange={(e) => setHeaderField('loginLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="st-hd-sup">Mobile sign-up label</label>
            <input id="st-hd-sup" type="text" value={form.header.signupLabel} onChange={(e) => setHeaderField('signupLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="st-hd-cta">Primary CTA label</label>
            <input id="st-hd-cta" type="text" value={form.header.startCtaLabel} onChange={(e) => setHeaderField('startCtaLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="st-hd-ctah">Primary CTA href</label>
            <input id="st-hd-ctah" type="text" value={form.header.startCtaHref} onChange={(e) => setHeaderField('startCtaHref', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="st-hd-out">Sign out label</label>
            <input id="st-hd-out" type="text" value={form.header.signOutLabel} onChange={(e) => setHeaderField('signOutLabel', e.target.value)} required />
          </div>
        </div>

        <div className={cms.listEditorCard} style={{ marginTop: '10px' }}>
          <div className={cms.listEditorHead}>
            <span className={cms.listEditorTitle}>Primary navigation links</span>
            <button type="button" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`} onClick={() => addNavLink('navLinks')}>
              <Plus size={14} />
              <span>Add Link</span>
            </button>
          </div>
          {form.header.navLinks.map((lnk, idx) => (
            <div key={`nl-${idx}`} className={cms.quickChipRow}>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`st-nl-l-${idx}`}>Label</label>
                <input id={`st-nl-l-${idx}`} type="text" value={lnk.label} onChange={(e) => updateNavLink('navLinks', idx, { label: e.target.value })} required />
              </div>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`st-nl-h-${idx}`}>Href</label>
                <input id={`st-nl-h-${idx}`} type="text" value={lnk.href} onChange={(e) => updateNavLink('navLinks', idx, { href: e.target.value })} required />
              </div>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`st-nl-s-${idx}`}>Scroll section ID</label>
                <input id={`st-nl-s-${idx}`} type="text" value={lnk.sectionId || ''} onChange={(e) => updateNavLink('navLinks', idx, { sectionId: e.target.value || undefined })} placeholder="e.g. how" />
              </div>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`st-nl-a-${idx}`}>Auth required</label>
                <select id={`st-nl-a-${idx}`} value={lnk.requiresAuth ? 'yes' : 'no'} onChange={(e) => updateNavLink('navLinks', idx, { requiresAuth: e.target.value === 'yes' })}>
                  <option value="no">Public</option>
                  <option value="yes">Signed-in only</option>
                </select>
              </div>
              {form.header.navLinks.length > 1 && (
                <button type="button" className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`} onClick={() => removeNavLink('navLinks', idx)} aria-label="Remove nav link">
                  <Trash size={14} />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>3. Footer</h3>
        <div className={cms.gridTwo}>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="st-ft-desc">Footer brand description</label>
            <textarea id="st-ft-desc" rows={2} value={form.footer.description} onChange={(e) => setFooterField('description', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="st-ft-leg">Legal disclaimer</label>
            <textarea id="st-ft-leg" rows={2} value={form.footer.legalText} onChange={(e) => setFooterField('legalText', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="st-ft-copy">Copyright line</label>
            <input id="st-ft-copy" type="text" value={form.footer.copyrightText} onChange={(e) => setFooterField('copyrightText', e.target.value)} required />
          </div>
        </div>
        <div className={cms.stack} style={{ gap: '10px', marginTop: '8px' }}>
          {form.footer.columns.map((col, ci) => (
            <div key={`fc-${ci}`} className={cms.listEditorCard}>
              <div className={cms.rowBetween}>
                <div className={cms.field} style={{ marginBottom: 0, flex: 1 }}>
                  <label htmlFor={`st-fc-h-${ci}`}>Column {ci + 1} heading</label>
                  <input id={`st-fc-h-${ci}`} type="text" value={col.heading} onChange={(e) => updateColumn(ci, { heading: e.target.value })} required />
                </div>
                <button type="button" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`} onClick={() => addColLink(ci)}>
                  <Plus size={14} />
                  <span>Add Link</span>
                </button>
              </div>
              {col.links.map((lnk, li) => (
                <div key={`fc-${ci}-${li}`} className={cms.quickChipRow}>
                  <input type="text" value={lnk.label} onChange={(e) => updateColLink(ci, li, { label: e.target.value })} placeholder="Label" required />
                  <input type="text" value={lnk.href} onChange={(e) => updateColLink(ci, li, { href: e.target.value })} placeholder="Href" required />
                  <select value={lnk.authVisibility || 'all'} onChange={(e) => updateColLink(ci, li, { authVisibility: e.target.value })}>
                    <option value="all">All users</option>
                    <option value="auth">Signed-in only</option>
                    <option value="guest">Guests only</option>
                  </select>
                  <span />
                  {col.links.length > 1 && (
                    <button type="button" className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`} onClick={() => removeColLink(ci, li)} aria-label="Remove footer link">
                      <Trash size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Mobile Bottom Nav */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>4. Mobile Bottom Navigation</h3>
        <div className={cms.stack} style={{ gap: '8px' }}>
          {form.mobileNav.tabs.map((tab, idx) => (
            <div key={`mt-${idx}`} className={cms.quickChipRow}>
              <input type="text" value={tab.label} onChange={(e) => updateTab(idx, { label: e.target.value })} placeholder="Label" required />
              <input type="text" value={tab.href} onChange={(e) => updateTab(idx, { href: e.target.value })} placeholder="Href" required />
              <select value={tab.iconKey} onChange={(e) => updateTab(idx, { iconKey: e.target.value })}>
                <option value="home">Home</option>
                <option value="courses">Courses</option>
                <option value="practice">Practice</option>
                <option value="mentors">Mentors</option>
                <option value="learning">Learning</option>
                <option value="login">Log in</option>
              </select>
              <select value={tab.authMode || 'always'} onChange={(e) => updateTab(idx, { authMode: e.target.value })}>
                <option value="always">Always</option>
                <option value="auth-slot">Signed-in slot</option>
                <option value="guest-slot">Guest slot</option>
              </select>
              <span />
            </div>
          ))}
        </div>

        {/* Study Loop Bar */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>5. Study Loop Bar (Learn · Practise · Review · Improve)</h3>
        <div className={cms.field} style={{ maxWidth: '340px' }}>
          <label htmlFor="st-lb-aria">ARIA label</label>
          <input
            id="st-lb-aria"
            type="text"
            value={form.loopBar.ariaLabel}
            onChange={(e) => setForm((p) => ({ ...p, loopBar: { ...p.loopBar, ariaLabel: e.target.value } }))}
            required
          />
        </div>
        <div className={cms.stack} style={{ gap: '8px' }}>
          {form.loopBar.steps.map((st, idx) => (
            <div key={st.key} className={cms.quickChipRow}>
              <input type="text" value={st.num} onChange={(e) => updateLoopStep(idx, { num: e.target.value })} aria-label={`Step ${idx + 1} number`} required />
              <input type="text" value={st.label} onChange={(e) => updateLoopStep(idx, { label: e.target.value })} aria-label={`Step ${idx + 1} label`} required />
              <input type="text" value={st.meta} onChange={(e) => updateLoopStep(idx, { meta: e.target.value })} aria-label={`Step ${idx + 1} subtitle`} required />
              <input type="text" value={st.href} onChange={(e) => updateLoopStep(idx, { href: e.target.value })} aria-label={`Step ${idx + 1} link`} required />
              <span className={cms.mono} style={{ alignSelf: 'center', fontSize: '0.72rem' }}>{st.key}</span>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
          <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary}`}>
            {saving ? 'Saving…' : 'Save Site Config'}
          </button>
        </div>
      </div>
    </form>
  );
}
