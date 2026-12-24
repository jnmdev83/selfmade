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

        {/* 3. Who It's For */}
        <div className={cms.rowBetween} style={{ margin: '18px 0 10px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ fontSize: '0.98rem', margin: 0 }}>3. Who It&apos;s For Cards</h3>
          <button
            type="button"
            className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            onClick={() =>
              addListItem('whoSection', 'cards', {
                id: `card-${Date.now()}`,
                imageUrl: '/images/who-panel-1.jpg?v=2',
                imageAlt: 'Audience illustration',
                objectPositionMobile: 'center center',
                iconKey: 'graduation',
                iconColor: '#a83b54',
                title: 'New audience',
                description: 'Describe how this group uses Practice Desk.',
              })
            }
          >
            <Plus size={14} />
            <span>Add Card</span>
          </button>
        </div>
        <div className={cms.gridTwo}>
          <div className={cms.field}>
            <label htmlFor="hm-who-eye">Eyebrow</label>
            <input id="hm-who-eye" type="text" value={form.whoSection.eyebrow} onChange={(e) => setSectionField('whoSection', 'eyebrow', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-who-car">Mobile carousel label</label>
            <input id="hm-who-car" type="text" value={form.whoSection.carouselLabel} onChange={(e) => setSectionField('whoSection', 'carouselLabel', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-who-h">Heading</label>
            <input id="hm-who-h" type="text" value={form.whoSection.heading} onChange={(e) => setSectionField('whoSection', 'heading', e.target.value)} required />
          </div>
          <div className={cms.field}>
            <label htmlFor="hm-who-sub">Subheading</label>
            <input id="hm-who-sub" type="text" value={form.whoSection.subheading} onChange={(e) => setSectionField('whoSection', 'subheading', e.target.value)} required />
          </div>
        </div>
        <div className={cms.stack} style={{ gap: '10px', marginTop: '8px' }}>
          {form.whoSection.cards.map((card, idx) => (
            <div key={card.id || idx} className={cms.listEditorCard}>
              <div className={cms.listEditorHead}>
                <span className={cms.listEditorTitle}>Card {idx + 1}: {card.title}</span>
                {form.whoSection.cards.length > 1 && (
                  <button
                    type="button"
                    className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                    onClick={() => removeListItem('whoSection', 'cards', idx)}
                    aria-label="Remove audience card"
                  >
                    <Trash size={14} />
                  </button>
                )}
              </div>
              <div className={cms.gridThree}>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor={`hm-wc-t-${idx}`}>Title</label>
                  <input id={`hm-wc-t-${idx}`} type="text" value={card.title} onChange={(e) => updateListItem('whoSection', 'cards', idx, { title: e.target.value })} required />
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor={`hm-wc-ic-${idx}`}>Icon</label>
                  <select id={`hm-wc-ic-${idx}`} value={card.iconKey} onChange={(e) => updateListItem('whoSection', 'cards', idx, { iconKey: e.target.value })}>
                    <option value="graduation">Graduation cap</option>
                    <option value="briefcase">Briefcase</option>
                    <option value="trending">Trending chart</option>
                    <option value="users">Users / Advisers</option>
                  </select>
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor={`hm-wc-clr-${idx}`}>Icon color hex</label>
                  <input id={`hm-wc-clr-${idx}`} type="text" value={card.iconColor} onChange={(e) => updateListItem('whoSection', 'cards', idx, { iconColor: e.target.value })} required />
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor={`hm-wc-img-${idx}`}>Image URL</label>
                  <input id={`hm-wc-img-${idx}`} type="text" value={card.imageUrl} onChange={(e) => updateListItem('whoSection', 'cards', idx, { imageUrl: e.target.value })} required />
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor={`hm-wc-pos-${idx}`}>Mobile crop position</label>
                  <input id={`hm-wc-pos-${idx}`} type="text" value={card.objectPositionMobile} onChange={(e) => updateListItem('whoSection', 'cards', idx, { objectPositionMobile: e.target.value })} required />
                </div>
                <div className={cms.field} style={{ marginBottom: 0 }}>
                  <label htmlFor={`hm-wc-alt-${idx}`}>Image alt text</label>
                  <input id={`hm-wc-alt-${idx}`} type="text" value={card.imageAlt} onChange={(e) => updateListItem('whoSection', 'cards', idx, { imageAlt: e.target.value })} required />
                </div>
              </div>
              <div className={cms.field} style={{ marginBottom: 0 }}>
                <label htmlFor={`hm-wc-d-${idx}`}>Description</label>
                <input id={`hm-wc-d-${idx}`} type="text" value={card.description} onChange={(e) => updateListItem('whoSection', 'cards', idx, { description: e.target.value })} required />
              </div>
            </div>
          ))}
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

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
          <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary}`}>
            {saving ? 'Saving…' : 'Save Home Page'}
          </button>
        </div>
      </div>
    </form>
  );
}
