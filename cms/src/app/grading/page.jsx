'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import * as Tabs from '@radix-ui/react-tabs';
import * as Dialog from '@radix-ui/react-dialog';
import { FileText, X } from '@phosphor-icons/react';
import { PageHeaderSkeleton, TableSkeleton, TabsSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, peekApiCache, peekMemoryCache } from '../../lib/api-client';
import cms from '../../styles/cms.module.css';

const DEFAULT_CRITERIA = [
  { key: 'trend', label: 'Trend reading', maxMarks: 20 },
  { key: 'setup', label: 'Setup quality', maxMarks: 20 },
  { key: 'entry', label: 'Entry timing', maxMarks: 20 },
  { key: 'risk', label: 'Risk and stop-loss', maxMarks: 20 },
  { key: 'exit', label: 'Exit discipline', maxMarks: 20 },
];

/**
 * Educator 5x20 Rubric Grading & Margin Feedback Studio (/grading).
 */
export default function GradingStudioPage() {
  const { user, loading } = useAuth();
  const roles = user?.roles || [];
  const canGrade =
    roles.includes('EDUCATOR') || roles.includes('QUALITY_MANAGER') || roles.includes('ADMIN');

  const [statusFilter, setStatusFilter] = useState('SUBMITTED');
  const [submissions, setSubmissions] = useState(
    () => peekMemoryCache('/assessments/grading-queue?status=SUBMITTED')?.submissions || []
  );
  const [quizAttempts, setQuizAttempts] = useState(
    () => peekMemoryCache('/assessments/quiz-attempts/queue')?.attempts || []
  );
  const [fetching, setFetching] = useState(
    () => !peekMemoryCache('/assessments/grading-queue?status=SUBMITTED')
  );
  const [hasLoaded, setHasLoaded] = useState(
    () => Boolean(peekMemoryCache('/assessments/grading-queue?status=SUBMITTED'))
  );
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Active submission evaluation modal state
  const [selectedSub, setSelectedSub] = useState(null);
  const [scores, setScores] = useState({});
  const [marginFeedback, setMarginFeedback] = useState('');
  const [resubmitRequested, setResubmitRequested] = useState(false);
  const [savingEval, setSavingEval] = useState(false);

  // Active descriptive quiz attempt modal state
  const [selectedAttempt, setSelectedAttempt] = useState(null);
  const [quizGrades, setQuizGrades] = useState({});

  const subPg = usePagination(submissions, { initialPageSize: 6, resetKey: statusFilter });
  const quizPg = usePagination(quizAttempts, { initialPageSize: 6 });

  const loadQueue = useCallback(async () => {
    const qs = statusFilter ? `?status=${statusFilter}` : '';
    const subPath = `/assessments/grading-queue${qs}`;
    const cachedSub = peekApiCache(subPath);
    const cachedQz = peekApiCache('/assessments/quiz-attempts/queue');
    if (cachedSub) {
      setSubmissions(cachedSub.submissions || []);
      setQuizAttempts(cachedQz?.attempts || []);
      setFetching(false);
      setHasLoaded(true);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const [subRes, qzRes] = await Promise.all([
        apiRequest(subPath),
        apiRequest('/assessments/quiz-attempts/queue').catch(() => ({ attempts: [] })),
      ]);
      setSubmissions(subRes.submissions || []);
      setQuizAttempts(qzRes.attempts || []);
      setHasLoaded(true);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load grading queue.');
    } finally {
      setFetching(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (user && canGrade) {
      loadQueue();
    } else if (!loading) {
      setFetching(false);
    }
  }, [user, canGrade, loading, loadQueue]);

  function openEvaluateModal(sub) {
    setSelectedSub(sub);
    const criteria =
      Array.isArray(sub.assignment?.rubric?.criteria) && sub.assignment.rubric.criteria.length
        ? sub.assignment.rubric.criteria
        : DEFAULT_CRITERIA;
    const initialScores = {};
    for (const c of criteria) {
      initialScores[c.key] = 16;
    }
    setScores(initialScores);
    setMarginFeedback('');
    setResubmitRequested(false);
  }

  async function handlePublishGrade(e) {
    e.preventDefault();
    if (!selectedSub) return;
    setSavingEval(true);
    setErrorMsg('');
    setNotice('');

    const criteria =
      Array.isArray(selectedSub.assignment?.rubric?.criteria) &&
      selectedSub.assignment.rubric.criteria.length
        ? selectedSub.assignment.rubric.criteria
        : DEFAULT_CRITERIA;

    const rubricScores = criteria.map((c) => ({
      criterionKey: c.key,
      label: c.label,
      maxMarks: c.maxMarks || 20,
      marksAwarded: Number(scores[c.key] ?? 0),
    }));

    try {
      await apiRequest(`/assessments/submissions/${selectedSub.id}/evaluate`, {
        method: 'POST',
        body: {
          rubricScores,
          marginFeedback: marginFeedback.trim(),
          resubmitRequested,
          isPublished: true,
        },
      });
      setNotice(
        resubmitRequested
          ? 'Resubmission requested with educator feedback.'
          : 'Grade and margin feedback published to student.'
      );
      setSelectedSub(null);
      await loadQueue();
    } catch (err) {
      setErrorMsg(err.message || 'Could not save evaluation.');
    } finally {
      setSavingEval(false);
    }
  }

  async function handleGradeDescriptiveQuiz(e) {
    e.preventDefault();
    if (!selectedAttempt) return;
    setSavingEval(true);
    setErrorMsg('');
    try {
      const descriptiveQns = selectedAttempt.quiz.questions.filter(
        (q) => q.type === 'DESCRIPTIVE'
      );
      const grades = descriptiveQns.map((q) => ({
        questionId: q.id,
        marksAwarded: Number(quizGrades[q.id]?.marks ?? 0),
        graderComment: quizGrades[q.id]?.comment || '',
      }));
      await apiRequest(`/assessments/quiz-attempts/${selectedAttempt.id}/grade`, {
        method: 'POST',
        body: { grades },
      });
      setNotice('Quiz attempt graded and student notified.');
      setSelectedAttempt(null);
      await loadQueue();
    } catch (err) {
      setErrorMsg(err.message || 'Could not grade descriptive quiz.');
    } finally {
      setSavingEval(false);
    }
  }

  const totalPreview = selectedSub
    ? (Array.isArray(selectedSub.assignment?.rubric?.criteria) &&
      selectedSub.assignment.rubric.criteria.length
        ? selectedSub.assignment.rubric.criteria
        : DEFAULT_CRITERIA
      ).reduce((sum, c) => sum + Number(scores[c.key] ?? 0), 0)
    : 0;

  return (
    <div className={cms.container}>
        {loading || (fetching && !hasLoaded) ? (
          <div className={cms.stack}>
            <PageHeaderSkeleton withAction={false} />
            <TabsSkeleton count={2} />
            <TableSkeleton columns={5} rows={5} />
          </div>
        ) : !user || !canGrade ? (
          <div className={cms.cardBox}>
            <h1 className={cms.pageTitle}>Educator role required</h1>
            <p className={cms.muted}>Sign in with a verified Educator, Quality Manager, or Admin account.</p>
            <Link href="/" className={`${cms.btn} ${cms.btnPrimary}`}>
              Studio Overview
            </Link>
          </div>
        ) : (
          <div className={cms.stack}>
            <div className={cms.pageHead}>
              <div>
                <h1 className={cms.pageTitle}>Educator Grading &amp; Feedback</h1>
                <p className={cms.muted} style={{ marginBottom: 0 }}>
                  Score student chart assignments across the 5×20 rubric and publish margin notes.
                </p>
              </div>
            </div>

            {notice && (
              <div className={cms.noticeBox} role="status">
                {notice}
              </div>
            )}
            {errorMsg && (
              <div className={cms.errorBox} role="alert">
                {errorMsg}
              </div>
            )}

            <Tabs.Root defaultValue="assignments">
              <Tabs.List className={cms.tabsList}>
                <Tabs.Trigger value="assignments" className={cms.tabTrigger}>
                  Assignment Submissions ({submissions.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="quizzes" className={cms.tabTrigger}>
                  Descriptive Quizzes ({quizAttempts.length})
                </Tabs.Trigger>
              </Tabs.List>

              <Tabs.Content value="assignments">
                <div className={cms.panel}>
                  <div className={cms.rowBetween} style={{ marginBottom: '14px' }}>
                    <h2 style={{ fontSize: '1.15rem' }}>Student Submissions Queue</h2>
                    <select
                      aria-label="Filter submissions by status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      style={{
                        minHeight: '38px',
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--color-outline-variant)',
                      }}
                    >
                      <option value="">All statuses</option>
                      <option value="SUBMITTED">SUBMITTED (Pending)</option>
                      <option value="RESUBMIT_REQUESTED">RESUBMIT_REQUESTED</option>
                      <option value="GRADED">GRADED</option>
                    </select>
                  </div>

                  {submissions.length === 0 ? (
                    <p className={cms.muted} style={{ marginBottom: 0 }}>
                      No submissions match this status filter.
                    </p>
                  ) : (
                    <div className={cms.tableWrap}>
                      <table className={cms.table}>
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>Assignment &amp; Course</th>
                            <th>Attempt</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {subPg.pageItems.map((sub) => (
                            <tr key={sub.id}>
                              <td>
                                <strong>{sub.user?.profile?.fullName || sub.user?.email}</strong>
                                <div className={cms.muted} style={{ fontSize: '0.78rem' }}>
                                  {sub.user?.email}
                                </div>
                              </td>
                              <td>
                                <strong>{sub.assignment?.title}</strong>
                                <div className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                  {sub.assignment?.course?.title}
                                </div>
                              </td>
                              <td className="tabular">#{sub.attemptNo}</td>
                              <td>
                                <span
                                  className={`${cms.badge} ${
                                    sub.status === 'GRADED'
                                      ? cms.badgeSuccess
                                      : sub.status === 'RESUBMIT_REQUESTED'
                                      ? cms.badgeWarn
                                      : cms.badgeOutline
                                  }`}
                                >
                                  {sub.status}
                                </span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => openEvaluateModal(sub)}
                                  className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                                >
                                  Review &amp; Grade
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <Pagination
                    page={subPg.page}
                    totalPages={subPg.totalPages}
                    totalItems={subPg.totalItems}
                    pageSize={subPg.pageSize}
                    pageSizeOptions={[6, 12, 24]}
                    onPageChange={subPg.setPage}
                    onPageSizeChange={subPg.setPageSize}
                    itemLabel="submissions"
                    idPrefix="grading-sub-pg"
                  />
                </div>
              </Tabs.Content>

              <Tabs.Content value="quizzes">
                <div className={cms.panel}>
                  <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>
                    Submitted Descriptive Quiz Attempts
                  </h2>
                  {quizAttempts.length === 0 ? (
                    <p className={cms.muted} style={{ marginBottom: 0 }}>
                      No descriptive quiz attempts awaiting grading.
                    </p>
                  ) : (
                    <div className={cms.tableWrap}>
                      <table className={cms.table}>
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>Quiz &amp; Course</th>
                            <th>Auto Score</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {quizPg.pageItems.map((att) => (
                            <tr key={att.id}>
                              <td>{att.user?.profile?.fullName || att.user?.email}</td>
                              <td>
                                <strong>{att.quiz?.title}</strong>
                                <div className={cms.muted} style={{ fontSize: '0.8rem' }}>
                                  {att.quiz?.course?.title}
                                </div>
                              </td>
                              <td className="tabular">
                                {att.scoreMarks}/{att.maxMarks}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedAttempt(att);
                                    setQuizGrades({});
                                  }}
                                  className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                                >
                                  Grade Answers
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <Pagination
                    page={quizPg.page}
                    totalPages={quizPg.totalPages}
                    totalItems={quizPg.totalItems}
                    pageSize={quizPg.pageSize}
                    pageSizeOptions={[6, 12, 24]}
                    onPageChange={quizPg.setPage}
                    onPageSizeChange={quizPg.setPageSize}
                    itemLabel="attempts"
                    idPrefix="grading-quiz-pg"
                  />
                </div>
              </Tabs.Content>
            </Tabs.Root>

            {/* 5x20 Evaluation Modal */}
            <Dialog.Root
              open={Boolean(selectedSub)}
              onOpenChange={(open) => {
                if (!open) setSelectedSub(null);
              }}
            >
              <Dialog.Portal>
                <Dialog.Overlay className={cms.dialogOverlay} />
                <Dialog.Content className={cms.dialogContent}>
                  {selectedSub && (
                    <form onSubmit={handlePublishGrade}>
                      <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
                        <Dialog.Title asChild>
                          <h2 style={{ fontSize: '1.22rem' }}>{selectedSub.assignment?.title}</h2>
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

                      <div
                        style={{
                          backgroundColor: 'var(--color-surface-low)',
                          border: '1px solid var(--color-outline-variant)',
                          borderRadius: 'var(--radius-sm)',
                          padding: '12px',
                          marginBottom: '14px',
                          fontSize: '0.9rem',
                        }}
                      >
                        <strong style={{ display: 'block', marginBottom: '4px' }}>
                          Student ({selectedSub.user?.profile?.fullName || selectedSub.user?.email}):
                        </strong>
                        <p style={{ marginBottom: selectedSub.attachments?.length ? '8px' : 0, whiteSpace: 'pre-wrap' }}>
                          {selectedSub.contentText || 'No text notes submitted.'}
                        </p>
                        {selectedSub.attachments?.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            {selectedSub.attachments.map((att) => (
                              <a
                                key={att.id}
                                href={att.downloadUrl || '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                              >
                                <FileText size={14} />
                                <span>{att.fileName}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <strong>5×20 Rubric Scoring</strong>
                        <strong className="tabular" style={{ color: 'var(--color-primary)' }}>
                          Total: {totalPreview} / {selectedSub.assignment?.maxMarks || 100}
                        </strong>
                      </div>

                      <div className={cms.gridTwo}>
                        {(Array.isArray(selectedSub.assignment?.rubric?.criteria) &&
                        selectedSub.assignment.rubric.criteria.length
                          ? selectedSub.assignment.rubric.criteria
                          : DEFAULT_CRITERIA
                        ).map((c) => (
                          <div key={c.key} className={cms.field} style={{ marginBottom: '8px' }}>
                            <label htmlFor={`rub-${c.key}`}>
                              {c.label} (max {c.maxMarks})
                            </label>
                            <input
                              id={`rub-${c.key}`}
                              type="number"
                              min={0}
                              max={c.maxMarks}
                              value={scores[c.key] ?? 0}
                              onChange={(e) =>
                                setScores((prev) => ({ ...prev, [c.key]: e.target.value }))
                              }
                              required
                            />
                          </div>
                        ))}
                      </div>

                      <div className={cms.field} style={{ marginTop: '8px' }}>
                        <label htmlFor="eval-margin">
                          Educator Margin Feedback (shown in Rani pink to student)
                        </label>
                        <textarea
                          id="eval-margin"
                          rows={3}
                          value={marginFeedback}
                          onChange={(e) => setMarginFeedback(e.target.value)}
                          placeholder="Specific feedback on trend read, entry trigger, stop invalidation, and exit discipline…"
                          required
                        />
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem', marginBottom: '14px' }}>
                        <input
                          type="checkbox"
                          checked={resubmitRequested}
                          onChange={(e) => setResubmitRequested(e.target.checked)}
                        />
                        <span>Request student resubmission instead of final pass</span>
                      </label>

                      <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                        <Dialog.Close asChild>
                          <button type="button" className={`${cms.btn} ${cms.btnSecondary}`}>
                            Cancel
                          </button>
                        </Dialog.Close>
                        <button
                          type="submit"
                          disabled={savingEval}
                          className={`${cms.btn} ${cms.btnPrimary}`}
                        >
                          {savingEval ? 'Publishing…' : 'Publish Evaluation'}
                        </button>
                      </div>
                    </form>
                  )}
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>

            {/* Descriptive Quiz Grading Modal */}
            <Dialog.Root
              open={Boolean(selectedAttempt)}
              onOpenChange={(open) => {
                if (!open) setSelectedAttempt(null);
              }}
            >
              <Dialog.Portal>
                <Dialog.Overlay className={cms.dialogOverlay} />
                <Dialog.Content className={cms.dialogContent}>
                  {selectedAttempt && (
                    <form onSubmit={handleGradeDescriptiveQuiz}>
                      <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
                        <Dialog.Title asChild>
                          <h2 style={{ fontSize: '1.2rem' }}>{selectedAttempt.quiz?.title}</h2>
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

                      {selectedAttempt.quiz.questions
                        .filter((q) => q.type === 'DESCRIPTIVE')
                        .map((q) => {
                          const ans = selectedAttempt.answers.find((a) => a.questionId === q.id);
                          return (
                            <div
                              key={q.id}
                              style={{
                                border: '1px solid var(--color-outline-variant)',
                                borderRadius: 'var(--radius-sm)',
                                padding: '12px',
                                marginBottom: '12px',
                              }}
                            >
                              <strong>{q.prompt} (max {q.marks})</strong>
                              <p className={cms.muted} style={{ margin: '6px 0' }}>
                                Student answer: {ans?.descriptiveText || '—'}
                              </p>
                              <div className={cms.field} style={{ marginBottom: 0 }}>
                                <label htmlFor={`qg-${q.id}`}>Marks awarded</label>
                                <input
                                  id={`qg-${q.id}`}
                                  type="number"
                                  min={0}
                                  max={q.marks}
                                  value={quizGrades[q.id]?.marks ?? 0}
                                  onChange={(e) =>
                                    setQuizGrades((prev) => ({
                                      ...prev,
                                      [q.id]: { ...prev[q.id], marks: e.target.value },
                                    }))
                                  }
                                />
                              </div>
                            </div>
                          );
                        })}

                      <button type="submit" disabled={savingEval} className={`${cms.btn} ${cms.btnPrimary}`}>
                        {savingEval ? 'Saving…' : 'Finalize Quiz Grade'}
                      </button>
                    </form>
                  )}
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        )}
    </div>
  );
}
