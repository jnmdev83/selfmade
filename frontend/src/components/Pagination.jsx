'use client';

import { useEffect, useMemo, useState } from 'react';
import styles from './Pagination.module.css';

function buildPageRange(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('ellipsis-start');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push('ellipsis-end');
  pages.push(total);
  return pages;
}

/**
 * Reusable client-side pagination hook for lists, tables, and grids.
 * Safely clamps page when items shrink or filter deps change.
 */
export function usePagination(items = [], { initialPageSize = 6, resetKey = '' } = {}) {
  const safeItems = Array.isArray(items) ? items : [];
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [page, setPage] = useState(1);

  const totalItems = safeItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    setPage(1);
  }, [resetKey, pageSize]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const pageItems = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return safeItems.slice(startIdx, startIdx + pageSize);
  }, [safeItems, safePage, pageSize]);

  return {
    pageItems,
    page: safePage,
    pageSize,
    totalItems,
    totalPages,
    setPage,
    setPageSize,
  };
}

/**
 * Accessible Pagination bar for storefront listings, grids, and dashboards.
 */
export default function Pagination({
  page = 1,
  totalPages = 1,
  totalItems = 0,
  pageSize = 6,
  pageSizeOptions = null,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'items',
  standalone = false,
  className = '',
  idPrefix = 'pg',
}) {
  if (!totalItems || totalItems <= 0) return null;

  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const safePage = Math.min(Math.max(1, Number(page) || 1), safeTotalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);
  const range = buildPageRange(safePage, safeTotalPages);

  return (
    <nav
      aria-label={`${itemLabel} pagination`}
      className={`${styles.bar} ${standalone ? styles.barStandalone : ''} ${className}`}
    >
      <div className={styles.meta}>
        <span>
          Showing <strong>{startItem}–{endItem}</strong> of <strong>{totalItems}</strong> {itemLabel}
        </span>

        {Array.isArray(pageSizeOptions) && pageSizeOptions.length > 0 && onPageSizeChange && (
          <label className={styles.sizeWrap} htmlFor={`${idPrefix}-size`}>
            <span>Per page</span>
            <select
              id={`${idPrefix}-size`}
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className={styles.sizeSelect}
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className={styles.controls}>
        <button
          type="button"
          className={styles.btn}
          disabled={safePage <= 1}
          onClick={() => onPageChange?.(safePage - 1)}
          aria-label="Previous page"
        >
          ← Prev
        </button>

        {range.map((entry) =>
          typeof entry === 'string' ? (
            <span key={entry} className={styles.ellipsis} aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              className={`${styles.btn} ${entry === safePage ? styles.active : ''}`}
              aria-current={entry === safePage ? 'page' : undefined}
              onClick={() => onPageChange?.(entry)}
            >
              {entry}
            </button>
          )
        )}

        <button
          type="button"
          className={styles.btn}
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange?.(safePage + 1)}
          aria-label="Next page"
        >
          Next →
        </button>
      </div>
    </nav>
  );
}
