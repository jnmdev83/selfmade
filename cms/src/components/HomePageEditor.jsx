'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowSquareOut, Plus, Trash } from '@phosphor-icons/react';
import { apiRequest, clearApiCache } from '../lib/api-client';
import cms from '../styles/cms.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';

/**
 * Full visual CMS editor for `page:home` stored in PostgreSQL `settings`.
 * Never substitutes hardcoded fallback content if the DB row is missing or invalid.
 */
export default function HomePageEditor({ onNotice, onError }) {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiRequest('/admin/pages/home', { fresh: true });
      if (!res?.exists || !res?.config) {
        setForm(null);
        setLoadError(
          res?.validationError
            ? `Stored page:home config failed validation: ${res.validationError}`
            : 'No page:home record exists in PostgreSQL settings yet. Run backend/prisma/seed-home-and-site.js to initialize it.'
        );
      } else {
        setForm(res.config);
      }
    } catch (err) {
      setForm(null);
      setLoadError(err.message || 'Could not load homepage configuration from PostgreSQL.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  function setSectionField(sectionKey, fieldKey, value) {
    setForm((prev) => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        [fieldKey]: value,
      },
    }));
  }

  function updateListItem(sectionKey, listKey, idx, patch) {
    setForm((prev) => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        [listKey]: prev[sectionKey][listKey].map((item, i) =>
          i === idx ? { ...item, ...patch } : item
        ),
      },
    }));
  }

  function updateStringListItem(sectionKey, listKey, idx, value) {
    setForm((prev) => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        [listKey]: prev[sectionKey][listKey].map((item, i) => (i === idx ? value : item)),
      },
    }));
  }

  function addListItem(sectionKey, listKey, template) {
    setForm((prev) => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        [listKey]: [...prev[sectionKey][listKey], template],
      },
    }));
  }

  function removeListItem(sectionKey, listKey, idx) {
    setForm((prev) => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        [listKey]: prev[sectionKey][listKey].filter((_, i) => i !== idx),
      },
    }));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    onNotice?.('');
    onError?.('');
    try {
      const payload = {
        ...form,
        heroChart: {
          ...form.heroChart,
          replayDaysAgo: Number(form.heroChart.replayDaysAgo),
          startPrice: Number(form.heroChart.startPrice),
          seed: Number(form.heroChart.seed),
          barStepSec: Number(form.heroChart.barStepSec),
          sessionBars: Number(form.heroChart.sessionBars),
        },
        ...(form.testimonialsSection
          ? {
              testimonialsSection: {
                ...form.testimonialsSection,
                items: (form.testimonialsSection.items || []).map((item) => ({
                  ...item,
                  rating: Number(item.rating || 5),
                })),
              },
            }
          : {}),
        ...(form.journalCompareSection
          ? {
              journalCompareSection: {
                ...form.journalCompareSection,
                impulse: {
                  ...form.journalCompareSection.impulse,
                  score: Number(form.journalCompareSection.impulse?.score || 0),
                },
                reviewed: {
                  ...form.journalCompareSection.reviewed,
                  score: Number(form.journalCompareSection.reviewed?.score || 0),
                },
              },
            }
          : {}),
      };
      const res = await apiRequest('/admin/pages/home', {
        method: 'PUT',
        body: payload,
      });
      if (res?.config) setForm(res.config);
      clearApiCache('/public/pages/home');
      onNotice?.('Saved homepage configuration (page:home). Refresh / to see live changes.');
    } catch (err) {
      onError?.(err.message || 'Could not save homepage configuration.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className={cms.panel}>Loading homepage configuration from PostgreSQL…</div>;
  }

  if (loadError || !form) {
    return (
      <div className={cms.panel}>
        <div className={cms.errorBox} role="alert" style={{ marginBottom: '12px' }}>
          {loadError || 'Homepage configuration is unavailable.'}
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
              Home Page (/) — Strict PostgreSQL CMS
            </h2>
            <p className={cms.muted} style={{ marginBottom: 0, fontSize: '0.84rem' }}>
              Every hero element, chart parameter, audience card, step, journal item, FAQ, disclosure, and CTA is loaded live from page:home with zero hardcoded fallbacks.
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
              {saving ? 'Saving…' : 'Save Home Page'}
            </button>
          </div>
        </div>

        {/* 1. Hero Banner */}
        <h3 style={{ fontSize: '0.98rem', marginBottom: '10px' }}>1. Hero Banner</h3>
        <div className={cms.gridTwo}>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="hm-hero-h1">Headline</label>
            <input
              id="hm-hero-h1"
              type="text"
              value={form.hero.headline}
              onChange={(e) => setSectionField('hero', 'headline', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-hero-bg">Background image URL</label>
            <input
              id="hm-hero-bg"
              type="text"
              value={form.hero.backgroundImageUrl}
              onChange={(e) => setSectionField('hero', 'backgroundImageUrl', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-hero-alt">Background image alt text</label>
            <input
              id="hm-hero-alt"
              type="text"
              value={form.hero.backgroundImageAlt}
              onChange={(e) => setSectionField('hero', 'backgroundImageAlt', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-hero-c1l">Primary CTA label</label>
            <input
              id="hm-hero-c1l"
              type="text"
              value={form.hero.primaryCtaLabel}
              onChange={(e) => setSectionField('hero', 'primaryCtaLabel', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-hero-c1h">Primary CTA link</label>
            <input
              id="hm-hero-c1h"
              type="text"
              value={form.hero.primaryCtaHref}
              onChange={(e) => setSectionField('hero', 'primaryCtaHref', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-hero-c2l">Secondary CTA label</label>
            <input
              id="hm-hero-c2l"
              type="text"
              value={form.hero.secondaryCtaLabel}
              onChange={(e) => setSectionField('hero', 'secondaryCtaLabel', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-hero-c2h">Secondary CTA link</label>
            <input
              id="hm-hero-c2h"
              type="text"
              value={form.hero.secondaryCtaHref}
              onChange={(e) => setSectionField('hero', 'secondaryCtaHref', e.target.value)}
              required
            />
          </div>
        </div>

        {/* 2. Hero Replay Chart */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>2. Hero Historical Replay Chart</h3>
        <div className={cms.gridThree}>
          <div className={cms.field}>
            <label htmlFor="hm-ch-sym">Symbol</label>
            <input
              id="hm-ch-sym"
              type="text"
              value={form.heroChart.symbol}
              onChange={(e) => setSectionField('heroChart', 'symbol', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ch-tf">Timeframe label</label>
            <input
              id="hm-ch-tf"
              type="text"
              value={form.heroChart.timeframeLabel}
              onChange={(e) => setSectionField('heroChart', 'timeframeLabel', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ch-badge">Replay badge prefix</label>
            <input
              id="hm-ch-badge"
              type="text"
              value={form.heroChart.replayBadgePrefix}
              onChange={(e) => setSectionField('heroChart', 'replayBadgePrefix', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ch-days">Replay days ago (min 30)</label>
            <input
              id="hm-ch-days"
              type="number"
              min={30}
              max={3650}
              value={form.heroChart.replayDaysAgo}
              onChange={(e) => setSectionField('heroChart', 'replayDaysAgo', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ch-price">Start price</label>
            <input
              id="hm-ch-price"
              type="number"
              min={1}
              step="any"
              value={form.heroChart.startPrice}
              onChange={(e) => setSectionField('heroChart', 'startPrice', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ch-seed">Random seed</label>
            <input
              id="hm-ch-seed"
              type="number"
              min={1}
              value={form.heroChart.seed}
              onChange={(e) => setSectionField('heroChart', 'seed', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ch-step">Bar step (sec)</label>
            <input
              id="hm-ch-step"
              type="number"
              min={60}
              value={form.heroChart.barStepSec}
              onChange={(e) => setSectionField('heroChart', 'barStepSec', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ch-bars">Session bars</label>
            <input
              id="hm-ch-bars"
              type="number"
              min={10}
              max={240}
              value={form.heroChart.sessionBars}
              onChange={(e) => setSectionField('heroChart', 'sessionBars', e.target.value)}
              required
            />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ch-aria">ARIA label</label>
            <input
              id="hm-ch-aria"
              type="text"
              value={form.heroChart.ariaLabel}
              onChange={(e) => setSectionField('heroChart', 'ariaLabel', e.target.value)}
              required
            />
          </div>
        </div>

        {/* 4. Learning Paths Section Labels */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>4. Learning Paths Section Copy &amp; Labels</h3>
        <div className={cms.gridThree}>
          <div className={cms.field}>
            <label htmlFor="hm-tr-eye">Eyebrow</label>
            <input id="hm-tr-eye" type="text" value={form.tracksSection.eyebrow} onChange={(e) => setSectionField('tracksSection', 'eyebrow', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-h">Heading</label>
            <input id="hm-tr-h" type="text" value={form.tracksSection.heading} onChange={(e) => setSectionField('tracksSection', 'heading', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-car">Mobile carousel label</label>
            <input id="hm-tr-car" type="text" value={form.tracksSection.carouselLabel} onChange={(e) => setSectionField('tracksSection', 'carouselLabel', e.target.value)} required />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="hm-tr-sub">Subheading</label>
            <input id="hm-tr-sub" type="text" value={form.tracksSection.subheading} onChange={(e) => setSectionField('tracksSection', 'subheading', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-all">Browse all label</label>
            <input id="hm-tr-all" type="text" value={form.tracksSection.browseAllLabel} onChange={(e) => setSectionField('tracksSection', 'browseAllLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-href">Browse all href</label>
            <input id="hm-tr-href" type="text" value={form.tracksSection.browseAllHref} onChange={(e) => setSectionField('tracksSection', 'browseAllHref', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-pfx">Badge prefix (e.g. PATH)</label>
            <input id="hm-tr-pfx" type="text" value={form.tracksSection.pathBadgePrefix} onChange={(e) => setSectionField('tracksSection', 'pathBadgePrefix', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-exp">Explore button label</label>
            <input id="hm-tr-exp" type="text" value={form.tracksSection.explorePathLabel} onChange={(e) => setSectionField('tracksSection', 'explorePathLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-soon">Coming soon pill</label>
            <input id="hm-tr-soon" type="text" value={form.tracksSection.comingSoonLabel} onChange={(e) => setSectionField('tracksSection', 'comingSoonLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-enr">Enrolled pill suffix</label>
            <input id="hm-tr-enr" type="text" value={form.tracksSection.enrolledPillSuffix} onChange={(e) => setSectionField('tracksSection', 'enrolledPillSuffix', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-emp">Empty search prefix</label>
            <input id="hm-tr-emp" type="text" value={form.tracksSection.emptySearchPrefix} onChange={(e) => setSectionField('tracksSection', 'emptySearchPrefix', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-ect">Empty search CTA prefix</label>
            <input id="hm-tr-ect" type="text" value={form.tracksSection.emptySearchCtaPrefix} onChange={(e) => setSectionField('tracksSection', 'emptySearchCtaPrefix', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-tr-load">Loading ARIA label</label>
            <input id="hm-tr-load" type="text" value={form.tracksSection.loadingAriaLabel} onChange={(e) => setSectionField('tracksSection', 'loadingAriaLabel', e.target.value)} required />
          </div>
        </div>

        {/* 5. How It Works */}
        <div className={cms.rowBetween} style={{ margin: '18px 0 10px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ fontSize: '0.98rem', margin: 0 }}>5. How It Works Steps</h3>
          <button
            type="button"
            className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            onClick={() =>
              addListItem('howSection', 'steps', {
                number: String(form.howSection.steps.length + 1).padStart(2, '0'),
                iconKey: 'book',
                title: 'New step',
                description: 'Explain this practice step.',
              })
            }
          >
            <Plus size={14} />
            <span>Add Step</span>
          </button>
        </div>
        <div className={cms.gridThree}>
          <div className={cms.field}>
            <label htmlFor="hm-hw-eye">Eyebrow</label>
            <input id="hm-hw-eye" type="text" value={form.howSection.eyebrow} onChange={(e) => setSectionField('howSection', 'eyebrow', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-hw-h">Heading</label>
            <input id="hm-hw-h" type="text" value={form.howSection.heading} onChange={(e) => setSectionField('howSection', 'heading', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-hw-car">Carousel label</label>
            <input id="hm-hw-car" type="text" value={form.howSection.carouselLabel} onChange={(e) => setSectionField('howSection', 'carouselLabel', e.target.value)} required />
          </div>
        </div>
        <div className={cms.stack} style={{ gap: '10px', marginTop: '8px' }}>
          {form.howSection.steps.map((step, idx) => (
            <div key={`step-${idx}`} className={cms.listEditorCard}>
              <div className={cms.gridThree}>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor={`hm-st-n-${idx}`}>Number</label>
                  <input id={`hm-st-n-${idx}`} type="text" value={step.number} onChange={(e) => updateListItem('howSection', 'steps', idx, { number: e.target.value })} required />
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor={`hm-st-ic-${idx}`}>Icon</label>
                  <select id={`hm-st-ic-${idx}`} value={step.iconKey} onChange={(e) => updateListItem('howSection', 'steps', idx, { iconKey: e.target.value })}>
                    <option value="book">Book / Lesson</option>
                    <option value="chart">Line chart / Trade</option>
                    <option value="journal">Journal / Notes</option>
                    <option value="repeat">Repeat / Discipline</option>
                  </select>
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor={`hm-st-t-${idx}`}>Title</label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input id={`hm-st-t-${idx}`} type="text" value={step.title} onChange={(e) => updateListItem('howSection', 'steps', idx, { title: e.target.value })} required />
                    {form.howSection.steps.length > 1 && (
                      <button type="button" className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`} onClick={() => removeListItem('howSection', 'steps', idx)} aria-label="Remove step">
                        <Trash size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`hm-st-d-${idx}`}>Description</label>
                <input id={`hm-st-d-${idx}`} type="text" value={step.description} onChange={(e) => updateListItem('howSection', 'steps', idx, { description: e.target.value })} required />
              </div>
            </div>
          ))}
        </div>

        {/* 6. Trade Journal Feature */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>6. Trade Journal Feature</h3>
        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="hm-jn-eye">Eyebrow</label>
            <input id="hm-jn-eye" type="text" value={form.journalSection.eyebrow} onChange={(e) => setSectionField('journalSection', 'eyebrow', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-jn-h">Heading</label>
            <input id="hm-jn-h" type="text" value={form.journalSection.heading} onChange={(e) => setSectionField('journalSection', 'heading', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-jn-img">Image URL</label>
            <input id="hm-jn-img" type="text" value={form.journalSection.imageUrl} onChange={(e) => setSectionField('journalSection', 'imageUrl', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-jn-alt">Image alt text</label>
            <input id="hm-jn-alt" type="text" value={form.journalSection.imageAlt} onChange={(e) => setSectionField('journalSection', 'imageAlt', e.target.value)} required />
          </div>
          <div className={`${cms.field} ${cms.fullSpan}`}>
            <label htmlFor="hm-jn-sub">Subheading</label>
            <textarea id="hm-jn-sub" rows={2} value={form.journalSection.subheading} onChange={(e) => setSectionField('journalSection', 'subheading', e.target.value)} required />
          </div>
        </div>
        <div className={cms.listEditorCard}>
          <div className={cms.listEditorHead}>
            <span className={cms.listEditorTitle}>Checklist bullets</span>
            <button
              type="button"
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
              onClick={() => addListItem('journalSection', 'checklist', 'New journal habit')}
            >
              <Plus size={14} />
              <span>Add Bullet</span>
            </button>
          </div>
          {form.journalSection.checklist.map((item, idx) => (
            <div key={`chk-${idx}`} className={cms.listEditorRow}>
              <span className={cms.listEditorNum}>{idx + 1}</span>
              <input
                type="text"
                value={item}
                onChange={(e) => updateStringListItem('journalSection', 'checklist', idx, e.target.value)}
                required
              />
              {form.journalSection.checklist.length > 1 && (
                <button
                  type="button"
                  className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                  onClick={() => removeListItem('journalSection', 'checklist', idx)}
                  aria-label="Remove bullet"
                >
                  <Trash size={14} />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* 7. FAQ Section */}
        <div className={cms.rowBetween} style={{ margin: '18px 0 10px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ fontSize: '0.98rem', margin: 0 }}>7. Homepage FAQ</h3>
          <button
            type="button"
            className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            onClick={() =>
              addListItem('faqSection', 'items', {
                q: 'New question?',
                a: 'Answer shown when learners expand this item.',
              })
            }
          >
            <Plus size={14} />
            <span>Add FAQ</span>
          </button>
        </div>
        <div className={cms.gridThree}>
          <div className={cms.field}>
            <label htmlFor="hm-fq-eye">Eyebrow</label>
            <input id="hm-fq-eye" type="text" value={form.faqSection.eyebrow} onChange={(e) => setSectionField('faqSection', 'eyebrow', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-fq-h">Heading</label>
            <input id="hm-fq-h" type="text" value={form.faqSection.heading} onChange={(e) => setSectionField('faqSection', 'heading', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-fq-pfx">Subheading prefix</label>
            <input id="hm-fq-pfx" type="text" value={form.faqSection.subheadingPrefix} onChange={(e) => setSectionField('faqSection', 'subheadingPrefix', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-fq-cl">Contact link label</label>
            <input id="hm-fq-cl" type="text" value={form.faqSection.contactLinkLabel} onChange={(e) => setSectionField('faqSection', 'contactLinkLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-fq-ch">Contact link href</label>
            <input id="hm-fq-ch" type="text" value={form.faqSection.contactLinkHref} onChange={(e) => setSectionField('faqSection', 'contactLinkHref', e.target.value)} required />
          </div>
        </div>
        <div className={cms.stack} style={{ gap: '10px', marginTop: '8px' }}>
          {form.faqSection.items.map((faq, idx) => (
            <div key={`faq-${idx}`} className={cms.listEditorCard}>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`hm-fq-q-${idx}`}>Question {idx + 1}</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input id={`hm-fq-q-${idx}`} type="text" value={faq.q} onChange={(e) => updateListItem('faqSection', 'items', idx, { q: e.target.value })} required />
                  {form.faqSection.items.length > 1 && (
                    <button type="button" className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`} onClick={() => removeListItem('faqSection', 'items', idx)} aria-label="Remove FAQ">
                      <Trash size={14} />
                    </button>
                  )}
                </div>
              </div>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`hm-fq-a-${idx}`}>Answer</label>
                <textarea id={`hm-fq-a-${idx}`} rows={2} value={faq.a} onChange={(e) => updateListItem('faqSection', 'items', idx, { a: e.target.value })} required />
              </div>
            </div>
          ))}
        </div>

        {/* 8. Risk Disclosure */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>8. Risk Disclosure Box</h3>
        <div className={cms.field}>
          <label htmlFor="hm-rk-t">Title</label>
          <input id="hm-rk-t" type="text" value={form.riskSection.title} onChange={(e) => setSectionField('riskSection', 'title', e.target.value)} required />
        </div>
        <div className={cms.listEditorCard}>
          <div className={cms.listEditorHead}>
            <span className={cms.listEditorTitle}>Disclosure paragraphs</span>
            <button
              type="button"
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
              onClick={() => addListItem('riskSection', 'paragraphs', 'Add educational disclaimer text.')}
            >
              <Plus size={14} />
              <span>Add Paragraph</span>
            </button>
          </div>
          {form.riskSection.paragraphs.map((para, idx) => (
            <div key={`rk-p-${idx}`} className={cms.listEditorRow}>
              <span className={cms.listEditorNum}>{idx + 1}</span>
              <textarea
                rows={2}
                value={para}
                onChange={(e) => updateStringListItem('riskSection', 'paragraphs', idx, e.target.value)}
                required
              />
              {form.riskSection.paragraphs.length > 1 && (
                <button
                  type="button"
                  className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                  onClick={() => removeListItem('riskSection', 'paragraphs', idx)}
                  aria-label="Remove paragraph"
                >
                  <Trash size={14} />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* 9. Bottom CTA Banner */}
        <h3 style={{ fontSize: '0.98rem', margin: '18px 0 10px' }}>9. Bottom CTA Banner</h3>
        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="hm-ct-h">Heading</label>
            <input id="hm-ct-h" type="text" value={form.ctaSection.heading} onChange={(e) => setSectionField('ctaSection', 'heading', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ct-s">Subheading</label>
            <input id="hm-ct-s" type="text" value={form.ctaSection.subheading} onChange={(e) => setSectionField('ctaSection', 'subheading', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ct-bl">Button label</label>
            <input id="hm-ct-bl" type="text" value={form.ctaSection.buttonLabel} onChange={(e) => setSectionField('ctaSection', 'buttonLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-ct-bh">Button link</label>
            <input id="hm-ct-bh" type="text" value={form.ctaSection.buttonHref} onChange={(e) => setSectionField('ctaSection', 'buttonHref', e.target.value)} required />
          </div>
        </div>

        {/* 10. Learner Testimonials Carousel */}
        {form.testimonialsSection && (
          <>
            <div className={cms.rowBetween} style={{ margin: '18px 0 10px', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ fontSize: '0.98rem', margin: 0 }}>10. Learner Testimonials Carousel</h3>
              <button
                type="button"
                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                onClick={() =>
                  addListItem('testimonialsSection', 'items', {
                    id: `quote-${Date.now()}`,
                    rating: 5,
                    quote: 'Share how structured practice and honest review changed your approach.',
                    authorName: 'Learner Name',
                    authorMeta: 'Track Learner, City',
                    tone: 'sand',
                  })
                }
              >
                <Plus size={14} />
                <span>Add Quote</span>
              </button>
            </div>
            <div className={cms.gridTwo}>
              <div className={cms.field}>
                <label htmlFor="hm-tm-eye">Eyebrow</label>
                <input
                  id="hm-tm-eye"
                  type="text"
                  value={form.testimonialsSection.eyebrow}
                  onChange={(e) => setSectionField('testimonialsSection', 'eyebrow', e.target.value)}
                  required
                />
              </div>
              <div className={cms.field}>
                <label htmlFor="hm-tm-car">Carousel ARIA label</label>
                <input
                  id="hm-tm-car"
                  type="text"
                  value={form.testimonialsSection.carouselLabel}
                  onChange={(e) => setSectionField('testimonialsSection', 'carouselLabel', e.target.value)}
                  required
                />
              </div>
              <div className={cms.field}>
                <label htmlFor="hm-tm-hp">Heading (dark)</label>
                <input
                  id="hm-tm-hp"
                  type="text"
                  value={form.testimonialsSection.headingPrimary}
                  onChange={(e) => setSectionField('testimonialsSection', 'headingPrimary', e.target.value)}
                  required
                />
              </div>
              <div className={cms.field}>
                <label htmlFor="hm-tm-hm">Heading (muted accent)</label>
                <input
                  id="hm-tm-hm"
                  type="text"
                  value={form.testimonialsSection.headingMuted}
                  onChange={(e) => setSectionField('testimonialsSection', 'headingMuted', e.target.value)}
                  required
                />
              </div>
            </div>
            <div className={cms.stack} style={{ gap: '10px', marginTop: '8px' }}>
              {form.testimonialsSection.items.map((item, idx) => (
                <div key={item.id || idx} className={cms.listEditorCard}>
                  <div className={cms.listEditorHead}>
                    <span className={cms.listEditorTitle}>
                      Quote {idx + 1}: {item.authorName}
                    </span>
                    {form.testimonialsSection.items.length > 1 && (
                      <button
                        type="button"
                        className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                        onClick={() => removeListItem('testimonialsSection', 'items', idx)}
                        aria-label={`Remove quote ${idx + 1}`}
                      >
                        <Trash size={14} />
                      </button>
                    )}
                  </div>
                  <div className={cms.gridThree}>
                    <div className={cms.field} style={{ marginBottom: 0 }}>
                      <label htmlFor={`hm-tm-an-${idx}`}>Author name</label>
                      <input
                        id={`hm-tm-an-${idx}`}
                        type="text"
                        value={item.authorName}
                        onChange={(e) =>
                          updateListItem('testimonialsSection', 'items', idx, { authorName: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div className={cms.field} style={{ marginBottom: 0 }}>
                      <label htmlFor={`hm-tm-am-${idx}`}>Role &amp; city</label>
                      <input
                        id={`hm-tm-am-${idx}`}
                        type="text"
                        value={item.authorMeta}
                        onChange={(e) =>
                          updateListItem('testimonialsSection', 'items', idx, { authorMeta: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div className={cms.field} style={{ marginBottom: 0 }}>
                        <label htmlFor={`hm-tm-rt-${idx}`}>Stars</label>
                        <select
                          id={`hm-tm-rt-${idx}`}
                          value={String(item.rating || 5)}
                          onChange={(e) =>
                            updateListItem('testimonialsSection', 'items', idx, {
                              rating: Number(e.target.value),
                            })
                          }
                        >
                          <option value="5">5</option>
                          <option value="4">4</option>
                          <option value="3">3</option>
                          <option value="2">2</option>
                          <option value="1">1</option>
                        </select>
                      </div>
                      <div className={cms.field} style={{ marginBottom: 0 }}>
                        <label htmlFor={`hm-tm-tn-${idx}`}>Card tint</label>
                        <select
                          id={`hm-tm-tn-${idx}`}
                          value={item.tone || 'sand'}
                          onChange={(e) =>
                            updateListItem('testimonialsSection', 'items', idx, { tone: e.target.value })
                          }
                        >
                          <option value="sand">Warm Sand</option>
                          <option value="blush">Soft Blush</option>
                          <option value="ivory">Ivory</option>
                          <option value="sage">Mist Sage</option>
                        </select>
                      </div>
                    </div>
                  </div>
                  <div className={cms.field} style={{ marginBottom: 0 }}>
                    <label htmlFor={`hm-tm-q-${idx}`}>Quote (process-focused, no profit claims)</label>
                    <textarea
                      id={`hm-tm-q-${idx}`}
                      rows={2}
                      value={item.quote}
                      onChange={(e) =>
                        updateListItem('testimonialsSection', 'items', idx, { quote: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* 11. Flowing Highlights & Topics Ribbon */}
        {form.marqueeSection && (
          <>
            <h3 style={{ fontSize: '0.98rem', margin: '20px 0 10px' }}>
              11. Flowing Highlights &amp; Topics Ribbon
            </h3>
            <div className={cms.field}>
              <label htmlFor="hm-mq-eye">Eyebrow label</label>
              <input
                id="hm-mq-eye"
                type="text"
                value={form.marqueeSection.eyebrow}
                onChange={(e) => setSectionField('marqueeSection', 'eyebrow', e.target.value)}
                required
              />
            </div>

            <div className={cms.listEditorCard} style={{ marginBottom: '12px' }}>
              <div className={cms.listEditorHead}>
                <span className={cms.listEditorTitle}>Row 1 — Highlights (flows left)</span>
                <button
                  type="button"
                  className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                  onClick={() =>
                    addListItem('marqueeSection', 'highlights', {
                      label: 'New Highlight',
                      iconKey: 'check',
                    })
                  }
                >
                  <Plus size={14} />
                  <span>Add Highlight</span>
                </button>
              </div>
              {form.marqueeSection.highlights.map((item, idx) => (
                <div
                  key={`mq-hl-${idx}`}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 160px auto',
                    gap: '8px',
                    alignItems: 'center',
                    marginTop: idx > 0 ? '8px' : 0,
                  }}
                >
                  <input
                    type="text"
                    value={item.label}
                    aria-label={`Highlight ${idx + 1} label`}
                    onChange={(e) =>
                      updateListItem('marqueeSection', 'highlights', idx, { label: e.target.value })
                    }
                    required
                  />
                  <select
                    value={item.iconKey || 'check'}
                    aria-label={`Highlight ${idx + 1} icon`}
                    onChange={(e) =>
                      updateListItem('marqueeSection', 'highlights', idx, { iconKey: e.target.value })
                    }
                  >
                    <option value="clock">Clock</option>
                    <option value="shield">Shield</option>
                    <option value="check">Check</option>
                    <option value="journal">Journal</option>
                    <option value="users">Mentors</option>
                    <option value="target">Target</option>
                    <option value="book">Book</option>
                    <option value="layers">Layers</option>
                    <option value="chart">Chart</option>
                    <option value="sparkles">Sparkle</option>
                  </select>
                  {form.marqueeSection.highlights.length > 3 && (
                    <button
                      type="button"
                      className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                      onClick={() => removeListItem('marqueeSection', 'highlights', idx)}
                      aria-label={`Remove highlight ${idx + 1}`}
                    >
                      <Trash size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className={cms.listEditorCard}>
              <div className={cms.listEditorHead}>
                <span className={cms.listEditorTitle}>Row 2 — Topics (flows right, clickable)</span>
                <button
                  type="button"
                  className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                  onClick={() =>
                    addListItem('marqueeSection', 'topics', {
                      label: 'New Topic',
                      href: '/programmes',
                    })
                  }
                >
                  <Plus size={14} />
                  <span>Add Topic</span>
                </button>
              </div>
              {form.marqueeSection.topics.map((item, idx) => (
                <div
                  key={`mq-tp-${idx}`}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr auto',
                    gap: '8px',
                    alignItems: 'center',
                    marginTop: idx > 0 ? '8px' : 0,
                  }}
                >
                  <input
                    type="text"
                    value={item.label}
                    aria-label={`Topic ${idx + 1} label`}
                    onChange={(e) =>
                      updateListItem('marqueeSection', 'topics', idx, { label: e.target.value })
                    }
                    required
                  />
                  <input
                    type="text"
                    value={item.href || ''}
                    placeholder="/programmes?q=..."
                    aria-label={`Topic ${idx + 1} link`}
                    onChange={(e) =>
                      updateListItem('marqueeSection', 'topics', idx, {
                        href: e.target.value || undefined,
                      })
                    }
                  />
                  {form.marqueeSection.topics.length > 3 && (
                    <button
                      type="button"
                      className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                      onClick={() => removeListItem('marqueeSection', 'topics', idx)}
                      aria-label={`Remove topic ${idx + 1}`}
                    >
                      <Trash size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {/* 12. Impulse vs Reviewed Trade Demo */}
        {form.journalCompareSection && (
          <>
            <h3 style={{ fontSize: '0.98rem', margin: '20px 0 10px' }}>
              12. Impulse vs. Reviewed Trade Demo
            </h3>
            <div className={cms.gridTwo}>
              <div className={cms.field}>
                <label htmlFor="hm-jc-eye">Eyebrow</label>
                <input
                  id="hm-jc-eye"
                  type="text"
                  value={form.journalCompareSection.eyebrow}
                  onChange={(e) => setSectionField('journalCompareSection', 'eyebrow', e.target.value)}
                  required
                />
              </div>
              <div className={cms.field}>
                <label htmlFor="hm-jc-tag">Sample tag (mono)</label>
                <input
                  id="hm-jc-tag"
                  type="text"
                  value={form.journalCompareSection.sampleTag}
                  onChange={(e) => setSectionField('journalCompareSection', 'sampleTag', e.target.value)}
                  required
                />
              </div>
              <div className={`${cms.field} ${cms.fullSpan}`}>
                <label htmlFor="hm-jc-h">Heading</label>
                <input
                  id="hm-jc-h"
                  type="text"
                  value={form.journalCompareSection.heading}
                  onChange={(e) => setSectionField('journalCompareSection', 'heading', e.target.value)}
                  required
                />
              </div>
              <div className={`${cms.field} ${cms.fullSpan}`}>
                <label htmlFor="hm-jc-sub">Subheading</label>
                <input
                  id="hm-jc-sub"
                  type="text"
                  value={form.journalCompareSection.subheading}
                  onChange={(e) => setSectionField('journalCompareSection', 'subheading', e.target.value)}
                  required
                />
              </div>
              <div className={`${cms.field} ${cms.fullSpan}`}>
                <label htmlFor="hm-jc-fn">Compliance footnote</label>
                <input
                  id="hm-jc-fn"
                  type="text"
                  value={form.journalCompareSection.footnote}
                  onChange={(e) => setSectionField('journalCompareSection', 'footnote', e.target.value)}
                  required
                />
              </div>
            </div>

            {['impulse', 'reviewed'].map((sideKey) => {
              const side = form.journalCompareSection[sideKey];
              if (!side) return null;
              const setSideField = (fieldKey, val) => {
                setForm((prev) => ({
                  ...prev,
                  journalCompareSection: {
                    ...prev.journalCompareSection,
                    [sideKey]: {
                      ...prev.journalCompareSection[sideKey],
                      [fieldKey]: val,
                    },
                  },
                }));
              };
              const updateSideRow = (idx, patch) => {
                setForm((prev) => ({
                  ...prev,
                  journalCompareSection: {
                    ...prev.journalCompareSection,
                    [sideKey]: {
                      ...prev.journalCompareSection[sideKey],
                      rows: prev.journalCompareSection[sideKey].rows.map((r, i) =>
                        i === idx ? { ...r, ...patch } : r
                      ),
                    },
                  },
                }));
              };
              return (
                <div key={sideKey} className={cms.listEditorCard} style={{ marginTop: '12px' }}>
                  <div className={cms.listEditorHead}>
                    <span className={cms.listEditorTitle}>
                      {sideKey === 'impulse' ? 'Tab A — Impulse Entry' : 'Tab B — Reviewed Entry'}
                    </span>
                  </div>
                  <div className={cms.gridTwo}>
                    <div className={cms.field} style={{ marginBottom: 0 }}>
                      <label htmlFor={`hm-jc-${sideKey}-tl`}>Tab label</label>
                      <input
                        id={`hm-jc-${sideKey}-tl`}
                        type="text"
                        value={side.tabLabel}
                        onChange={(e) => setSideField('tabLabel', e.target.value)}
                        required
                      />
                    </div>
                    <div className={cms.field} style={{ marginBottom: 0 }}>
                      <label htmlFor={`hm-jc-${sideKey}-bg`}>Badge</label>
                      <input
                        id={`hm-jc-${sideKey}-bg`}
                        type="text"
                        value={side.badgeLabel}
                        onChange={(e) => setSideField('badgeLabel', e.target.value)}
                        required
                      />
                    </div>
                    <div className={cms.field} style={{ marginBottom: 0 }}>
                      <label htmlFor={`hm-jc-${sideKey}-sc`}>Score (0–100)</label>
                      <input
                        id={`hm-jc-${sideKey}-sc`}
                        type="number"
                        min={0}
                        max={100}
                        value={side.score}
                        onChange={(e) => setSideField('score', e.target.value)}
                        required
                      />
                    </div>
                    <div className={cms.field} style={{ marginBottom: 0 }}>
                      <label htmlFor={`hm-jc-${sideKey}-vd`}>Verdict label</label>
                      <input
                        id={`hm-jc-${sideKey}-vd`}
                        type="text"
                        value={side.verdict}
                        onChange={(e) => setSideField('verdict', e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className={cms.stack} style={{ gap: '8px', marginTop: '10px' }}>
                    {side.rows.map((row, idx) => (
                      <div
                        key={`${sideKey}-r-${idx}`}
                        style={{ display: 'grid', gridTemplateColumns: '170px 1fr', gap: '8px' }}
                      >
                        <input
                          type="text"
                          value={row.label}
                          aria-label={`${sideKey} row ${idx + 1} label`}
                          onChange={(e) => updateSideRow(idx, { label: e.target.value })}
                          required
                        />
                        <input
                          type="text"
                          value={row.value}
                          aria-label={`${sideKey} row ${idx + 1} value`}
                          onChange={(e) => updateSideRow(idx, { value: e.target.value })}
                          required
                        />
                      </div>
                    ))}
                  </div>
                  <div className={cms.field} style={{ marginTop: '10px', marginBottom: 0 }}>
                    <label htmlFor={`hm-jc-${sideKey}-tk`}>Takeaway note</label>
                    <textarea
                      id={`hm-jc-${sideKey}-tk`}
                      rows={2}
                      value={side.takeaway}
                      onChange={(e) => setSideField('takeaway', e.target.value)}
                      required
                    />
                  </div>
                </div>
              );
            })}
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
          <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary}`}>
            {saving ? 'Saving…' : 'Save Home Page'}
          </button>
        </div>
      </div>
    </form>
  );
}
