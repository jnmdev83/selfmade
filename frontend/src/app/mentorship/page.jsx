'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Clock, VideoCamera } from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import LoopBar from '../../components/LoopBar';
import Footer from '../../components/Footer';
import { ListRowsSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache } from '../../lib/api-client';
import ui from '../../styles/ui.module.css';

/**
 * Student Mentorship & Consultation Availability Booking (/mentorship)
 * strictly hydrated from PostgreSQL `page:mentorship` + `/mentorship/*`.
 */
export default function MentorshipPage() {
  const { user } = useAuth();
  const [pageConfig, setPageConfig] = useState(null);
  const [pageConfigError, setPageConfigError] = useState('');
  const [slots, setSlots] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [modeFilter, setModeFilter] = useState('');
  const [goalNotes, setGoalNotes] = useState({});
  const [bookingSlotId, setBookingSlotId] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const bookingsPg = usePagination(bookings, { initialPageSize: 5 });
  const slotsPg = usePagination(slots, { initialPageSize: 6, resetKey: modeFilter });

  useEffect(() => {
    let active = true;
    apiRequest('/public/pages/mentorship', { fresh: true, skipAuthRefresh: true })
      .then((res) => {
        if (!active) return;
        if (res?.config) {
          setPageConfig(res.config);
          setPageConfigError('');
        } else {
          setPageConfigError('Mentorship page config (page:mentorship) is unavailable.');
        }
      })
      .catch((err) => {
        if (active) setPageConfigError(err.message || 'Could not load mentorship page CMS config.');
      });
    return () => {
      active = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    const qs = modeFilter ? `?mode=${encodeURIComponent(modeFilter)}` : '';
    const slotsPath = `/mentorship/slots${qs}`;
    const cachedSlots = peekApiCache(slotsPath);
    const cachedMy = user ? peekApiCache('/mentorship/my') : null;
    if (cachedSlots) {
      setSlots(cachedSlots.slots || []);
      if (cachedMy) setBookings(cachedMy.bookings || []);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setErrorMsg('');
    try {
      const [slotsRes, myRes] = await Promise.all([
        apiRequest(slotsPath, { skipAuthRefresh: true }),
        user ? apiRequest('/mentorship/my').catch(() => ({ bookings: [] })) : Promise.resolve({ bookings: [] }),
      ]);
      setSlots(slotsRes.slots || []);
      setBookings(myRes.bookings || []);
    } catch (err) {
      if (!cachedSlots) setErrorMsg(err.message || 'Could not load mentorship schedule.');
    } finally {
      setLoading(false);
    }
  }, [modeFilter, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleBook(slotId) {
    if (!user || !pageConfig) return;
    setBookingSlotId(slotId);
    setErrorMsg('');
    setNotice('');
    try {
      const note = goalNotes[slotId] || pageConfig.defaultGoalNote;
      await apiRequest(`/mentorship/slots/${slotId}/book`, {
        method: 'POST',
        body: { goalNote: note },
      });
      setNotice(pageConfig.bookSuccessNotice);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not book mentorship slot.');
    } finally {
      setBookingSlotId('');
    }
  }

  async function handleCancelBooking(bookingId) {
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/mentorship/bookings/${bookingId}`, {
        method: 'PATCH',
        body: { status: 'CANCELLED' },
      });
      if (pageConfig) setNotice(pageConfig.cancelSuccessNotice);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not cancel booking.');
    }
  }

  return (
    <>
      <TopBar />
      <LoopBar activeStep="improve" statusSummary={{ improve: `${bookings.length} sessions` }} />

      <main id="main-content" className={ui.wideShell} style={{ paddingBottom: '56px' }}>
        {pageConfigError && !pageConfig && (
          <div className={ui.errorBox} role="alert">{pageConfigError}</div>
        )}

        {pageConfig && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '14px', flexWrap: 'wrap', marginBottom: '20px' }}>
              <div>
                <h1 style={{ fontSize: '2.1rem', marginBottom: '4px' }}>{pageConfig.title}</h1>
                <p className={ui.muted} style={{ marginBottom: 0 }}>{pageConfig.subtitle}</p>
              </div>
              <select
                aria-label={pageConfig.formatAriaLabel}
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value)}
                style={{
                  minHeight: '40px',
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-outline-variant)',
                  backgroundColor: 'var(--color-surface)',
                }}
              >
                {pageConfig.formatOptions.map((opt) => (
                  <option key={opt.value || 'all'} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            {errorMsg && (
              <div className={ui.errorBox} role="alert">{errorMsg}</div>
            )}
            {notice && (
              <div className={ui.successBox} role="status">{notice}</div>
            )}

            {user && bookings.length > 0 && (
              <section className={ui.cardBox} style={{ marginBottom: '22px' }}>
                <h2 style={{ fontSize: '1.25rem', marginBottom: '12px' }}>
                  {pageConfig.bookedSectionHeading}
                </h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {bookingsPg.pageItems.map((b) => (
                    <article
                      key={b.id}
                      style={{
                        border: '1px solid var(--color-outline-variant)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '14px',
                        backgroundColor: 'var(--color-surface-low)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}>
                            <span className={`${ui.badge} ${ui.badgeSuccess}`}>
                              {b.slot.mode.replace(/_/g, ' ')}
                            </span>
                            <span className={`${ui.badge} ${ui.badgeOutline}`}>{b.status}</span>
                          </div>
                          <strong style={{ display: 'block', fontSize: '1.02rem' }}>{b.slot.title}</strong>
                          <div className={ui.muted} style={{ fontSize: '0.84rem' }}>
                            {pageConfig.mentorPrefix} {b.slot.educatorName} ·{' '}
                            {new Date(b.slot.startsAt).toLocaleString('en-IN')} ({b.slot.durationMin} min)
                          </div>
                          <div style={{ fontSize: '0.88rem', marginTop: '6px' }}>
                            <strong>{pageConfig.goalLabel}</strong> {b.goalNote}
                          </div>
                          {b.learningPlanText && (
                            <div
                              style={{
                                marginTop: '8px',
                                padding: '10px 12px',
                                borderLeft: '3px solid var(--color-rani)',
                                backgroundColor: 'var(--color-rani-soft)',
                                fontSize: '0.88rem',
                              }}
                            >
                              <strong>{pageConfig.learningPlanLabel}</strong> {b.learningPlanText}
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                          {b.slot.meetingUrl && b.status === 'BOOKED' && (
                            <a
                              href={b.slot.meetingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                            >
                              <VideoCamera size={15} aria-hidden="true" />
                              <span>{pageConfig.joinSessionLabel}</span>
                            </a>
                          )}
                          {b.status === 'BOOKED' && (
                            <button
                              type="button"
                              onClick={() => handleCancelBooking(b.id)}
                              className={`${ui.btn} ${ui.btnDanger} ${ui.btnSm}`}
                            >
                              {pageConfig.cancelLabel}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                <Pagination
                  page={bookingsPg.page}
                  totalPages={bookingsPg.totalPages}
                  totalItems={bookingsPg.totalItems}
                  pageSize={bookingsPg.pageSize}
                  pageSizeOptions={[5, 10, 20]}
                  onPageChange={bookingsPg.setPage}
                  onPageSizeChange={bookingsPg.setPageSize}
                  itemLabel={pageConfig.bookingsItemLabel}
                  idPrefix="mentorship-bookings-pg"
                  standalone
                />
              </section>
            )}

            <section className={ui.cardBox}>
              <h2 style={{ fontSize: '1.25rem', marginBottom: '14px' }}>{pageConfig.availableSectionHeading}</h2>
              {loading ? (
                <ListRowsSkeleton count={4} withAvatar />
              ) : slots.length === 0 ? (
                <p className={ui.muted} style={{ marginBottom: 0 }}>{pageConfig.emptySlotsText}</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {slotsPg.pageItems.map((slot) => (
                    <article
                      key={slot.id}
                      style={{
                        border: '1px solid var(--color-outline-variant)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '16px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap' }}>
                        <div style={{ flex: 1, minWidth: '240px' }}>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' }}>
                            <span className={`${ui.badge} ${ui.badgeSuccess}`}>
                              {slot.mode === 'ONE_TO_ONE' ? pageConfig.oneToOneLabel : pageConfig.groupLabel}
                            </span>
                            <span className={`${ui.badge} ${ui.badgeOutline} tabular`}>
                              {slot.feeInr === 0 ? pageConfig.freeLabel : `₹${Number(slot.feeInr).toLocaleString('en-IN')}`}
                            </span>
                            <span className={`${ui.muted} tabular`} style={{ fontSize: '0.8rem' }}>
                              {slot.seatsRemaining}/{slot.capacity} seat(s) open
                            </span>
                          </div>
                          <h3 style={{ fontSize: '1.15rem', marginBottom: '4px' }}>{slot.title}</h3>
                          <div className={ui.muted} style={{ fontSize: '0.85rem', marginBottom: '6px' }}>
                            {slot.educatorName} · {slot.educatorHeadline}
                          </div>
                          <div className={ui.muted} style={{ fontSize: '0.84rem', display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Calendar size={14} />
                              {new Date(slot.startsAt).toLocaleString('en-IN')}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Clock size={14} />
                              {slot.durationMin} mins
                            </span>
                          </div>
                          {slot.notes && (
                            <p style={{ marginTop: '8px', marginBottom: 0, fontSize: '0.9rem' }}>
                              {slot.notes}
                            </p>
                          )}
                        </div>

                        <div style={{ minWidth: '240px', display: 'flex', flexDirection: 'column', gap: '8px', justifyContent: 'center' }}>
                          {slot.myBookingId ? (
                            <span className={`${ui.badge} ${ui.badgeSuccess}`}>{pageConfig.bookedBadge}</span>
                          ) : !user ? (
                            <Link href="/login" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
                              {pageConfig.signInToBookLabel}
                            </Link>
                          ) : (
                            <>
                              <input
                                aria-label={`${pageConfig.goalLabel} ${slot.title}`}
                                type="text"
                                value={goalNotes[slot.id] || ''}
                                onChange={(e) =>
                                  setGoalNotes((prev) => ({ ...prev, [slot.id]: e.target.value }))
                                }
                                placeholder={pageConfig.goalPlaceholder}
                                style={{
                                  minHeight: '38px',
                                  padding: '6px 10px',
                                  border: '1px solid var(--color-outline-variant)',
                                  borderRadius: 'var(--radius-sm)',
                                  fontSize: '0.86rem',
                                }}
                              />
                              <button
                                type="button"
                                disabled={slot.seatsRemaining <= 0 || bookingSlotId === slot.id}
                                onClick={() => handleBook(slot.id)}
                                className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                              >
                                {bookingSlotId === slot.id
                                  ? pageConfig.bookingBusyLabel
                                  : slot.seatsRemaining <= 0
                                  ? pageConfig.fullLabel
                                  : pageConfig.bookButtonLabel}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {!loading && slots.length > 0 && (
                <Pagination
                  page={slotsPg.page}
                  totalPages={slotsPg.totalPages}
                  totalItems={slotsPg.totalItems}
                  pageSize={slotsPg.pageSize}
                  pageSizeOptions={[6, 12, 24]}
                  onPageChange={slotsPg.setPage}
                  onPageSizeChange={slotsPg.setPageSize}
                  itemLabel={pageConfig.slotsItemLabel}
                  idPrefix="mentorship-slots-fe-pg"
                  standalone
                />
              )}
            </section>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
