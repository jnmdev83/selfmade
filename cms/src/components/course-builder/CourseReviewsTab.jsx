'use client';

import { useState } from 'react';
import { Eye, EyeSlash, Star } from '@phosphor-icons/react';
import { apiRequest } from '../../lib/api-client';
import Pagination, { usePagination } from '../Pagination';
import cms from '../../styles/cms.module.css';

/**
 * Programme reviews list & visibility moderation tab inside CMS /courses/[id].
 */
export default function CourseReviewsTab({
  course,
  reviews,
  canModerate,
  onReload,
  onNotice,
  onError,
}) {
  const [updatingId, setUpdatingId] = useState('');
  const reviewsPg = usePagination(reviews, { initialPageSize: 6 });

  const visibleCount = reviews.filter((r) => !r.isHidden).length;
  const hiddenCount = reviews.filter((r) => r.isHidden).length;

  async function toggleVisibility(review) {
    setUpdatingId(review.id);
    onError('');
    onNotice('');
    try {
      await apiRequest(`/reviews/${review.id}/visibility`, {
        method: 'PATCH',
        body: { isHidden: !review.isHidden },
      });
      onNotice(
        !review.isHidden
          ? 'Review hidden from public listing and ratings recalculated.'
          : 'Review restored to public listing and ratings recalculated.'
      );
      await onReload();
    } catch (err) {
      onError(err.message || 'Could not update review visibility.');
    } finally {
      setUpdatingId('');
    }
  }

  return (
    <section className={cms.panel}>
      <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.15rem', marginBottom: '2px' }}>
            Student Reviews ({visibleCount} visible{hiddenCount ? ` · ${hiddenCount} hidden` : ''})
          </h2>
          <p className={cms.muted} style={{ fontSize: '0.84rem', marginBottom: 0 }}>
            Verified learner reviews sync live into programme rating ({Number(course?.ratingAvg || 0).toFixed(1)} avg · {course?.ratingCount || 0} counted).
          </p>
        </div>
      </div>

      {reviews.length === 0 ? (
        <p className={cms.muted} style={{ marginBottom: 0 }}>
          No student reviews submitted for this programme yet.
        </p>
      ) : (
        <div className={cms.stack} style={{ gap: '10px' }}>
          {reviewsPg.pageItems.map((rev) => (
            <div
              key={rev.id}
              style={{
                border: '1px solid var(--color-outline-variant)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px',
                backgroundColor: rev.isHidden ? 'var(--color-surface-low)' : '#FFFFFF',
                display: 'flex',
                justifyContent: 'space-between',
                gap: '12px',
                alignItems: 'flex-start',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                  <strong>{rev.studentName}</strong>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#D98E14', fontWeight: 700, fontSize: '0.85rem' }}>
                    {rev.rating}/5 <Star size={14} weight="fill" aria-hidden="true" />
                  </span>
                  <span
                    className={`${cms.badge} ${
                      rev.isHidden ? cms.badgeWarning : cms.badgeSuccess
                    }`}
                  >
                    {rev.isHidden ? 'Hidden' : 'Visible'}
                  </span>
                  <span className={cms.muted} style={{ fontSize: '0.78rem' }}>
                    {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                  </span>
                </div>
                <p style={{ marginBottom: 0, fontSize: '0.9rem' }}>{rev.comment}</p>
              </div>

              {canModerate && (
                <button
                  type="button"
                  disabled={updatingId === rev.id}
                  onClick={() => toggleVisibility(rev)}
                  className={`${cms.btn} ${
                    rev.isHidden ? cms.btnSecondary : cms.btnDanger
                  } ${cms.btnSm}`}
                  style={{ flexShrink: 0 }}
                >
                  {rev.isHidden ? (
                    <>
                      <Eye size={14} aria-hidden="true" />
                      <span>Unhide</span>
                    </>
                  ) : (
                    <>
                      <EyeSlash size={14} aria-hidden="true" />
                      <span>Hide</span>
                    </>
                  )}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <Pagination
        page={reviewsPg.page}
        totalPages={reviewsPg.totalPages}
        totalItems={reviewsPg.totalItems}
        pageSize={reviewsPg.pageSize}
        pageSizeOptions={[6, 12, 24]}
        onPageChange={reviewsPg.setPage}
        onPageSizeChange={reviewsPg.setPageSize}
        itemLabel="reviews"
        idPrefix="course-reviews-pg"
        standalone
      />
    </section>
  );
}
