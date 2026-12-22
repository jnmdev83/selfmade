'use client';

import { Plus, Trash, ArrowsClockwise } from '@phosphor-icons/react';
import cms from '../../styles/cms.module.css';

export const DEFAULT_CMS_RUBRIC = [
  { key: 'trend', label: 'Trend reading', maxMarks: 20 },
  { key: 'setup', label: 'Setup quality', maxMarks: 20 },
  { key: 'entry', label: 'Entry timing', maxMarks: 20 },
  { key: 'risk', label: 'Risk and stop-loss', maxMarks: 20 },
  { key: 'exit', label: 'Exit discipline', maxMarks: 20 },
];

function slugKey(label, idx) {
  const base = String(label || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return base || `criterion_${idx + 1}`;
}

/**
 * Editable assessment rubric criteria grid for a programme (shown on storefront & used for grading).
 */
export default function RubricEditor({ criteria, onChange, canEdit }) {
  const safeRows =
    Array.isArray(criteria) && criteria.length >= 2 ? criteria : DEFAULT_CMS_RUBRIC;
  const totalMarks = safeRows.reduce((sum, r) => sum + (Number(r.maxMarks) || 0), 0);

  const updateRow = (idx, patch) => {
    const next = safeRows.map((row, i) => {
      if (i !== idx) return row;
      const merged = { ...row, ...patch };
      if (patch.label !== undefined) {
        merged.key = slugKey(patch.label, i);
      }
      return merged;
    });
    onChange(next);
  };

  const addRow = () => {
    if (safeRows.length >= 10) return;
    const idx = safeRows.length;
    onChange([
      ...safeRows,
      { key: `criterion_${idx + 1}`, label: '', maxMarks: 10 },
    ]);
  };

  const removeRow = (idx) => {
    if (safeRows.length <= 2) return;
    onChange(safeRows.filter((_, i) => i !== idx));
  };

  return (
    <div className={`${cms.field} ${cms.fullSpan}`}>
      <div className={cms.listEditorCard}>
        <div className={cms.listEditorHead}>
          <span className={cms.listEditorTitle}>
            Assessment Rubric Criteria ({safeRows.length} rows · Total {totalMarks} marks)
          </span>
          {canEdit && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_CMS_RUBRIC.map((r) => ({ ...r })))}
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <ArrowsClockwise size={14} aria-hidden="true" />
              <span>Restore 5×20 default</span>
            </button>
          )}
        </div>

        {safeRows.map((row, idx) => (
          <div key={`rubric-row-${idx}`} className={cms.listEditorRowRubric}>
            <span className={cms.listEditorNum}>{idx + 1}</span>
            <input
              type="text"
              value={row.label}
              maxLength={100}
              placeholder="Criterion label (e.g. Trend reading)"
              onChange={(e) => updateRow(idx, { label: e.target.value })}
              disabled={!canEdit}
              aria-label={`Rubric criterion ${idx + 1} label`}
            />
            <input
              type="number"
              min={1}
              max={100}
              value={row.maxMarks}
              onChange={(e) => updateRow(idx, { maxMarks: Number(e.target.value) || 0 })}
              disabled={!canEdit}
              style={{ width: '92px', flex: '0 0 92px' }}
              aria-label={`Rubric criterion ${idx + 1} max marks`}
            />
            {canEdit && (
              <button
                type="button"
                onClick={() => removeRow(idx)}
                disabled={safeRows.length <= 2}
                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                aria-label={`Remove rubric criterion ${idx + 1}`}
                title="Remove row"
              >
                <Trash size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}

        {canEdit && safeRows.length < 10 && (
          <div>
            <button
              type="button"
              onClick={addRow}
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add criterion</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
