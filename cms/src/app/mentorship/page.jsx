'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Plus } from '@phosphor-icons/react';
import { CardsSkeleton, FormSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import DatePicker from '../../components/DatePicker';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache, peekMemoryCache } from '../../lib/api-client';
import cms from '../../styles/cms.module.css';

/**
 * Educator Mentorship Calendar, Consultations & Personalized Learning Plans (/mentorship).
 */
export default function StudioMentorshipPage() {
  const { user, loading } = useAuth();
  const roles = user?.roles || [];
  const isAuthor = roles.includes('EDUCATOR') || roles.includes('ADMIN');

  const [slots, setSlots] = useState(() => peekMemoryCache('/mentorship/my')?.hostedSlots || []);
  const [fetching, setFetching] = useState(() => !peekMemoryCache('/mentorship/my'));
  const [hasLoaded, setHasLoaded] = useState(() => Boolean(peekMemoryCache('/mentorship/my')));
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // New slot form
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState('ONE_TO_ONE');
  const [startsAt, setStartsAt] = useState('');
  const [durationMin, setDurationMin] = useState('45');
  const [capacity, setCapacity] = useState('1');
  const [feeInr, setFeeInr] = useState('0');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Per-booking learning plan drafts
  const [planDrafts, setPlanDrafts] = useState({});

  const slotsPg = usePagination(slots, { initialPageSize: 5 });

  const loadSchedule = useCallback(async () => {
    const cached = peekApiCache('/mentorship/my');
    if (cached) {
      setSlots(cached.hostedSlots || []);
      setFetching(false);
      setHasLoaded(true);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const res = await apiRequest('/mentorship/my');
      setSlots(res.hostedSlots || []);
      setHasLoaded(true);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load mentorship schedule.');
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    if (user && isAuthor) {
      loadSchedule();
    } else if (!loading) {
      setFetching(false);
    }
  }, [user, loading, isAuthor, loadSchedule]);

  async function handleCreateSlot(e) {
    e.preventDefault();
    setCreating(true);
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest('/mentorship/slots', {
        method: 'POST',
        body: {
          title: title.trim(),
          mode,
          startsAt: new Date(startsAt).toISOString(),
          durationMin: Number(durationMin),
          capacity: mode === 'ONE_TO_ONE' ? 1 : Number(capacity) || 10,
          feeInr: Number(feeInr) || 0,
          meetingUrl: meetingUrl.trim(),
          notes: notes.trim() || null,
        },
      });
      setTitle('');
      setMeetingUrl('');
      setNotes('');
      setNotice('Mentorship availability slot published.');
      await loadSchedule();
    } catch (err) {
      setErrorMsg(err.message || 'Could not create mentorship slot.');
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveLearningPlan(bookingId, markCompleted = false) {
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/mentorship/bookings/${bookingId}`, {
        method: 'PATCH',
        body: {
          ...(markCompleted ? { status: 'COMPLETED' } : {}),
          ...(planDrafts[bookingId] !== undefined
            ? { learningPlanText: planDrafts[bookingId] }
            : {}),
        },
      });
      setNotice('Learning plan and consultation status saved.');
      await loadSchedule();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update consultation.');
    }
  }

  return (
    <div className={cms.container}>
        <div className={cms.pageHead}>
          <div>
            <h1 className={cms.pageTitle}>Mentorship Calendar &amp; Learning Plans</h1>
            <p className={cms.muted} style={{ marginBottom: 0 }}>
              Publish 1:1 and small-group consultation slots, review student goals, and write
              personalized study plans.
            </p>
          </div>
        </div>

        {loading ? (
          <div className={cms.stack} style={{ gap: '20px' }}>
            <FormSkeleton fields={6} />
            <CardsSkeleton count={2} />
          </div>
        ) : !user ? (
          <div className={cms.cardBox}>
            <Link href="/" className={`${cms.btn} ${cms.btnPrimary}`}>
              Sign in to Studio
            </Link>
          </div>
        ) : !isAuthor ? (
          <div className={cms.cardBox}>
            <p className={cms.muted}>Educator or Admin role required to manage mentorship slots.</p>
          </div>
        ) : (
          <div className={cms.stack} style={{ gap: '22px' }}>
            {errorMsg && (
              <div className={cms.errorBox} role="alert">
                {errorMsg}
              </div>
            )}
            {notice && (
              <div className={cms.noticeBox} role="status">
                {notice}
              </div>
            )}

            <form className={cms.cardBox} onSubmit={handleCreateSlot}>
              <h2 style={{ fontSize: '1.2rem', marginBottom: '14px' }}>Publish Availability Slot</h2>
              <div className={cms.gridTwo}>
                <div className={cms.field}>
                  <label htmlFor="ms-title">Session title</label>
                  <input
                    id="ms-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="1:1 Journal & Stop-Loss Placement Review"
                    required
                  />
                </div>
                <div className={cms.field}>
                  <label htmlFor="ms-mode">Format</label>
                  <select id="ms-mode" value={mode} onChange={(e) => setMode(e.target.value)}>
                    <option value="ONE_TO_ONE">ONE_TO_ONE (1 seat)</option>
                    <option value="GROUP">GROUP Clinic</option>
                  </select>
                </div>
                <div className={cms.field}>
                  <label htmlFor="ms-starts">Date &amp; time</label>
                  <DatePicker
                    id="ms-starts"
                    withTime
                    value={startsAt}
                    onChange={setStartsAt}
                    placeholder="Select slot date & time"
                    required
                  />
                </div>
                <div className={cms.field}>
                  <label htmlFor="ms-dur">Duration (min)</label>
                  <input
                    id="ms-dur"
                    type="number"
                    min="15"
                    max="240"
                    value={durationMin}
                    onChange={(e) => setDurationMin(e.target.value)}
                    required
                  />
                </div>
                {mode === 'GROUP' && (
                  <div className={cms.field}>
                    <label htmlFor="ms-cap">Max seats</label>
                    <input
                      id="ms-cap"
                      type="number"
                      min="2"
                      max="50"
                      value={capacity}
                      onChange={(e) => setCapacity(e.target.value)}
                    />
                  </div>
                )}
                <div className={cms.field}>
                  <label htmlFor="ms-fee">Fee (INR, 0 for free)</label>
                  <input
                    id="ms-fee"
                    type="number"
                    min="0"
                    value={feeInr}
                    onChange={(e) => setFeeInr(e.target.value)}
                  />
                </div>
                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="ms-url">Google Meet / Zoom URL</label>
                  <input
                    id="ms-url"
                    type="url"
                    value={meetingUrl}
                    onChange={(e) => setMeetingUrl(e.target.value)}
                    placeholder="https://meet.google.com/abc-defg-hij"
                    required
                  />
                </div>
                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="ms-notes">Preparation notes (optional)</label>
                  <input
                    id="ms-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Bring 2 completed chart drills or 30d+ journal setups"
                  />
                </div>
              </div>
              <button type="submit" className={`${cms.btn} ${cms.btnPrimary}`} disabled={creating}>
                <Plus size={16} weight="bold" aria-hidden="true" />
                <span>{creating ? 'Publishing…' : 'Publish Slot'}</span>
              </button>
            </form>

            <section className={cms.panel}>
              <h2 style={{ fontSize: '1.2rem', marginBottom: '12px' }}>
                Published Slots &amp; Student Bookings{hasLoaded ? ` (${slots.length})` : ''}
              </h2>
              {fetching && !hasLoaded ? (
                <CardsSkeleton count={2} />
              ) : slots.length === 0 ? (
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  No mentorship slots created yet.
                </p>
              ) : (
                <div className={cms.stack} style={{ gap: '14px' }}>
                  {slotsPg.pageItems.map((s) => (
                    <article
                      key={s.id}
                      style={{
                        border: '1px solid var(--color-outline-variant)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '16px',
                        backgroundColor: 'var(--color-surface-low)',
                      }}
                    >
                      <div className={cms.rowBetween} style={{ marginBottom: '10px' }}>
                        <div>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}>
                            <span className={`${cms.badge} ${cms.badgeSuccess}`}>{s.mode}</span>
                            <span className={`${cms.badge} ${cms.badgeOutline} tabular`}>
                              {s.bookings.length}/{s.capacity} booked
                            </span>
                            <span className={`${cms.badge} ${cms.badgeOutline} tabular`}>
                              {s.feeInr === 0 ? 'Free' : `₹${Number(s.feeInr).toLocaleString('en-IN')}`}
                            </span>
                          </div>
                          <strong>{s.title}</strong>
                          <div className={cms.muted} style={{ fontSize: '0.82rem', display: 'flex', gap: '10px', marginTop: '2px' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Calendar size={13} />
                              {new Date(s.startsAt).toLocaleString('en-IN')} ({s.durationMin} min)
                            </span>
                          </div>
                        </div>

                        <a
                          href={s.meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                        >
                          Open Link ↗
                        </a>
                      </div>

                      {s.bookings.length === 0 ? (
                        <p className={cms.muted} style={{ marginBottom: 0, fontSize: '0.84rem' }}>
                          No students booked in this slot yet.
                        </p>
                      ) : (
                        <div className={cms.stack} style={{ gap: '10px' }}>
                          {s.bookings.map((b) => (
                            <div
                              key={b.id}
                              style={{
                                backgroundColor: 'var(--color-surface)',
                                border: '1px solid var(--color-outline-variant)',
                                borderRadius: 'var(--radius-xs)',
                                padding: '12px',
                              }}
                            >
                              <div className={cms.rowBetween} style={{ marginBottom: '6px' }}>
                                <div>
                                  <strong>{b.studentName}</strong> ({b.studentEmail})
                                </div>
                                <span className={`${cms.badge} ${cms.badgeOutline}`}>{b.status}</span>
                              </div>
                              <p style={{ fontSize: '0.86rem', marginBottom: '8px' }}>
                                <strong>Student Goal:</strong> {b.goalNote}
                              </p>
                              <div className={cms.field} style={{ marginBottom: '8px' }}>
                                <label htmlFor={`lp-${b.id}`}>Personalized Learning Plan</label>
                                <textarea
                                  id={`lp-${b.id}`}
                                  rows={2}
                                  value={
                                    planDrafts[b.id] !== undefined
                                      ? planDrafts[b.id]
                                      : b.learningPlanText || ''
                                  }
                                  onChange={(e) =>
                                    setPlanDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                                  }
                                  placeholder="Recommended modules, 30d+ exercises, and journal checklist…"
                                />
                              </div>
                              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  onClick={() => handleSaveLearningPlan(b.id, false)}
                                  className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                >
                                  Save Learning Plan
                                </button>
                                {b.status !== 'COMPLETED' && (
                                  <button
                                    type="button"
                                    onClick={() => handleSaveLearningPlan(b.id, true)}
                                    className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                                  >
                                    Save &amp; Mark Completed
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
              <Pagination
                page={slotsPg.page}
                totalPages={slotsPg.totalPages}
                totalItems={slotsPg.totalItems}
                pageSize={slotsPg.pageSize}
                pageSizeOptions={[5, 10, 20]}
                onPageChange={slotsPg.setPage}
                onPageSizeChange={slotsPg.setPageSize}
                itemLabel="slots"
                idPrefix="mentorship-slots-pg"
                standalone
              />
            </section>
          </div>
        )}
    </div>
  );
}
