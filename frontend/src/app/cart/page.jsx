'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bag,
  ShieldCheck,
  Star,
  Tag,
} from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import EnrolmentSuccessDialog from '../../components/EnrolmentSuccessDialog';
import { apiRequest } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import { useCart } from '../../lib/cart-context';
import ui from '../../styles/ui.module.css';
import cartStyles from './page.module.css';

function formatPriceInr(amount) {
  const numeric = Number(amount || 0);
  if (numeric <= 0) return 'Free';
  return `₹${numeric.toLocaleString('en-IN')}`;
}

/**
 * LearnNEarn Study Enrolment Bag (/cart) synced with CartProvider and live API recommendations.
 */
export default function ShoppingCartPage() {
  const { user } = useAuth();
  const {
    items,
    saved,
    removeItem,
    saveForLater,
    moveToCart,
    removeSaved,
    addItem,
    isEnrolledCourse,
    refreshEnrolments,
  } = useCart();

  const [recommended, setRecommended] = useState([]);
  const [checkoutNotice, setCheckoutNotice] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [enrolledCourseSlug, setEnrolledCourseSlug] = useState('');
  const [enrolledModalItems, setEnrolledModalItems] = useState([]);

  useEffect(() => {
    let active = true;
    async function loadRecommended() {
      try {
        const res = await apiRequest('/courses?limit=6&sort=featured', { skipAuthRefresh: true });
        if (active) setRecommended(res.courses || []);
      } catch {
        // ignore recommendation errors
      }
    }
    loadRecommended();
    return () => {
      active = false;
    };
  }, []);

  const totalInr = items.reduce((sum, item) => sum + (item.priceInr || 0), 0);
  const recList = recommended
    .filter((c) => !items.some((i) => i.slug === c.slug) && !isEnrolledCourse(c))
    .slice(0, 4);

  async function handleCheckoutClick() {
    setCheckoutNotice('');
    setCheckoutError('');

    if (!user) {
      setCheckoutNotice('Sign in or create an 18+ account before enrolling.');
      return;
    }
    if (items.length === 0) return;

    setProcessing(true);
    const succeeded = [];
    try {
      const enrolledItems = [...items];
      for (const item of enrolledItems) {
        await apiRequest('/enrolments/free', {
          method: 'POST',
          body: { courseId: item.id },
        });
        succeeded.push({
          id: item.id,
          slug: item.slug,
          title: item.title,
          educatorName: item.educatorName,
        });
        removeItem(item.slug);
        setEnrolledCourseSlug(item.slug);
      }

      await refreshEnrolments({ fresh: true });
      setEnrolledModalItems(succeeded);
      setCheckoutNotice(
        succeeded.length === 1
          ? `Successfully enrolled in ${succeeded[0].title}!`
          : `Successfully enrolled in ${succeeded.length} programmes!`
      );
    } catch (err) {
      if (succeeded.length > 0) {
        refreshEnrolments({ fresh: true });
        setEnrolledModalItems(succeeded);
      }
      if (
        err?.code === 'ALREADY_ENROLLED' ||
        String(err?.message || '').toLowerCase().includes('already enrolled')
      ) {
        const targetSlug = items[0]?.slug;
        if (targetSlug) {
          removeItem(targetSlug);
          setEnrolledCourseSlug(targetSlug);
        }
        refreshEnrolments({ fresh: true });
      }
      setCheckoutError(err.message || 'Could not complete enrolment. Please try again.');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <>
      <TopBar />
      <main id="main-content">
        <section className={cartStyles.mainSection} aria-labelledby="cart-title">
          <h1 id="cart-title" className={cartStyles.pageTitle}>
            Study Enrolment Bag
          </h1>

          <div className={cartStyles.grid}>
            <div className={cartStyles.leftCol}>
              <div>
                <h2 className={`${cartStyles.subHeading} tabular`}>
                  {items.length} {items.length === 1 ? 'Programme' : 'Programmes'} Selected
                </h2>

                {items.length === 0 ? (
                  <div className={cartStyles.emptyState}>
                    <Bag size={44} color="var(--color-primary)" aria-hidden="true" />
                    <p style={{ fontSize: '1.05rem', marginBottom: 0 }}>
                      Your study bag is empty. Browse Indian equity courses to build your learning plan.
                    </p>
                    <Link href="/programmes" className={`${ui.btn} ${ui.btnPrimary}`}>
                      Browse programmes
                    </Link>
                  </div>
                ) : (
                  <div>
                    {items.map((item) => (
                      <article key={item.slug} className={cartStyles.itemRow}>
                        <div className={cartStyles.itemLeft}>
                          <Link href={`/programmes/${item.slug}`} className={cartStyles.thumb}>
                            <span className={ui.mono} style={{ color: 'var(--color-primary-container)', fontSize: '0.72rem' }}>
                              {item.style}
                            </span>
                            <strong style={{ fontSize: '0.82rem', lineHeight: 1.2 }}>
                              {item.level}
                            </strong>
                          </Link>

                          <div>
                            <h3 style={{ fontSize: '1rem', marginBottom: '4px' }}>
                              <Link
                                href={`/programmes/${item.slug}`}
                                style={{ color: 'var(--color-on-surface)' }}
                              >
                                {item.title}
                              </Link>
                            </h3>
                            <p className={ui.muted} style={{ fontSize: '0.82rem', marginBottom: '6px' }}>
                              Educator: {item.educatorName}
                            </p>
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                              {item.isOfficial && (
                                <span className={`${ui.badge} ${ui.badgeBestseller}`}>Official</span>
                              )}
                              <span className={ui.ratingRow}>
                                <span className={ui.ratingValue}>
                                  {item.ratingCount > 0 && item.ratingAvg
                                    ? Number(item.ratingAvg).toFixed(1)
                                    : 'New'}
                                </span>
                                <Star size={14} weight="fill" color="#D98E14" aria-hidden="true" />
                                <span className={ui.muted} style={{ fontSize: '0.78rem' }}>
                                  ({item.ratingCount || 0})
                                </span>
                              </span>
                            </div>
                            <p className={`${ui.muted} tabular`} style={{ fontSize: '0.78rem', marginBottom: 0 }}>
                              {item.estimatedHours} hours · {item.lessonCount} lessons · {item.format}
                            </p>
                          </div>
                        </div>

                        <div className={cartStyles.itemRight}>
                          <div className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700, color: 'var(--color-primary)' }}>
                            <span>{formatPriceInr(item.priceInr)}</span>
                            <Tag size={15} aria-hidden="true" />
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={() => removeItem(item.slug)}
                              className={cartStyles.linkBtn}
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => saveForLater(item.slug)}
                              className={cartStyles.linkBtn}
                            >
                              Save for later
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              {saved.length > 0 && (
                <div>
                  <h2 className={cartStyles.subHeading}>Saved for later ({saved.length})</h2>
                  <div>
                    {saved.map((item) => (
                      <article key={item.slug} className={cartStyles.itemRow}>
                        <div className={cartStyles.itemLeft}>
                          <Link href={`/programmes/${item.slug}`} className={cartStyles.thumb}>
                            <span className={ui.mono} style={{ color: 'var(--color-primary-container)', fontSize: '0.72rem' }}>
                              {item.style}
                            </span>
                            <strong style={{ fontSize: '0.82rem', lineHeight: 1.2 }}>
                              {item.level}
                            </strong>
                          </Link>
                          <div>
                            <h3 style={{ fontSize: '1rem', marginBottom: '4px' }}>
                              <Link
                                href={`/programmes/${item.slug}`}
                                style={{ color: 'var(--color-on-surface)' }}
                              >
                                {item.title}
                              </Link>
                            </h3>
                            <p className={ui.muted} style={{ fontSize: '0.82rem', marginBottom: 0 }}>
                              Educator: {item.educatorName}
                            </p>
                          </div>
                        </div>
                        <div className={cartStyles.itemRight}>
                          <strong className="tabular">
                            {formatPriceInr(item.priceInr)}
                          </strong>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={() => moveToCart(item.slug)}
                              className={cartStyles.linkBtn}
                            >
                              Move to bag
                            </button>
                            <button
                              type="button"
                              onClick={() => removeSaved(item.slug)}
                              className={cartStyles.linkBtn}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <aside className={cartStyles.summaryAside} aria-label="Enrolment summary">
              <div>
                <div className={ui.muted} style={{ fontWeight: 700 }}>
                  Estimated total:
                </div>
                <div className={`${cartStyles.totalPrice} tabular`}>{`₹${totalInr.toLocaleString('en-IN')}`}</div>
              </div>

              <button
                type="button"
                disabled={items.length === 0 || processing}
                onClick={handleCheckoutClick}
                className={`${ui.btn} ${ui.btnPrimary}`}
              >
                <span>{processing ? 'Enrolling…' : 'Proceed to Enrol'}</span>
                <ArrowRight size={17} aria-hidden="true" />
              </button>

              <p className={ui.muted} style={{ textAlign: 'center', fontSize: '0.8rem', marginBottom: 0 }}>
                Instant enrolment — no payment required right now
              </p>

              {checkoutError && (
                <div className={ui.errorBox} role="alert" style={{ marginBottom: 0 }}>
                  {checkoutError}
                </div>
              )}

              {checkoutNotice && (
                <div className={ui.noticeBox} style={{ marginBottom: 0 }}>
                  {checkoutNotice}{' '}
                  {!user ? (
                    <>
                      <Link href="/login?next=%2Fcart" style={{ fontWeight: 700, textDecoration: 'underline' }}>
                        Sign in now →
                      </Link>
                      {' · '}
                      <Link href="/register?next=%2Fcart" style={{ fontWeight: 700, textDecoration: 'underline' }}>
                        Create 18+ account →
                      </Link>
                    </>
                  ) : enrolledCourseSlug ? (
                    <Link
                      href={`/learn/${enrolledCourseSlug}`}
                      style={{ fontWeight: 700, textDecoration: 'underline' }}
                    >
                      Open Lesson Player →
                    </Link>
                  ) : null}
                </div>
              )}

              <div style={{ paddingTop: '12px', borderTop: '1px solid var(--color-outline-variant)', display: 'flex', flexDirection: 'column', gap: '8px', color: 'var(--color-on-surface-variant)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldCheck size={18} color="var(--color-success)" aria-hidden="true" />
                  <span style={{ fontSize: '0.82rem' }}>7-day transparent refund policy</span>
                </div>
                <span style={{ fontSize: '0.78rem' }}>
                  Educational stock market courses only. 18+ age verification required under India DPDP rules.
                </span>
              </div>
            </aside>
          </div>
        </section>

        {recList.length > 0 && (
          <section className={cartStyles.recBand} aria-labelledby="rec-heading">
            <div className={ui.container}>
              <h2 id="rec-heading" style={{ fontSize: '1.45rem', marginBottom: '20px' }}>
                Suggested study programmes
              </h2>
              <div className={cartStyles.recGrid}>
                {recList.map((course) => (
                  <article key={course.id} className={cartStyles.recCard}>
                    <Link
                      href={`/programmes/${course.slug}`}
                      style={{
                        aspectRatio: '16 / 9',
                        background: 'var(--gradient-card-thumb)',
                        borderBottom: '3px solid var(--color-accent)',
                        color: '#FFFFFF',
                        padding: '14px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span className={ui.mono} style={{ color: 'var(--color-primary-container)', fontSize: '0.72rem' }}>
                        {course.level} · {course.style}
                      </span>
                      <strong style={{ fontSize: '0.9rem' }}>{course.category?.name}</strong>
                    </Link>

                    <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flex: 1, gap: '8px' }}>
                      <div>
                        <h3 style={{ fontSize: '0.96rem', marginBottom: '4px' }}>
                          <Link href={`/programmes/${course.slug}`} style={{ color: 'var(--color-on-surface)' }}>
                            {course.title}
                          </Link>
                        </h3>
                        <p className={ui.muted} style={{ fontSize: '0.8rem', marginBottom: '4px' }}>
                          {course.educator.fullName}
                        </p>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong className="tabular">
                          {formatPriceInr(course.priceInr)}
                        </strong>
                        <button
                          type="button"
                          onClick={() => addItem(course)}
                          className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                        >
                          Add to bag
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
      <EnrolmentSuccessDialog
        open={enrolledModalItems.length > 0}
        onOpenChange={(open) => {
          if (!open) setEnrolledModalItems([]);
        }}
        courses={enrolledModalItems}
      />
      <Footer />
    </>
  );
}
