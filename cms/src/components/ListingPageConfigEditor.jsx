'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowSquareOut, Plus, Trash } from '@phosphor-icons/react';
import { apiRequest, clearApiCache } from '../lib/api-client';
import cms from '../styles/cms.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';

/**
 * Schema-driven strict CMS editor for /educators, /mentorship, and /practice configs.
 * Zero hardcoded fallbacks — displays an honest error if the PostgreSQL row is missing.
 */
export default function ListingPageConfigEditor({
  pageKey,
  heading,
  description,
  publicPath,
  fieldGroups = [],
  onNotice,
  onError,
}) {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiRequest(`/admin/pages/${pageKey}`, { fresh: true });
      if (!res?.exists || !res?.config) {
        setForm(null);
        setLoadError(
          res?.validationError
            ? `Stored page:${pageKey} failed validation: ${res.validationError}`
            : `No page:${pageKey} record exists in PostgreSQL settings. Run backend/prisma/seed-listing-pages.js.`
        );
      } else {
        setForm(res.config);
      }
    } catch (err) {
      setForm(null);
      setLoadError(err.message || `Could not load page:${pageKey} from PostgreSQL.`);
    } finally {
      setLoading(false);
    }
  }, [pageKey]);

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
      const res = await apiRequest(`/admin/pages/${pageKey}`, {
        method: 'PUT',
        body: form,
      });
      if (res?.config) setForm(res.config);
      clearApiCache(`/public/pages/${pageKey}`);
      onNotice?.(`Saved ${heading}. Refresh ${publicPath} to see live changes.`);
    } catch (err) {
      onError?.(err.message || `Could not save ${heading}.`);
    } finally {
      setSaving(false);
    }
  }

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function updateOption(name, idx, patch) {
    setForm((prev) => ({
      ...prev,
      [name]: (prev[name] || []).map((opt, i) => (i === idx ? { ...opt, ...patch } : opt)),
    }));
  }

  function addOption(name) {
    setForm((prev) => ({
      ...prev,
      [name]: [...(prev[name] || []), { value: '', label: 'New option' }],
    }));
  }

  function removeOption(name, idx) {
    setForm((prev) => ({
      ...prev,
      [name]: (prev[name] || []).filter((_, i) => i !== idx),
    }));
  }

  if (loading) {
    return <div className={cms.panel}>Loading {heading} configuration from PostgreSQL…</div>;
  }

  if (loadError || !form) {
    return (
      <div className={cms.panel}>
        <div className={cms.errorBox} role="alert" style={{ marginBottom: '12px' }}>
          {loadError || 'Configuration unavailable.'}
        </div>
        <button type="button" onClick={loadConfig} className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}>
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
            <h2 style={{ fontSize: '1.15rem', marginBottom: '2px' }}>{heading}</h2>
            <p className={cms.muted} style={{ marginBottom: 0, fontSize: '0.84rem' }}>{description}</p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={`${PUBLIC_WEB_URL}${publicPath}`}
              target="_blank"
              rel="noreferrer"
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <span>Open {publicPath}</span>
              <ArrowSquareOut size={14} />
            </a>
            <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}>
              {saving ? 'Saving…' : 'Save Page Content'}
            </button>
          </div>
        </div>

        {fieldGroups.map((group) => (
          <div key={group.title} style={{ marginBottom: '18px' }}>
            <h3 style={{ fontSize: '0.98rem', marginBottom: '10px' }}>{group.title}</h3>
            <div className={group.cols === 3 ? cms.gridThree : cms.gridTwo}>
              {group.fields.map((field) => {
                const fid = `lp-${pageKey}-${field.key}`;
                if (field.type === 'options') {
                  const list = form[field.key] || [];
                  return (
                    <div key={field.key} className={`${cms.listEditorCard} ${cms.fullSpan}`}>
                      <div className={cms.listEditorHead}>
                        <span className={cms.listEditorTitle}>{field.label}</span>
                        <button
                          type="button"
                          className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                          onClick={() => addOption(field.key)}
                        >
                          <Plus size={14} />
                          <span>Add Option</span>
                        </button>
                      </div>
                      {list.map((opt, idx) => (
                        <div key={`${field.key}-${idx}`} className={cms.listEditorRowRubric} style={{ gridTemplateColumns: '28px 1fr 1fr auto' }}>
                          <span className={cms.listEditorNum}>{idx + 1}</span>
                          <input
                            type="text"
                            value={opt.value}
                            onChange={(e) => updateOption(field.key, idx, { value: e.target.value })}
                            placeholder="Value (empty = All)"
                            aria-label={`${field.label} value ${idx + 1}`}
                          />
                          <input
                            type="text"
                            value={opt.label}
                            onChange={(e) => updateOption(field.key, idx, { label: e.target.value })}
                            placeholder="Label"
                            aria-label={`${field.label} label ${idx + 1}`}
                            required
                          />
                          {list.length > 1 && (
                            <button
                              type="button"
                              className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                              onClick={() => removeOption(field.key, idx)}
                              aria-label="Remove option"
                            >
                              <Trash size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                }

                if (field.type === 'textarea') {
                  return (
                    <div key={field.key} className={`${cms.field} ${field.full ? cms.fullSpan : ''}`}>
                      <label htmlFor={fid}>{field.label}</label>
                      <textarea
                        id={fid}
                        rows={2}
                        value={form[field.key] ?? ''}
                        onChange={(e) => updateField(field.key, e.target.value)}
                        required
                      />
                    </div>
                  );
                }

                return (
                  <div key={field.key} className={`${cms.field} ${field.full ? cms.fullSpan : ''}`}>
                    <label htmlFor={fid}>{field.label}</label>
                    <input
                      id={fid}
                      type="text"
                      value={form[field.key] ?? ''}
                      onChange={(e) => updateField(field.key, e.target.value)}
                      required
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
          <button type="submit" disabled={saving} className={`${cms.btn} ${cms.btnPrimary}`}>
            {saving ? 'Saving…' : 'Save Page Content'}
          </button>
        </div>
      </div>
    </form>
  );
}
