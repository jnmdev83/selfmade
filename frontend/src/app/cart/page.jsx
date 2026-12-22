'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowRight,
  Bag,
  ShieldCheck,
  Star,
  Tag,
  X,
} from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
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

function formatPaiseInr(paise) {
  const numeric = Number(paise || 0) / 100;
  return `₹${numeric.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Practice Desk Study Enrolment Bag (/cart) synced with CartProvider and live API recommendations.
 */
export default function ShoppingCartPage() {
  const router = useRouter();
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
  const [sandboxOrder, setSandboxOrder] = useState(null);
  const [enrolledCourseSlug, setEnrolledCourseSlug] = useState('');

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
    try {
      // Enrol any zero-cost items first
      const freeItems = items.filter((i) => (i.priceInr || 0) === 0);
      for (const freeItem of freeItems) {
        await apiRequest('/enrolments/free', {
          method: 'POST',
          body: { courseId: freeItem.id },
        });
        removeItem(freeItem.slug);
        setEnrolledCourseSlug(freeItem.slug);
      }

      const paidItems = items.filter((i) => (i.priceInr || 0) > 0);
      if (paidItems.length === 0) {
        await refreshEnrolments({ fresh: true });
        setCheckoutNotice('Free enrolment confirmed! Opening your study desk…');
        if (freeItems[0]) {
          router.push(`/learn/${freeItems[0].slug}`);
        }
        return;
      }

      // Create Razorpay order for first paid course in bag
      const target = paidItems[0];
      const res = await apiRequest('/payments/orders', {
        method: 'POST',
        body: { courseId: target.id },
      });

      if (res.checkout?.mode === 'live' && res.checkout?.keyId && typeof window !== 'undefined') {
        if (!window.Razorpay) {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://checkout.razorpay.com/v1/checkout.js';
            s.onload = resolve;
            s.onerror = () => reject(new Error('Could not load Razorpay Checkout SDK.'));
            document.body.appendChild(s);
          });
        }
        const rzp = new window.Razorpay({
          key: res.checkout.keyId,
          amount: res.order.amountPaise,
          currency: res.order.currency,
          name: 'Practice Desk Education',
          description: res.order.courseTitle,
          order_id: res.order.razorpayOrderId,
          prefill: { email: user.email, name: user.profile?.fullName || '' },
          handler: async (paymentResp) => {
            await apiRequest('/payments/verify', {
              method: 'POST',
              body: {
                razorpayOrderId: paymentResp.razorpay_order_id,
                razorpayPaymentId: paymentResp.razorpay_payment_id,
                razorpaySignature: paymentResp.razorpay_signature,
              },
            });
            setCheckoutNotice(
              'Payment signature verified. Waiting for Razorpay webhook confirmation — check My Study Desk shortly.'
            );
            removeItem(target.slug);
          },
        });
        rzp.open();
      } else {
        setSandboxOrder({
          ...res.order,
          courseSlug: target.slug,
        });
      }
    } catch (err) {
      if (
        err?.code === 'ALREADY_ENROLLED' ||
        String(err?.message || '').toLowerCase().includes('already enrolled')
      ) {
        const targetSlug = items.find((i) => (i.priceInr || 0) > 0)?.slug;
        if (targetSlug) {
          removeItem(targetSlug);
          setEnrolledCourseSlug(targetSlug);
        }
        refreshEnrolments({ fresh: true });
      }
      setCheckoutError(err.message || 'Checkout could not be started.');
    } finally {
      setProcessing(false);
    }
  }

  async function handleConfirmSandboxPayment() {
    if (!sandboxOrder) return;
    setProcessing(true);
    setCheckoutError('');
    try {
      await apiRequest('/payments/dev-simulate-webhook', {
        method: 'POST',
        body: { orderId: sandboxOrder.id },
      });
      removeItem(sandboxOrder.courseSlug);
      await refreshEnrolments({ fresh: true });
      setEnrolledCourseSlug(sandboxOrder.courseSlug);
      setCheckoutNotice(
        `Payment & webhook verified (${sandboxOrder.receiptNumber}). You are now enrolled!`
      );
      setSandboxOrder(null);
    } catch (err) {
      setCheckoutError(err.message || 'Could not verify sandbox payment.');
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
                <span>{processing ? 'Preparing order…' : 'Proceed to Enrol'}</span>
                <ArrowRight size={17} aria-hidden="true" />
              </button>

              <p className={ui.muted} style={{ textAlign: 'center', fontSize: '0.8rem', marginBottom: 0 }}>
                Server-created Razorpay orders &amp; verified webhooks confirm enrolment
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

              <Dialog.Root
                open={Boolean(sandboxOrder)}
                onOpenChange={(open) => {
                  if (!open) setSandboxOrder(null);
                }}
              >
                <Dialog.Portal>
                  <Dialog.Overlay className={ui.dialogOverlay} />
                  <Dialog.Content className={ui.dialogContent}>
                    {sandboxOrder && (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                          <Dialog.Title asChild>
                            <h2 style={{ fontSize: '1.25rem' }}>Razorpay Sandbox Checkout</h2>
                          </Dialog.Title>
                          <Dialog.Close asChild>
                            <button
                              type="button"
                              aria-label="Close"
                              style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                            >
                              <X size={18} />
                            </button>
                          </Dialog.Close>
                        </div>

                        <p className={ui.muted} style={{ marginBottom: '12px' }}>
                          Order created on server. Live Razorpay keys are not set in{' '}
                          <code>backend/.env</code>, so you can run the full HMAC signature +
                          idempotent webhook confirmation pipeline in sandbox mode below.
                        </p>

                        <div
                          style={{
                            border: '1px solid var(--color-outline-variant)',
                            borderRadius: 'var(--radius-sm)',
                            padding: '12px 14px',
                            backgroundColor: 'var(--color-surface-low)',
                            marginBottom: '16px',
                            fontSize: '0.9rem',
                          }}
                        >
                          <div><strong>Programme:</strong> {sandboxOrder.courseTitle}</div>
                          <div><strong>Order ID:</strong> <code>{sandboxOrder.razorpayOrderId}</code></div>
                          <div><strong>Receipt:</strong> <code>{sandboxOrder.receiptNumber}</code></div>
                          <div className="tabular">
                            <strong>Total payable:</strong> {formatPaiseInr(sandboxOrder.amountPaise)}{' '}
                            <span className={ui.muted}>
                              (incl. {formatPaiseInr(sandboxOrder.gstAmountPaise)} GST)
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            disabled={processing}
                            onClick={handleConfirmSandboxPayment}
                            className={`${ui.btn} ${ui.btnPrimary}`}
                          >
                            {processing
                              ? 'Confirming webhook…'
                              : 'Complete Verified Sandbox Payment'}
                          </button>
                          <Dialog.Close asChild>
                            <button type="button" className={`${ui.btn} ${ui.btnSecondary}`}>
                              Cancel
                            </button>
                          </Dialog.Close>
                        </div>
                      </>
                    )}
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>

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
      <Footer />
    </>
  );
}
