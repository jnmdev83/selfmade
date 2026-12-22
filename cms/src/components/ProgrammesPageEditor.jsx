'use client';

import { useEffect, useState } from 'react';
import { ArrowSquareOut, Plus, Trash } from '@phosphor-icons/react';
import { apiRequest, clearApiCache } from '../lib/api-client';
import cms from '../styles/cms.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';

/**
 * Visual CMS editor for every text block, step card, quick focus chip,
 * certificate specimen card, and FAQ item rendered on `/programmes`.
 */
export default function ProgrammesPageEditor({ courses = [], categories = [], onNotice, onError }) {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await apiRequest('/admin/pages/programmes', { fresh: true });
        if (!active) return;
        if (!res?.exists || !res?.config) {
          setForm(null);
          setLoadError(
            res?.validationError
              ? `Stored page:programmes failed validation: ${res.validationError}`
              : 'No page:programmes record exists in PostgreSQL settings. Run backend/prisma/seed-listing-pages.js.'
          );
        } else {
          setForm(res.config);
        }
      } catch (err) {
        if (active) {
          setForm(null);
          setLoadError(err.message || 'Could not load Programmes page configuration.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function updateArrayItem(arrayKey, idx, patch) {
    setForm((prev) => ({
      ...prev,
      [arrayKey]: (prev[arrayKey] || []).map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  }

  function addArrayItem(arrayKey, template) {
    setForm((prev) => ({
      ...prev,
      [arrayKey]: [...(prev[arrayKey] || []), template],
    }));
  }

  function removeArrayItem(arrayKey, idx) {
    setForm((prev) => ({
      ...prev,
      [arrayKey]: (prev[arrayKey] || []).filter((_, i) => i !== idx),
    }));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    onNotice?.('');
    onError?.('');
    try {
      const res = await apiRequest('/admin/pages/programmes', {
        method: 'PUT',
        body: form,
      });
      if (res?.config) setForm(res.config);
      clearApiCache('/public/pages');
      onNotice?.('Saved Programmes page configuration. Changes are live on /programmes.');
    } catch (err) {
      onError?.(err.message || 'Could not save Programmes page configuration.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className={cms.panel}>Loading Programmes page configuration…</div>;
  }

  if (loadError || !form) {
    return (
      <div className={cms.panel}>
        <div className={cms.errorBox} role="alert">{loadError || 'Programmes page config is unavailable.'}</div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className={cms.stack}>
      <div className={cms.panel}>
        <div className={cms.rowBetween} style={{ marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', marginBottom: '2px' }}>
              Programmes Directory Page (`/programmes`)
            </h2>
            <p className={cms.muted} style={{ marginBottom: 0, fontSize: '0.84rem' }}>
              Every heading, banner, step card, quick filter chip, certificate band, and FAQ is stored in PostgreSQL and served dynamically.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={`${PUBLIC_WEB_URL}/programmes`}
              target="_blank"
              rel="noreferrer"
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <span>Open /programmes</span>
              <ArrowSquareOut size={14} />
            </a>
            <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}>
              {saving ? 'Saving…' : 'Save Page Content'}
            </button>
          </div>
        </div>

        {/* 1. Hero Banner */}
        <h3 style={{ fontSize: '0.98rem', marginBottom: '10px' }}>1. Hero Banner</h3>
        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="pg-hero-badge">Badge label</label>
            <input id="pg-hero-badge" type="text" value={form.heroBadge} onChange={(e) => setField('heroBadge', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-hero-meta">Top meta line</label>
            <input id="pg-hero-meta" type="text" value={form.heroMeta} onChange={(e) => setField('heroMeta', e.target.value)} />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-hero-title">Hero heading</label>
            <input id="pg-hero-title" type="text" value={form.heroTitle} onChange={(e) => setField('heroTitle', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-featured-course">Spotlight course (for live rating &amp; link)</label>
            <select
              id="pg-featured-course"
              value={form.featuredCourseSlug}
              onChange={(e) => setField('featuredCourseSlug', e.target.value)}
            >
              {courses.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.title} ({c.slug})
                </option>
              ))}
              {!courses.some((c) => c.slug === form.featuredCourseSlug) && (
                <option value={form.featuredCourseSlug}>{form.featuredCourseSlug}</option>
              )}
            </select>
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="pg-hero-lead">Hero subtitle</label>
            <textarea id="pg-hero-lead" rows={2} value={form.heroLead} onChange={(e) => setField('heroLead', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-hero-cta">Primary button label</label>
            <input id="pg-hero-cta" type="text" value={form.heroCtaLabel} onChange={(e) => setField('heroCtaLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-hero-refund">Refund note beside button</label>
            <input id="pg-hero-refund" type="text" value={form.heroRefundNote} onChange={(e) => setField('heroRefundNote', e.target.value)} />
          </div>
        </div>

        {/* 2. Right Hero Card */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>2. Right Spotlight Card</h3>
        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="pg-card-eyebrow">Eyebrow label</label>
            <input id="pg-card-eyebrow" type="text" value={form.heroCardEyebrow} onChange={(e) => setField('heroCardEyebrow', e.target.value)} />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-title">Card heading</label>
            <input id="pg-card-title" type="text" value={form.heroCardTitle} onChange={(e) => setField('heroCardTitle', e.target.value)} required />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="pg-card-body">Card body</label>
            <textarea id="pg-card-body" rows={2} value={form.heroCardBody} onChange={(e) => setField('heroCardBody', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-cta">Button label</label>
            <input id="pg-card-cta" type="text" value={form.heroCardCtaLabel} onChange={(e) => setField('heroCardCtaLabel', e.target.value)} required />
          </div>
        </div>

        {/* 3. Three-Stage Path */}
        <div className={cms.rowBetween} style={{ margin: '18px 0 10px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ fontSize: '0.98rem', margin: 0 }}>3. Step Cards Section</h3>
          <button
            type="button"
            className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            onClick={() =>
              addArrayItem('steps', {
                tag: `STEP 0${(form.steps?.length || 0) + 1}`,
                title: 'New stage title',
                description: 'Describe what learners build in this stage.',
                ctaLabel: 'Explore courses',
              })
            }
          >
            <Plus size={14} />
            <span>Add Step</span>
          </button>
        </div>
        <div className={cms.field}>
          <label htmlFor="pg-steps-heading">Section heading</label>
          <input id="pg-steps-heading" type="text" value={form.stepsHeading} onChange={(e) => setField('stepsHeading', e.target.value)} required />
        </div>
        <div className={cms.stack} style={{ gap: '10px' }}>
          {(form.steps || []).map((step, idx) => (
            <div
              key={`step-${idx}`}
              style={{
                border: '1px solid var(--color-outline-variant)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px',
                backgroundColor: 'var(--color-surface-low)',
              }}
            >
              <div className={cms.gridTwo}>
                <div className={cms.field}>
                  <label htmlFor={`pg-step-tag-${idx}`}>Tag</label>
                  <input id={`pg-step-tag-${idx}`} type="text" value={step.tag} onChange={(e) => updateArrayItem('steps', idx, { tag: e.target.value })} required />
                </div>
                <div className={cms.field}>
                  <label htmlFor={`pg-step-title-${idx}`}>Title</label>
                  <input id={`pg-step-title-${idx}`} type="text" value={step.title} onChange={(e) => updateArrayItem('steps', idx, { title: e.target.value })} required />
                </div>
                <div className={cms.field}>
                  <label htmlFor={`pg-step-desc-${idx}`}>Description</label>
                  <input id={`pg-step-desc-${idx}`} type="text" value={step.description} onChange={(e) => updateArrayItem('steps', idx, { description: e.target.value })} required />
                </div>
                <div className={cms.field}>
                  <label htmlFor={`pg-step-cta-${idx}`}>Link text</label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input id={`pg-step-cta-${idx}`} type="text" value={step.ctaLabel} onChange={(e) => updateArrayItem('steps', idx, { ctaLabel: e.target.value })} required />
                    <button type="button" className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`} onClick={() => removeArrayItem('steps', idx)} aria-label="Remove step">
                      <Trash size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* 4. Quick Focus Chips */}
        <div className={cms.rowBetween} style={{ margin: '18px 0 10px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ fontSize: '0.98rem', margin: 0 }}>4. Quick Focus Chips</h3>
          <button
            type="button"
            className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            onClick={() =>
              addArrayItem('quickTopics', {
                label: 'New Topic',
                meta: 'Short subtitle',
                filterType: 'category',
                filterValue: categories[0]?.slug || 'equity-foundations',
              })
            }
          >
            <Plus size={14} />
            <span>Add Chip</span>
          </button>
        </div>
        <div className={cms.field}>
          <label htmlFor="pg-topics-heading">Section heading</label>
          <input id="pg-topics-heading" type="text" value={form.topicsHeading} onChange={(e) => setField('topicsHeading', e.target.value)} required />
        </div>
        <div className={cms.stack} style={{ gap: '10px' }}>
          {(form.quickTopics || []).map((topic, idx) => (
            <div key={`topic-${idx}`} className={cms.quickChipRow}>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`pg-tp-lbl-${idx}`}>Label</label>
                <input id={`pg-tp-lbl-${idx}`} type="text" value={topic.label} onChange={(e) => updateArrayItem('quickTopics', idx, { label: e.target.value })} required />
              </div>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`pg-tp-meta-${idx}`}>Subtitle</label>
                <input id={`pg-tp-meta-${idx}`} type="text" value={topic.meta} onChange={(e) => updateArrayItem('quickTopics', idx, { meta: e.target.value })} required />
              </div>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`pg-tp-type-${idx}`}>Filter by</label>
                <select id={`pg-tp-type-${idx}`} value={topic.filterType} onChange={(e) => updateArrayItem('quickTopics', idx, { filterType: e.target.value })}>
                  <option value="category">Category</option>
                  <option value="style">Style</option>
                </select>
              </div>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`pg-tp-val-${idx}`}>Value</label>
                <input id={`pg-tp-val-${idx}`} type="text" value={topic.filterValue} onChange={(e) => updateArrayItem('quickTopics', idx, { filterValue: e.target.value })} required />
              </div>
              <button type="button" className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`} onClick={() => removeArrayItem('quickTopics', idx)} aria-label="Remove chip">
                <Trash size={14} />
              </button>
            </div>
          ))}
        </div>

        {/* 5. Catalogue Headings & Course Card Labels */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>5. Catalogue Headings &amp; Card Labels</h3>
        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="pg-cat-h">Catalogue heading</label>
            <input id="pg-cat-h" type="text" value={form.catalogHeading} onChange={(e) => setField('catalogHeading', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-cat-sub">Catalogue subheading</label>
            <input id="pg-cat-sub" type="text" value={form.catalogSubheading} onChange={(e) => setField('catalogSubheading', e.target.value)} />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-syl">Syllabus button label</label>
            <input id="pg-card-syl" type="text" value={form.cardViewSyllabusLabel} onChange={(e) => setField('cardViewSyllabusLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-open">Enrolled CTA label</label>
            <input id="pg-card-open" type="text" value={form.cardOpenPlayerLabel} onChange={(e) => setField('cardOpenPlayerLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-add">Add-to-bag button label</label>
            <input id="pg-card-add" type="text" value={form.cardAddToBagLabel} onChange={(e) => setField('cardAddToBagLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-inbag">In-bag button label</label>
            <input id="pg-card-inbag" type="text" value={form.cardInBagLabel} onChange={(e) => setField('cardInBagLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-catdef">Fallback category tag</label>
            <input id="pg-card-catdef" type="text" value={form.cardDefaultCategoryLabel} onChange={(e) => setField('cardDefaultCategoryLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-trk">Track badge prefix</label>
            <input id="pg-card-trk" type="text" value={form.cardTrackPrefix} onChange={(e) => setField('cardTrackPrefix', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-off">Official badge label</label>
            <input id="pg-card-off" type="text" value={form.cardOfficialBadge} onChange={(e) => setField('cardOfficialBadge', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-enrb">Enrolled badge label</label>
            <input id="pg-card-enrb" type="text" value={form.cardEnrolledBadge} onChange={(e) => setField('cardEnrolledBadge', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-freeb">Free badge label</label>
            <input id="pg-card-freeb" type="text" value={form.cardFreeBadge} onChange={(e) => setField('cardFreeBadge', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-card-freep">Free price text</label>
            <input id="pg-card-freep" type="text" value={form.cardFreePriceLabel} onChange={(e) => setField('cardFreePriceLabel', e.target.value)} required />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="pg-card-mod">Curriculum accordion suffix</label>
            <input id="pg-card-mod" type="text" value={form.cardModulesSuffix} onChange={(e) => setField('cardModulesSuffix', e.target.value)} required />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="pg-card-enrolled">Already-enrolled note on course cards</label>
            <input id="pg-card-enrolled" type="text" value={form.cardEnrolledNote} onChange={(e) => setField('cardEnrolledNote', e.target.value)} required />
          </div>

          <div className={cms.fullSpan}>
            <h3 style={{ fontSize: '0.98rem', margin: '12px 0 6px' }}>5b. Path View Labels &amp; Filter Controls</h3>
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-pl-back">Back to all paths label</label>
            <input id="pg-pl-back" type="text" value={form.pathLabels.backAllPathsLabel} onChange={(e) => setField('pathLabels', { ...form.pathLabels, backAllPathsLabel: e.target.value })} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-pl-short">Mobile back label</label>
            <input id="pg-pl-short" type="text" value={form.pathLabels.backAllPathsShortLabel} onChange={(e) => setField('pathLabels', { ...form.pathLabels, backAllPathsShortLabel: e.target.value })} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-pl-pfx">Path badge prefix</label>
            <input id="pg-pl-pfx" type="text" value={form.pathLabels.pathBadgePrefix} onChange={(e) => setField('pathLabels', { ...form.pathLabels, pathBadgePrefix: e.target.value })} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-pl-sw">Switch path heading</label>
            <input id="pg-pl-sw" type="text" value={form.pathLabels.switchPathHeading} onChange={(e) => setField('pathLabels', { ...form.pathLabels, switchPathHeading: e.target.value })} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-pl-free">Free starter CTA</label>
            <input id="pg-pl-free" type="text" value={form.pathLabels.freeStarterCtaLabel} onChange={(e) => setField('pathLabels', { ...form.pathLabels, freeStarterCtaLabel: e.target.value })} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-pl-flag">Flagship syllabus CTA</label>
            <input id="pg-pl-flag" type="text" value={form.pathLabels.flagshipCtaLabel} onChange={(e) => setField('pathLabels', { ...form.pathLabels, flagshipCtaLabel: e.target.value })} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-fl-hd">Filter sidebar heading</label>
            <input id="pg-fl-hd" type="text" value={form.filters.heading} onChange={(e) => setField('filters', { ...form.filters, heading: e.target.value })} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-fl-srch">Desktop search placeholder</label>
            <input id="pg-fl-srch" type="text" value={form.filters.searchPlaceholder} onChange={(e) => setField('filters', { ...form.filters, searchPlaceholder: e.target.value })} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-fl-msrch">Mobile search placeholder</label>
            <input id="pg-fl-msrch" type="text" value={form.filters.mobileSearchPlaceholder} onChange={(e) => setField('filters', { ...form.filters, mobileSearchPlaceholder: e.target.value })} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-fl-allp">All paths chip label</label>
            <input id="pg-fl-allp" type="text" value={form.filters.allPathsLabel} onChange={(e) => setField('filters', { ...form.filters, allPathsLabel: e.target.value })} required />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="pg-fl-emp">Empty filter state text</label>
            <input id="pg-fl-emp" type="text" value={form.filters.emptyAllText} onChange={(e) => setField('filters', { ...form.filters, emptyAllText: e.target.value })} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-cert-h">Certificate band heading</label>
            <input id="pg-cert-h" type="text" value={form.certHeading} onChange={(e) => setField('certHeading', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-cert-cta">Certificate CTA label</label>
            <input id="pg-cert-cta" type="text" value={form.certCtaLabel} onChange={(e) => setField('certCtaLabel', e.target.value)} required />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="pg-cert-body">Certificate band body</label>
            <textarea id="pg-cert-body" rows={2} value={form.certBody} onChange={(e) => setField('certBody', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-cc-brand">Specimen brand</label>
            <input id="pg-cc-brand" type="text" value={form.certCardBrand} onChange={(e) => setField('certCardBrand', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-cc-badge">Specimen badge</label>
            <input id="pg-cc-badge" type="text" value={form.certCardBadge} onChange={(e) => setField('certCardBadge', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-cc-title">Specimen title</label>
            <input id="pg-cc-title" type="text" value={form.certCardTitle} onChange={(e) => setField('certCardTitle', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="pg-cc-meta">Specimen meta line</label>
            <input id="pg-cc-meta" type="text" value={form.certCardMeta} onChange={(e) => setField('certCardMeta', e.target.value)} required />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="pg-cc-disc">Specimen disclaimer</label>
            <input id="pg-cc-disc" type="text" value={form.certCardDisclaimer} onChange={(e) => setField('certCardDisclaimer', e.target.value)} required />
          </div>
        </div>

        {/* 6. FAQs */}
        <div className={cms.rowBetween} style={{ margin: '18px 0 10px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ fontSize: '0.98rem', margin: 0 }}>6. Frequently Asked Questions</h3>
          <button
            type="button"
            className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            onClick={() =>
              addArrayItem('faqs', {
                q: 'New question?',
                a: 'Answer shown when learners expand this FAQ row.',
              })
            }
          >
            <Plus size={14} />
            <span>Add FAQ</span>
          </button>
        </div>
        <div className={cms.field}>
          <label htmlFor="pg-faq-h">FAQ heading</label>
          <input id="pg-faq-h" type="text" value={form.faqHeading} onChange={(e) => setField('faqHeading', e.target.value)} required />
        </div>
        <div className={cms.stack} style={{ gap: '10px' }}>
          {(form.faqs || []).map((faq, idx) => (
            <div
              key={`faq-${idx}`}
              style={{
                border: '1px solid var(--color-outline-variant)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px',
                backgroundColor: 'var(--color-surface-low)',
              }}
            >
              <div className={cms.field}>
                <label htmlFor={`pg-faq-q-${idx}`}>Question</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input id={`pg-faq-q-${idx}`} type="text" value={faq.q} onChange={(e) => updateArrayItem('faqs', idx, { q: e.target.value })} required />
                  <button type="button" className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`} onClick={() => removeArrayItem('faqs', idx)} aria-label="Remove FAQ">
                    <Trash size={14} />
                  </button>
                </div>
              </div>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`pg-faq-a-${idx}`}>Answer</label>
                <textarea id={`pg-faq-a-${idx}`} rows={2} value={faq.a} onChange={(e) => updateArrayItem('faqs', idx, { a: e.target.value })} required />
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
          <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary}`}>
            {saving ? 'Saving…' : 'Save Page Content'}
          </button>
        </div>
      </div>
    </form>
  );
}
