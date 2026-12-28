'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  ArrowSquareOut,
  Calendar,
  Certificate,
  CheckCircle,
  Circle,
  Clock,
  DownloadSimple,
  Lock,
  Play,
  ShieldCheck,
  UploadSimple,
} from '@phosphor-icons/react';
import TopBar from '../../../components/TopBar';
import LoopBar from '../../../components/LoopBar';
import Footer from '../../../components/Footer';
import LessonPlayer from '../../../components/LessonPlayer';
import { ClassroomSkeleton, PageShellSkeleton } from '../../../components/Skeleton';
import { useAuth } from '../../../lib/auth-context';
import { apiRequest, peekApiCache, uploadFileWithPresign } from '../../../lib/api-client';
import { replaceRouteUrlWithoutScrollReset } from '../../../lib/scroll-state';
import ui from '../../../styles/ui.module.css';
import player from './page.module.css';

function renderInlineMarkdown(text, keyPrefix) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={`${keyPrefix}-b-${idx}`}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function renderStudyNotes(markdown) {
  const lines = String(markdown || '').split(/\r?\n/);
  const nodes = [];
  let listItems = [];

  const flushList = (keyIdx) => {
    if (listItems.length === 0) return;
    nodes.push(
      <ul key={`ul-${keyIdx}`} className={player.notesList}>
        {listItems.map((item, idx) => (
          <li key={`li-${keyIdx}-${idx}`}>{renderInlineMarkdown(item, `li-${keyIdx}-${idx}`)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      listItems.push(line.slice(2).trim());
      return;
    }
    flushList(idx);
    if (line.startsWith('### ')) {
      nodes.push(
        <h3 key={`h3-${idx}`} className={player.notesHeading}>
          {renderInlineMarkdown(line.slice(4), `h3-${idx}`)}
        </h3>
      );
    } else if (line.startsWith('## ')) {
      nodes.push(
        <h3 key={`h2-${idx}`} className={player.notesHeading}>
          {renderInlineMarkdown(line.slice(3), `h2-${idx}`)}
        </h3>
      );
    } else if (line.startsWith('# ')) {
      nodes.push(
        <h3 key={`h1-${idx}`} className={player.notesHeading}>
          {renderInlineMarkdown(line.slice(2), `h1-${idx}`)}
        </h3>
      );
    } else {
      nodes.push(
        <p key={`p-${idx}`} className={player.notesPara}>
          {renderInlineMarkdown(line, `p-${idx}`)}
        </p>
      );
    }
  });
  flushList(lines.length);
  return nodes;
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function LessonPlayerInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = typeof params?.slug === 'string' ? params.slug : '';
  const requestedLessonId = searchParams.get('lesson') || '';
  const requestedTab = searchParams.get('tab') || 'curriculum';

  const { user, loading: authLoading } = useAuth();
  const videoStageRef = useRef(null);
  const workspaceRef = useRef(null);
  const initialRequestedLessonRef = useRef(requestedLessonId);
  const syncedUrlLessonRef = useRef(requestedLessonId);

  const [activeTab, setActiveTab] = useState(requestedTab);
  const [classroom, setClassroom] = useState(null);
  const [activeLessonId, setActiveLessonId] = useState('');
  const [playback, setPlayback] = useState(null);
  const [playbackError, setPlaybackError] = useState('');
  const [loadingClassroom, setLoadingClassroom] = useState(true);
  const [classroomError, setClassroomError] = useState('');

  const [progressMap, setProgressMap] = useState({});
  const [notesMap, setNotesMap] = useState({});
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaveState, setNoteSaveState] = useState('idle'); // 'idle' | 'pending' | 'saving' | 'saved' | 'error'
  const noteAutoTimerRef = useRef(null);
  const latestLessonIdRef = useRef('');
  const lastAutoSavedPosRef = useRef({ lessonId: '', sec: -1, at: 0 });
  const latestPosRef = useRef(0);
  const [savingProgress, setSavingProgress] = useState(false);
  const [positionSec, setPositionSec] = useState(0);
  const [timestampStatus, setTimestampStatus] = useState('');
  const [notice, setNotice] = useState('');

  // Milestone 4 states
  const [liveSessions, setLiveSessions] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [certEligibility, setCertEligibility] = useState(null);
  const [discussions, setDiscussions] = useState([]);

  // Community Q&A states
  const [discTitle, setDiscTitle] = useState('');
  const [discBody, setDiscBody] = useState('');
  const [discAtts, setDiscAtts] = useState([]);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [postingDisc, setPostingDisc] = useState(false);

  // Assignment draft state keyed by assignmentId
  const [subDrafts, setSubDrafts] = useState({});
  const [subAttachments, setSubAttachments] = useState({});
  const [submittingAsgId, setSubmittingAsgId] = useState('');

  // Active timed quiz attempt state
  const [activeQuizSession, setActiveQuizSession] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizSecondsLeft, setQuizSecondsLeft] = useState(0);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [claimingCert, setClaimingCert] = useState(false);
  const [tabNotice, setTabNotice] = useState('');
  const [tabError, setTabError] = useState('');

  const loadCourseExtras = useCallback(async (courseId) => {
    if (!courseId) return;
    const [sessRes, asgRes, quizRes, certRes, discRes] = await Promise.all([
      apiRequest(`/live/courses/${courseId}/sessions`).catch(() => ({ sessions: [] })),
      apiRequest(`/assessments/courses/${courseId}/assignments`).catch(() => ({ assignments: [] })),
      apiRequest(`/assessments/courses/${courseId}/quizzes`).catch(() => ({ quizzes: [] })),
      apiRequest(`/certificates/eligibility/${courseId}`).catch(() => null),
      apiRequest(`/community/courses/${courseId}/discussions`).catch(() => ({ discussions: [] })),
    ]);
    setLiveSessions(sessRes.sessions || []);
    setAssignments(asgRes.assignments || []);
    setQuizzes(quizRes.quizzes || []);
    setCertEligibility(certRes);
    setDiscussions(discRes.discussions || []);
  }, []);

  const loadClassroom = useCallback(async () => {
    if (!slug) return;
    const path = `/learning/courses/${slug}`;
    const cached = peekApiCache(path);
    const applyClassroom = (res) => {
      setClassroom(res);
      setProgressMap(res.progressByLesson || {});
      setNotesMap(res.notesByLesson || {});

      const allLessons = (res.course?.modules || []).flatMap((m) => m.lessons || []);
      const wantedId = initialRequestedLessonRef.current;
      const preferred =
        allLessons.find((l) => l.id === wantedId) ||
        allLessons.find((l) => !(res.progressByLesson || {})[l.id]?.isCompleted) ||
        allLessons[0];
      if (preferred) {
        setActiveLessonId((prev) => prev || preferred.id);
      }
    };

    if (cached?.course) {
      applyClassroom(cached);
      setLoadingClassroom(false);
      loadCourseExtras(cached.course.id);
    } else {
      setLoadingClassroom(true);
    }
    setClassroomError('');
    try {
      const res = await apiRequest(path);
      if (!cached?.course || res !== cached) {
        applyClassroom(res);
      }
      // Load secondary tabs (Live, Assignments, Quizzes, Certificate, Q&A) without blocking the video stage
      loadCourseExtras(res.course.id);
    } catch (err) {
      if (!cached?.course) {
        setClassroomError(err.message || 'Could not open course classroom.');
      }
    } finally {
      setLoadingClassroom(false);
    }
  }, [slug, loadCourseExtras]);

  useEffect(() => {
    if (user) {
      loadClassroom();
    } else if (!authLoading) {
      setLoadingClassroom(false);
    }
  }, [user, authLoading, loadClassroom]);

  // Countdown tick for active timed quiz
  useEffect(() => {
    if (!activeQuizSession?.attempt?.expiresAt) return;
    const updateTick = () => {
      const msLeft = new Date(activeQuizSession.attempt.expiresAt).getTime() - Date.now();
      setQuizSecondsLeft(Math.max(0, Math.floor(msLeft / 1000)));
    };
    updateTick();
    const interval = setInterval(updateTick, 1000);
    return () => clearInterval(interval);
  }, [activeQuizSession]);

  const flatLessons = useMemo(() => {
    if (!classroom?.course?.modules) return [];
    return classroom.course.modules.flatMap((mod) =>
      (mod.lessons || []).map((l) => ({ ...l, moduleTitle: mod.title }))
    );
  }, [classroom]);

  const selectLesson = useCallback(
    (lessonId) => {
      if (!lessonId) return;
      syncedUrlLessonRef.current = lessonId;
      setActiveLessonId(lessonId);
      setActiveTab('curriculum');
      if (slug && typeof window !== 'undefined') {
        const qs = new URLSearchParams(window.location.search);
        qs.set('lesson', lessonId);
        replaceRouteUrlWithoutScrollReset(`${window.location.pathname}?${qs.toString()}`);
      }
      if (videoStageRef.current) {
        const rect = videoStageRef.current.getBoundingClientRect();
        if (rect.top < 72 || rect.bottom > window.innerHeight + 120) {
          videoStageRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    },
    [slug]
  );

  useEffect(() => {
    if (!requestedLessonId || !flatLessons.length) return;
    if (typeof window !== 'undefined') {
      const windowLessonNow = new URLSearchParams(window.location.search).get('lesson') || '';
      if (windowLessonNow && requestedLessonId !== windowLessonNow) {
        return;
      }
    }
    if (requestedLessonId === syncedUrlLessonRef.current) return;
    if (flatLessons.some((l) => l.id === requestedLessonId)) {
      syncedUrlLessonRef.current = requestedLessonId;
      setActiveLessonId(requestedLessonId);
    }
  }, [requestedLessonId, flatLessons]);

  const activeIndex = flatLessons.findIndex((l) => l.id === activeLessonId);
  const activeLesson = activeIndex >= 0 ? flatLessons[activeIndex] : null;
  const prevLesson = activeIndex > 0 ? flatLessons[activeIndex - 1] : null;
  const nextLesson =
    activeIndex >= 0 && activeIndex < flatLessons.length - 1 ? flatLessons[activeIndex + 1] : null;

  useEffect(() => {
    latestLessonIdRef.current = activeLesson?.id || '';
  }, [activeLesson?.id]);

  useEffect(() => {
    if (!activeLesson) return;
    let active = true;
    if (noteAutoTimerRef.current) {
      clearTimeout(noteAutoTimerRef.current);
      noteAutoTimerRef.current = null;
    }
    const playbackPath = `/lessons/${activeLesson.id}/playback`;
    const cachedPlayback = peekApiCache(playbackPath);
    if (cachedPlayback?.playback) {
      setPlayback(cachedPlayback.playback);
    } else {
      setPlayback(null);
    }
    setPlaybackError('');
    setNotice('');
    setNoteDraft(notesMap[activeLesson.id] || '');
    setNoteSaveState('idle');
    const initialPos = progressMap[activeLesson.id]?.lastPositionSec || 0;
    latestPosRef.current = initialPos;
    lastAutoSavedPosRef.current = { lessonId: activeLesson.id, sec: initialPos, at: 0 };
    setPositionSec(initialPos);
    setTimestampStatus(initialPos > 0 ? `Resuming at ${formatTime(initialPos)}` : 'Auto-saving playback progress');

    apiRequest(playbackPath)
      .then((res) => {
        if (active) setPlayback(res.playback);
      })
      .catch((err) => {
        if (active) setPlaybackError(err.message || 'Video playback unavailable.');
      });

    return () => {
      active = false;
    };
  }, [activeLesson?.id]);

  async function saveProgress({
    nextPos,
    completed,
    silent = false,
    targetLessonId = '',
    keepalive = false,
  }) {
    const lessonId = targetLessonId || activeLesson?.id;
    if (!lessonId) return;
    if (!silent) {
      setSavingProgress(true);
      setNotice('');
    }
    try {
      const payload = {
        ...(nextPos !== undefined ? { lastPositionSec: Math.max(0, Math.floor(nextPos)) } : {}),
        ...(completed !== undefined ? { isCompleted: Boolean(completed) } : {}),
      };
      const res = await apiRequest(`/lessons/${lessonId}/progress`, {
        method: 'PUT',
        body: payload,
        keepalive,
      });
      setProgressMap((prev) => ({
        ...prev,
        [lessonId]: res.progress,
      }));
      if (nextPos !== undefined && latestLessonIdRef.current === lessonId) {
        setPositionSec(res.progress.lastPositionSec);
        latestPosRef.current = res.progress.lastPositionSec;
        setTimestampStatus(`Saved at ${formatTime(res.progress.lastPositionSec)}`);
      }
      if (!silent) {
        setNotice(
          completed === true
            ? 'Lesson marked complete.'
            : completed === false
            ? 'Lesson completion cleared.'
            : `Saved resume timestamp at ${formatTime(res.progress.lastPositionSec)}.`
        );
      }
      if (classroom?.course?.id && completed !== undefined) {
        apiRequest(`/certificates/eligibility/${classroom.course.id}`)
          .then(setCertEligibility)
          .catch(() => {});
      }
    } catch (err) {
      if (!silent) {
        setNotice(err.message || 'Could not save progress.');
      }
    } finally {
      if (!silent) {
        setSavingProgress(false);
      }
    }
  }

  const handleAutoTimeUpdate = useCallback(
    (sec, { forceSave = false } = {}, explicitLessonId = '') => {
      const lessonId = explicitLessonId || latestLessonIdRef.current;
      if (!lessonId) return;
      const floored = Math.max(0, Math.floor(Number(sec) || 0));
      if (latestLessonIdRef.current === lessonId) {
        latestPosRef.current = floored;
        setPositionSec(floored);
      }

      const prev = lastAutoSavedPosRef.current;
      const now = Date.now();
      const sameLesson = prev.lessonId === lessonId;
      const deltaSec = sameLesson ? Math.abs(floored - prev.sec) : floored;
      const elapsedMs = now - prev.at;

      if (floored <= 0 && !forceSave) return;
      if (!forceSave && sameLesson && (deltaSec < 3 || elapsedMs < 2500)) {
        return;
      }
      if (sameLesson && prev.sec === floored) return;

      lastAutoSavedPosRef.current = { lessonId, sec: floored, at: now };
      saveProgress({ nextPos: floored, silent: true, targetLessonId: lessonId });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [classroom?.course?.id]
  );

  useEffect(() => {
    const flushPositionOnHide = (event) => {
      if (
        event?.type !== 'pagehide' &&
        document.visibilityState &&
        document.visibilityState !== 'hidden'
      ) {
        return;
      }
      const lessonId = latestLessonIdRef.current;
      const sec = latestPosRef.current;
      if (lessonId && sec > 0 && lastAutoSavedPosRef.current.sec !== sec) {
        lastAutoSavedPosRef.current = { lessonId, sec, at: Date.now() };
        saveProgress({ nextPos: sec, silent: true, targetLessonId: lessonId, keepalive: true });
      }
    };
    window.addEventListener('pagehide', flushPositionOnHide);
    document.addEventListener('visibilitychange', flushPositionOnHide);
    return () => {
      window.removeEventListener('pagehide', flushPositionOnHide);
      document.removeEventListener('visibilitychange', flushPositionOnHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistNoteContent = useCallback(async (lessonId, content, { silent = true } = {}) => {
    if (!lessonId) return;
    setSavingNote(true);
    setNoteSaveState('saving');
    if (!silent) setNotice('');
    try {
      await apiRequest(`/lessons/${lessonId}/notes`, {
        method: 'PUT',
        body: { content },
      });
      setNotesMap((prev) => ({ ...prev, [lessonId]: content }));
      if (latestLessonIdRef.current === lessonId) {
        setNoteSaveState('saved');
      }
      if (!silent) setNotice('Private study note saved.');
    } catch (err) {
      if (latestLessonIdRef.current === lessonId) {
        setNoteSaveState('error');
      }
      if (!silent) setNotice(err.message || 'Could not save note.');
    } finally {
      setSavingNote(false);
    }
  }, []);

  // Debounced auto-save when the learner types in either note input
  useEffect(() => {
    const lessonId = activeLesson?.id;
    if (!lessonId) return undefined;
    const savedContent = notesMap[lessonId] || '';
    if (noteDraft === savedContent) {
      setNoteSaveState((prev) => (prev === 'pending' ? 'idle' : prev));
      return undefined;
    }

    setNoteSaveState('pending');
    const timer = setTimeout(() => {
      noteAutoTimerRef.current = null;
      persistNoteContent(lessonId, noteDraft, { silent: true });
    }, 850);
    noteAutoTimerRef.current = timer;

    return () => {
      clearTimeout(timer);
      if (noteAutoTimerRef.current === timer) {
        noteAutoTimerRef.current = null;
      }
    };
  }, [activeLesson?.id, noteDraft, notesMap, persistNoteContent]);

  async function handleSaveNote(e) {
    if (e?.preventDefault) e.preventDefault();
    if (!activeLesson) return;
    if (noteAutoTimerRef.current) {
      clearTimeout(noteAutoTimerRef.current);
      noteAutoTimerRef.current = null;
    }
    await persistNoteContent(activeLesson.id, noteDraft, { silent: false });
  }

  async function handleAttendance(sessionId, status) {
    setTabError('');
    setTabNotice('');
    try {
      await apiRequest(`/live/sessions/${sessionId}/attendance`, {
        method: 'POST',
        body: { status },
      });
      setTabNotice(`Attendance marked ${status}.`);
      await loadCourseExtras(classroom.course.id);
    } catch (err) {
      setTabError(err.message || 'Could not update attendance.');
    }
  }

  async function handleUploadAttachment(assignmentId, file) {
    if (!file) return;
    setTabError('');
    try {
      const s3Key = await uploadFileWithPresign(file, 'submissions');
      setSubAttachments((prev) => ({
        ...prev,
        [assignmentId]: [
          ...(prev[assignmentId] || []),
          {
            fileName: file.name,
            s3Key,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
          },
        ],
      }));
      setTabNotice(`Attached "${file.name}". Click Submit Work to send.`);
    } catch (err) {
      setTabError(err.message || 'Attachment upload failed.');
    }
  }

  async function handleSubmitAssignment(assignmentId) {
    setSubmittingAsgId(assignmentId);
    setTabError('');
    setTabNotice('');
    try {
      const text = (subDrafts[assignmentId] || '').trim();
      const attachments = subAttachments[assignmentId] || [];
      await apiRequest(`/assessments/assignments/${assignmentId}/submissions`, {
        method: 'POST',
        body: {
          contentText: text || null,
          status: 'SUBMITTED',
          ...(attachments.length > 0 ? { attachments } : {}),
        },
      });
      setTabNotice('Assignment submitted for educator review.');
      await loadCourseExtras(classroom.course.id);
    } catch (err) {
      setTabError(err.message || 'Could not submit assignment.');
    } finally {
      setSubmittingAsgId('');
    }
  }

  async function handleStartQuiz(quizId) {
    setTabError('');
    setTabNotice('');
    try {
      const res = await apiRequest(`/assessments/quizzes/${quizId}/attempts`, {
        method: 'POST',
      });
      setActiveQuizSession(res);
      setQuizAnswers({});
    } catch (err) {
      setTabError(err.message || 'Could not start quiz.');
    }
  }

  async function handleSubmitQuiz(e) {
    e.preventDefault();
    if (!activeQuizSession) return;
    setSubmittingQuiz(true);
    setTabError('');
    setTabNotice('');
    try {
      const answers = activeQuizSession.quiz.questions.map((qn) => {
        const val = quizAnswers[qn.id];
        return qn.type === 'DESCRIPTIVE'
          ? { questionId: qn.id, descriptiveText: val || '' }
          : { questionId: qn.id, selectedOptionId: val || null };
      });

      const res = await apiRequest(
        `/assessments/quiz-attempts/${activeQuizSession.attempt.id}/submit`,
        {
          method: 'POST',
          body: { answers },
        }
      );
      setActiveQuizSession(null);
      setTabNotice(
        res.attempt.status === 'GRADED'
          ? `Quiz submitted: ${res.attempt.scoreMarks}/${res.attempt.maxMarks} (${
              res.attempt.passed ? 'Passed' : 'Not passed'
            }).`
          : 'Quiz submitted! Descriptive answers queued for educator grading.'
      );
      await loadCourseExtras(classroom.course.id);
    } catch (err) {
      setTabError(err.message || 'Quiz submission failed.');
    } finally {
      setSubmittingQuiz(false);
    }
  }

  async function handleDiscussionImage(file) {
    if (!file) return;
    setTabError('');
    try {
      const uploaded = await uploadFileWithPresign(file, 'discussions');
      setDiscAtts((prev) => [
        ...prev,
        {
          s3Key: uploaded.s3Key,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
          fileName: uploaded.fileName,
        },
      ]);
    } catch (err) {
      setTabError(err.message || 'Could not upload screenshot.');
    }
  }

  async function handleCreateDiscussion(e) {
    e.preventDefault();
    if (!classroom?.course?.id) return;
    setPostingDisc(true);
    setTabError('');
    setTabNotice('');
    try {
      await apiRequest(`/community/courses/${classroom.course.id}/discussions`, {
        method: 'POST',
        body: {
          title: discTitle.trim(),
          body: discBody.trim(),
          ...(discAtts.length
            ? {
                attachments: discAtts.map((a) => ({
                  s3Key: a.s3Key,
                  mimeType: a.mimeType,
                  sizeBytes: a.sizeBytes,
                })),
              }
            : {}),
        },
      });
      setDiscTitle('');
      setDiscBody('');
      setDiscAtts([]);
      setTabNotice('Question posted to course community.');
      await loadCourseExtras(classroom.course.id);
    } catch (err) {
      setTabError(err.message || 'Could not post question.');
    } finally {
      setPostingDisc(false);
    }
  }

  async function handlePostReply(discussionId) {
    const body = (replyDrafts[discussionId] || '').trim();
    if (!body || !classroom?.course?.id) return;
    setTabError('');
    try {
      await apiRequest(`/community/discussions/${discussionId}/replies`, {
        method: 'POST',
        body: { body },
      });
      setReplyDrafts((prev) => ({ ...prev, [discussionId]: '' }));
      await loadCourseExtras(classroom.course.id);
    } catch (err) {
      setTabError(err.message || 'Could not post reply.');
    }
  }

  async function handleToggleLike(discussionId) {
    if (!classroom?.course?.id) return;
    try {
      await apiRequest(`/community/discussions/${discussionId}/like`, { method: 'POST' });
      await loadCourseExtras(classroom.course.id);
    } catch {
      // ignore
    }
  }

  async function handleToggleResolve(discussionId, nextResolved, acceptedReplyId = undefined) {
    if (!classroom?.course?.id) return;
    try {
      await apiRequest(`/community/discussions/${discussionId}/moderate`, {
        method: 'PATCH',
        body: { isResolved: nextResolved, acceptedReplyId },
      });
      await loadCourseExtras(classroom.course.id);
    } catch (err) {
      setTabError(err.message || 'Could not update discussion status.');
    }
  }

  async function handleReportDiscussion(discussionId) {
    setTabError('');
    setTabNotice('');
    try {
      await apiRequest('/community/reports', {
        method: 'POST',
        body: {
          targetType: 'DISCUSSION',
          targetId: discussionId,
          reason: 'Flagged by learner for moderation review (potential stock tip or policy issue).',
        },
      });
      setTabNotice('Report submitted to LearnNEarn moderators.');
    } catch (err) {
      setTabError(err.message || 'Could not submit report.');
    }
  }

  async function handleClaimCertificate(type = 'BASIC') {
    if (!classroom?.course?.id) return;
    setClaimingCert(true);
    setTabError('');
    setTabNotice('');
    try {
      const res = await apiRequest('/certificates/claim', {
        method: 'POST',
        body: { courseId: classroom.course.id, type },
      });
      setTabNotice(`${type === 'PRACTICAL' ? 'Practical' : 'Basic'} certificate issued (${res.certificate.certificateCode})!`);
      await loadCourseExtras(classroom.course.id);
    } catch (err) {
      setTabError(err.message || 'Certificate rules are not yet satisfied.');
    } finally {
      setClaimingCert(false);
    }
  }

  const currentProgress = activeLesson ? progressMap[activeLesson.id] : null;
  const completedCount = flatLessons.filter((l) => progressMap[l.id]?.isCompleted).length;
  const noteStatusText =
    noteSaveState === 'saving'
      ? 'Saving…'
      : noteSaveState === 'pending'
      ? 'Unsaved…'
      : noteSaveState === 'saved'
      ? 'Saved'
      : noteSaveState === 'error'
      ? 'Save failed'
      : '';

  const handleLoopStepSelect = (stepKey) => {
    const stepToTab = {
      learn: 'curriculum',
      practise: 'live',
      review: 'assignments',
      improve: 'quizzes',
    };
    const nextTab = stepToTab[stepKey] || 'curriculum';
    setActiveTab(nextTab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <>
      <TopBar />
      <LoopBar
        activeStep={
          activeTab === 'live'
            ? 'practise'
            : activeTab === 'assignments'
            ? 'review'
            : activeTab === 'quizzes' || activeTab === 'certificate'
            ? 'improve'
            : 'learn'
        }
        onSelectStep={handleLoopStepSelect}
        statusSummary={{
          learn: flatLessons.length ? `${completedCount}/${flatLessons.length} done` : 'Lessons',
          practise: `${liveSessions.length} live`,
          review: `${assignments.length} assignments`,
          improve: `${quizzes.length} quizzes`,
        }}
      />

      <main
        id="main-content"
        data-page-loading={authLoading || loadingClassroom ? 'true' : undefined}
      >
        {authLoading || loadingClassroom ? (
          <div className={ui.container} style={{ padding: '32px var(--gutter-lg) 56px' }}>
            <ClassroomSkeleton />
          </div>
        ) : !user ? (
          <div className={ui.container} style={{ padding: '48px var(--gutter-lg)' }}>
            <div className={ui.cardBox}>
              <h1 style={{ fontSize: '1.45rem', marginBottom: '8px' }}>Sign in required</h1>
              <p className={ui.muted}>Sign in to watch your enrolled lessons and save notes.</p>
              <Link href="/login" className={`${ui.btn} ${ui.btnPrimary}`}>
                Sign in
              </Link>
            </div>
          </div>
        ) : classroomError || !classroom ? (
          <div className={ui.container} style={{ padding: '48px var(--gutter-lg)' }}>
            <div className={ui.cardBox}>
              <Lock size={28} color="var(--color-danger)" style={{ marginBottom: '8px' }} aria-hidden="true" />
              <h1 style={{ fontSize: '1.45rem', marginBottom: '8px' }}>Enrolment required</h1>
              <p className={ui.muted}>
                {classroomError || 'You need an active enrolment to access this programme.'}
              </p>
              <Link href={`/programmes/${slug}`} className={`${ui.btn} ${ui.btnPrimary}`}>
                View programme details &amp; enrol
              </Link>
            </div>
          </div>
        ) : (
          <div className={player.classroomShell}>
            {/* Left Sidebar: Fixed/Sticky Scrollable Course Curriculum */}
            <aside className={player.sidebarCol} aria-label="Course curriculum">
              <div className={player.sidebarHeader}>
                <div className={player.sidebarTitleRow}>
                  <h2 style={{ fontSize: '1.08rem', margin: 0 }}>
                    Course curriculum
                  </h2>
                  <span className={`${ui.badge} ${ui.badgePrimary} tabular`}>
                    {completedCount}/{flatLessons.length}
                  </span>
                </div>
                <p className={ui.muted} style={{ fontSize: '0.8rem', marginBottom: 0 }}>
                  {classroom.course.title}
                </p>
              </div>

              <div className={player.sidebarScrollBody}>
                {classroom.course.modules.map((mod) => (
                  <div key={mod.id} className={player.moduleGroup}>
                    <div className={player.moduleHead}>{mod.title}</div>
                    <div>
                      {mod.lessons.map((lesson) => {
                        const isSelected = lesson.id === activeLessonId;
                        const isDone = Boolean(progressMap[lesson.id]?.isCompleted);
                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => selectLesson(lesson.id)}
                            aria-current={isSelected ? 'true' : undefined}
                            className={`${player.lessonBtn} ${
                              isSelected ? player.lessonBtnActive : ''
                            }`}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: '8px', minWidth: 0 }}>
                              {isDone ? (
                                <CheckCircle size={16} weight="fill" color="var(--color-success)" style={{ flexShrink: 0, marginTop: '2px' }} />
                              ) : (
                                <Circle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                              )}
                              <span>{lesson.title}</span>
                            </span>
                            <span className={`${ui.muted} tabular`} style={{ fontSize: '0.75rem', flexShrink: 0 }}>
                              {formatTime(lesson.durationSec)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </aside>

            {/* Right Main Stage: Video Player (on Curriculum tab) or Focused Workspace Section */}
            <div className={player.stageMainCol}>
              {activeTab === 'curriculum' ? (
                <section
                  ref={videoStageRef}
                  className={player.videoBand}
                  aria-label="Lesson video player"
                >
                  <div className={player.videoInner}>
                    <div className={player.topMeta}>
                      <div className={player.topMetaLinks}>
                        <Link
                          href="/my-learning"
                          style={{ color: 'var(--color-primary-container)', fontSize: '0.82rem', textDecoration: 'underline' }}
                        >
                          ← Back to My Study Desk
                        </Link>
                        {activeLesson?.moduleTitle && (
                          <span style={{ color: '#B8C4CE', fontSize: '0.8rem' }}>
                            {activeLesson.moduleTitle}
                          </span>
                        )}
                      </div>
                      {activeIndex >= 0 && flatLessons.length > 0 && (
                        <span className={player.lessonCounterBadge}>
                          Lesson {activeIndex + 1} of {flatLessons.length}
                        </span>
                      )}
                    </div>

                    {!playbackError &&
                    (playback?.provider === 'YOUTUBE' ||
                      (playback?.provider === 'BACKBLAZE' && playback.streamUrl)) ? (
                      <LessonPlayer
                        key={activeLesson?.id || 'lesson-player'}
                        fullWidth
                        videoId={playback.provider === 'YOUTUBE' ? playback.youtubeId : ''}
                        streamUrl={playback.streamUrl || ''}
                        title={activeLesson?.title || 'Lesson video'}
                        email={user?.email}
                        startSeconds={positionSec}
                        onTimeUpdate={(sec, opts) =>
                          handleAutoTimeUpdate(sec, opts, activeLesson?.id || '')
                        }
                        noteValue={noteDraft}
                        onNoteChange={setNoteDraft}
                        onSaveNote={handleSaveNote}
                        savingNote={savingNote}
                        noteStatusText={noteStatusText}
                      />
                    ) : (
                      <div className={player.stageBox}>
                        {playbackError ? (
                          <div className={player.sandboxStage}>
                            <span className={player.stageIconWrap} aria-hidden="true">
                              <Play size={22} weight="fill" />
                            </span>
                            <h2 style={{ color: '#F7FAF8', fontSize: '1.08rem', margin: 0 }}>
                              {playbackError.toLowerCase().includes('not configured') ||
                              playbackError.toLowerCase().includes('not ready') ||
                              playbackError.toLowerCase().includes('pending')
                                ? 'Video coming soon'
                                : 'Video unavailable'}
                            </h2>
                            <p style={{ color: '#B8C4CE', maxWidth: '46ch', fontSize: '0.88rem', marginBottom: 0 }}>
                              {playbackError.toLowerCase().includes('not configured')
                                ? 'Add a YouTube preview ID or upload a Backblaze B2 video for this lesson in LearnNEarn Studio. Meanwhile, study the notes below.'
                                : playbackError}
                            </p>
                          </div>
                        ) : (
                          <div className={player.sandboxStage}>
                            <h2 style={{ color: '#F7FAF8', fontSize: '1.2rem' }}>{activeLesson?.title}</h2>
                            <p style={{ color: '#B8C4CE', maxWidth: '52ch', marginBottom: 0 }}>
                              {activeLesson?.summary || 'Read the study notes and handouts below.'}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    <div className={player.controlStrip}>
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <button
                          type="button"
                          disabled={savingProgress || !activeLesson}
                          onClick={() =>
                            saveProgress({ completed: !currentProgress?.isCompleted })
                          }
                          className={`${ui.btn} ${
                            currentProgress?.isCompleted ? ui.btnSecondary : ui.btnOnDark
                          } ${ui.btnSm}`}
                        >
                          <CheckCircle
                            size={17}
                            weight={currentProgress?.isCompleted ? 'fill' : 'regular'}
                          />
                          <span>{currentProgress?.isCompleted ? 'Completed' : 'Mark complete'}</span>
                        </button>

                        <span
                          className="tabular"
                          aria-live="polite"
                          style={{ color: '#B8C4CE', fontSize: '0.8rem' }}
                        >
                          {timestampStatus}
                        </span>

                        {notice && <span style={{ color: 'var(--color-primary-container)', fontSize: '0.84rem' }}>{notice}</span>}
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          disabled={!prevLesson}
                          onClick={() => prevLesson && selectLesson(prevLesson.id)}
                          className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                        >
                          <ArrowLeft size={15} aria-hidden="true" />
                          <span>Previous</span>
                        </button>
                        <button
                          type="button"
                          disabled={!nextLesson}
                          onClick={() => nextLesson && selectLesson(nextLesson.id)}
                          className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                        >
                          <span>Next lesson</span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              ) : (
                <div className={player.compactPlayerStrip}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div className={player.topMetaLinks}>
                      <Link
                        href="/my-learning"
                        style={{ color: 'var(--color-primary-container)', fontSize: '0.8rem', textDecoration: 'underline' }}
                      >
                        ← Back to My Study Desk
                      </Link>
                      {activeLesson?.moduleTitle && (
                        <span style={{ color: '#B8C4CE', fontSize: '0.78rem' }}>
                          {activeLesson.moduleTitle}
                        </span>
                      )}
                    </div>
                    <strong style={{ color: '#F7FAF8', fontSize: '0.96rem' }}>
                      {activeLesson?.title || classroom.course.title}
                    </strong>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('curriculum')}
                    className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                  >
                    <Play size={15} weight="fill" aria-hidden="true" />
                    <span>Resume Video Lesson</span>
                  </button>
                </div>
              )}

              {/* Study Workspace Tabs beneath the player */}
              <div
                ref={workspaceRef}
                className={player.workspaceShell}
                style={{ scrollMarginTop: '92px' }}
              >
                {tabError && (
                  <div className={ui.errorBox} role="alert" style={{ marginBottom: '16px' }}>
                    {tabError}
                  </div>
                )}
                {tabNotice && (
                  <div className={ui.noticeBox} role="status" style={{ marginBottom: '16px' }}>
                    {tabNotice}
                  </div>
                )}

                {(activeTab === 'curriculum' || activeTab === 'community') && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <div
                      className={
                        activeLesson?.bodyMarkdown || activeLesson?.resources?.length > 0
                          ? player.twoCol
                          : undefined
                      }
                    >
                      {(activeLesson?.bodyMarkdown || activeLesson?.resources?.length > 0) && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                          {activeLesson?.bodyMarkdown && (
                            <article className={player.panel}>
                              <h2 style={{ fontSize: '1.2rem', marginBottom: '10px' }}>
                                Lesson study notes
                              </h2>
                              <div className={player.notesContent}>
                                {renderStudyNotes(activeLesson.bodyMarkdown)}
                              </div>
                            </article>
                          )}

                          {activeLesson?.resources?.length > 0 && (
                            <article className={player.panel}>
                              <h2 style={{ fontSize: '1.2rem', marginBottom: '10px' }}>
                                Downloadable handouts
                              </h2>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {activeLesson.resources.map((res) => (
                                  <a
                                    key={res.id}
                                    href={res.downloadUrl || '#'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                                    style={{ justifyContent: 'space-between' }}
                                  >
                                    <span>{res.title}</span>
                                    <DownloadSimple size={16} aria-hidden="true" />
                                  </a>
                                ))}
                              </div>
                            </article>
                          )}
                        </div>
                      )}

                      <form className={player.panel} onSubmit={handleSaveNote}>
                        <h2 style={{ fontSize: '1.2rem', marginBottom: '8px' }}>
                          My private notes
                        </h2>
                        <p className={ui.muted} style={{ fontSize: '0.84rem', marginBottom: '10px' }}>
                          Saved privately to your account for this lesson.
                        </p>
                        <div className={ui.field}>
                          <textarea
                            id="lesson-private-note"
                            name="privateNote"
                            rows={5}
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Write your chart observations, invalidation rules, or questions…"
                          />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                          <button
                            type="submit"
                            className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                            disabled={savingNote || !activeLesson}
                          >
                            {savingNote ? 'Saving…' : 'Save private note'}
                          </button>
                          {noteStatusText && (
                            <span className={ui.muted} style={{ fontSize: '0.82rem' }} role="status">
                              {noteStatusText}
                            </span>
                          )}
                        </div>
                      </form>
                    </div>

                    {/* Course Community Q&A inside 1. Learn */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                      <form className={player.panel} onSubmit={handleCreateDiscussion}>
                        <h2 style={{ fontSize: '1.2rem', marginBottom: '6px' }}>
                          Course Q&amp;A ({discussions.length})
                        </h2>
                        <p className={ui.muted} style={{ fontSize: '0.84rem', marginBottom: '12px' }}>
                          Discuss concepts, 30-day+ chart structures, and risk rules. Live stock tips
                          and profit promises are strictly blocked.
                        </p>
                        <div className={ui.field}>
                          <label htmlFor="cm-title">Question title</label>
                          <input
                            id="cm-title"
                            type="text"
                            value={discTitle}
                            onChange={(e) => setDiscTitle(e.target.value)}
                            placeholder="Where should stop-loss invalidation sit on a weekly consolidation?"
                            required
                          />
                        </div>
                        <div className={ui.field}>
                          <label htmlFor="cm-body">Details</label>
                          <textarea
                            id="cm-body"
                            rows={3}
                            value={discBody}
                            onChange={(e) => setDiscBody(e.target.value)}
                            required
                          />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
                            <UploadSimple size={15} />
                            <span>Attach chart image ({discAtts.length})</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              style={{ display: 'none' }}
                              onChange={(e) => handleDiscussionImage(e.target.files?.[0])}
                            />
                          </label>
                          <button type="submit" disabled={postingDisc} className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}>
                            {postingDisc ? 'Posting…' : 'Post Question'}
                          </button>
                        </div>
                      </form>

                      {discussions.length === 0 ? (
                        <div className={player.panel}>
                          <p className={ui.muted} style={{ marginBottom: 0 }}>
                            No discussions started in this course yet.
                          </p>
                        </div>
                      ) : (
                        discussions.map((d) => (
                          <article key={d.id} className={player.panel}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
                              <div>
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '4px' }}>
                                  <strong>{d.title}</strong>
                                  {d.isResolved && (
                                    <span className={`${ui.badge} ${ui.badgeSuccess}`}>Resolved</span>
                                  )}
                                </div>
                                <span className={ui.muted} style={{ fontSize: '0.8rem' }}>
                                  By {d.authorName} · {new Date(d.createdAt).toLocaleString('en-IN')}
                                </span>
                              </div>

                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => handleToggleLike(d.id)}
                                  className={`${ui.btn} ${d.likedByMe ? ui.btnPrimary : ui.btnSecondary} ${ui.btnSm}`}
                                >
                                  Helpful ({d.likesCount})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReportDiscussion(d.id)}
                                  className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                                >
                                  Report
                                </button>
                              </div>
                            </div>

                            <p style={{ marginBottom: '10px', fontSize: '0.94rem' }}>{d.body}</p>

                            {d.attachments?.length > 0 && (
                              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                                {d.attachments.map((att) =>
                                  att.downloadUrl ? (
                                    <a
                                      key={att.id}
                                      href={att.downloadUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={`${ui.badge} ${ui.badgeOutline}`}
                                    >
                                      Chart Attachment ↗
                                    </a>
                                  ) : null
                                )}
                              </div>
                            )}

                            {d.replies?.length > 0 && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', paddingLeft: '14px', borderLeft: '2px solid var(--color-outline-variant)' }}>
                                {d.replies.map((r) => (
                                  <div key={r.id} style={{ fontSize: '0.9rem' }}>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                      <strong>{r.authorName}</strong>
                                      {r.isAcceptedAnswer && (
                                        <span className={`${ui.badge} ${ui.badgeSuccess}`}>Accepted Answer</span>
                                      )}
                                    </div>
                                    <div>{r.body}</div>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                              <input
                                aria-label={`Reply to ${d.title}`}
                                type="text"
                                value={replyDrafts[d.id] || ''}
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({ ...prev, [d.id]: e.target.value }))
                                }
                                placeholder="Write an educational reply…"
                                style={{
                                  flex: 1,
                                  minHeight: '38px',
                                  padding: '6px 10px',
                                  border: '1px solid var(--color-outline-variant)',
                                  borderRadius: 'var(--radius-sm)',
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => handlePostReply(d.id)}
                                className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                              >
                                Reply
                              </button>
                              {!d.isResolved && d.authorId === user?.id && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleResolve(d.id, true)}
                                  className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                                >
                                  Mark Resolved
                                </button>
                              )}
                            </div>
                          </article>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* Section 2: Live Classes */}
                {activeTab === 'live' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {liveSessions.length === 0 ? (
                      <div className={player.panel}>
                        <p className={ui.muted} style={{ marginBottom: 0 }}>
                          No live classes are scheduled for this programme yet.
                        </p>
                      </div>
                    ) : (
                      liveSessions.map((sess) => (
                        <article key={sess.id} className={player.panel}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                            <div>
                              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '6px' }}>
                                <span className={`${ui.badge} ${ui.badgeSuccess}`}>{sess.platform}</span>
                                <span className={`${ui.badge} ${ui.badgeOutline}`}>{sess.status}</span>
                              </div>
                              <h3 style={{ fontSize: '1.15rem', marginBottom: '4px' }}>{sess.title}</h3>
                              <p className={ui.muted} style={{ marginBottom: '6px' }}>{sess.agenda}</p>
                              <div className={ui.muted} style={{ fontSize: '0.84rem', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <Calendar size={14} />
                                  {new Date(sess.startsAt).toLocaleString('en-IN')}
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <Clock size={14} />
                                  {sess.durationMin} mins
                                </span>
                                {sess.myAttendance && (
                                  <span>Your attendance: {sess.myAttendance.status}</span>
                                )}
                              </div>
                            </div>

                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                              {sess.meetingUrl && (
                                <a
                                  href={sess.meetingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => handleAttendance(sess.id, 'PRESENT')}
                                  className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                                >
                                  <span>Join Live Room</span>
                                  <ArrowSquareOut size={14} />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleAttendance(sess.id, 'REGISTERED')}
                                className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                              >
                                RSVP / Remind me
                              </button>
                            </div>
                          </div>

                          {sess.notesText && (
                            <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--color-surface-container)', fontSize: '0.88rem' }}>
                              <strong>Session notes:</strong> {sess.notesText}
                            </div>
                          )}
                        </article>
                      ))
                    )}
                  </div>
                )}

                {/* Section 3: Assignments & Rani-pink Margin Feedback */}
                {activeTab === 'assignments' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    {assignments.length === 0 ? (
                      <div className={player.panel}>
                        <p className={ui.muted} style={{ marginBottom: 0 }}>
                          No assignments attached to this programme yet.
                        </p>
                      </div>
                    ) : (
                      assignments.map((asg) => {
                        const latestSub = asg.submissions?.[0] || null;
                        const latestEval = latestSub?.evaluations?.[0] || null;
                        const canSubmit =
                          !latestSub ||
                          ['DRAFT', 'SUBMITTED', 'RESUBMIT_REQUESTED'].includes(latestSub.status);

                        return (
                          <article key={asg.id} className={player.panel}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                              <div>
                                <span className={`${ui.badge} ${ui.badgeOutline}`} style={{ marginBottom: '6px' }}>
                                  {asg.format} · Max {asg.maxMarks} marks
                                </span>
                                <h3 style={{ fontSize: '1.15rem' }}>{asg.title}</h3>
                              </div>
                              <span className={`${ui.badge} ${latestSub?.status === 'GRADED' ? ui.badgeSuccess : ui.badgeBestseller}`}>
                                {latestSub ? latestSub.status : 'NOT SUBMITTED'}
                              </span>
                            </div>

                            <p style={{ marginBottom: '12px' }}>{asg.instructions}</p>

                            <div className={player.twoCol} style={{ padding: 0 }}>
                              <div>
                                {latestSub?.contentText && (
                                  <div
                                    style={{
                                      backgroundColor: 'var(--color-surface-low)',
                                      border: '1px solid var(--color-outline-variant)',
                                      borderRadius: 'var(--radius-sm)',
                                      padding: '12px',
                                      marginBottom: '12px',
                                      fontSize: '0.9rem',
                                    }}
                                  >
                                    <strong style={{ display: 'block', marginBottom: '4px' }}>
                                      Latest attempt (#{latestSub.attemptNo}):
                                    </strong>
                                    <p style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>
                                      {latestSub.contentText}
                                    </p>
                                  </div>
                                )}

                                {canSubmit && (
                                  <div>
                                    <div className={ui.field}>
                                      <label htmlFor={`asg-text-${asg.id}`}>
                                        {latestSub ? 'Update or resubmit notes' : 'Your analysis / work'}
                                      </label>
                                      <textarea
                                        id={`asg-text-${asg.id}`}
                                        rows={4}
                                        value={subDrafts[asg.id] ?? latestSub?.contentText ?? ''}
                                        onChange={(e) =>
                                          setSubDrafts((prev) => ({
                                            ...prev,
                                            [asg.id]: e.target.value,
                                          }))
                                        }
                                        placeholder="Describe trend structure, entry rationale, stop-loss invalidation, and 1% risk sizing…"
                                      />
                                    </div>

                                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                                      <label
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '6px',
                                          fontSize: '0.84rem',
                                          fontWeight: 600,
                                          color: 'var(--color-primary)',
                                          cursor: 'pointer',
                                        }}
                                      >
                                        <UploadSimple size={15} />
                                        <span>
                                          Attach chart / PDF (
                                          {(subAttachments[asg.id] || []).length})
                                        </span>
                                        <input
                                          type="file"
                                          accept="application/pdf,image/jpeg,image/png,image/webp"
                                          style={{ display: 'none' }}
                                          onChange={(e) =>
                                            handleUploadAttachment(asg.id, e.target.files?.[0])
                                          }
                                        />
                                      </label>

                                      <button
                                        type="button"
                                        disabled={submittingAsgId === asg.id}
                                        onClick={() => handleSubmitAssignment(asg.id)}
                                        className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                                      >
                                        {submittingAsgId === asg.id
                                          ? 'Submitting…'
                                          : latestSub?.status === 'RESUBMIT_REQUESTED'
                                          ? 'Submit Revision'
                                          : 'Submit Work'}
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Rani-pink Educator Margin Note & 5x20 Rubric Breakdown */}
                              <div>
                                {latestEval ? (
                                  <div className={player.marginCard}>
                                    <span className={player.marginHeading}>
                                      EDUCATOR MARGIN NOTE · {latestEval.grader?.profile?.fullName || 'Educator'} ·{' '}
                                      <span className="tabular">
                                        {latestEval.totalMarks}/{asg.maxMarks}
                                      </span>
                                    </span>
                                    <p style={{ marginBottom: '8px', fontSize: '0.92rem' }}>
                                      {latestEval.marginFeedback}
                                    </p>
                                    {latestEval.rubricScores?.length > 0 && (
                                      <div className={player.rubricGrid}>
                                        {latestEval.rubricScores.map((rs) => (
                                          <div key={rs.id} className={player.rubricPill}>
                                            <strong style={{ display: 'block' }}>{rs.label}</strong>
                                            <span className="tabular">
                                              {rs.marksAwarded}/{rs.maxMarks}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div
                                    style={{
                                      border: '1px dashed var(--color-outline-variant)',
                                      borderRadius: 'var(--radius-sm)',
                                      padding: '16px',
                                      fontSize: '0.88rem',
                                      color: 'var(--color-on-surface-variant)',
                                    }}
                                  >
                                    Educator 5×20 rubric scores and Rani-pink margin notes will
                                    appear here once graded and published.
                                  </div>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                )}

                {/* Section 4: Server-Timed Quizzes & Certificates */}
                {(activeTab === 'quizzes' || activeTab === 'certificate') && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {activeQuizSession ? (
                    <form className={player.panel} onSubmit={handleSubmitQuiz}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
                        <div>
                          <h2 style={{ fontSize: '1.3rem' }}>{activeQuizSession.quiz.title}</h2>
                          <span className={ui.muted}>
                            Pass threshold: {activeQuizSession.quiz.passMarkPct}%
                          </span>
                        </div>
                        <span className={`${ui.badge} ${quizSecondsLeft < 60 ? ui.badgeBestseller : ui.badgeSuccess} tabular`}>
                          Time left: {formatTime(quizSecondsLeft)}
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', marginBottom: '20px' }}>
                        {activeQuizSession.quiz.questions.map((qn, idx) => (
                          <div
                            key={qn.id}
                            style={{
                              border: '1px solid var(--color-outline-variant)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '14px',
                            }}
                          >
                            <strong style={{ display: 'block', marginBottom: '8px' }}>
                              {idx + 1}. {qn.prompt} ({qn.marks} marks)
                            </strong>

                            {qn.type === 'DESCRIPTIVE' ? (
                              <textarea
                                rows={3}
                                value={quizAnswers[qn.id] || ''}
                                onChange={(e) =>
                                  setQuizAnswers((prev) => ({ ...prev, [qn.id]: e.target.value }))
                                }
                                style={{
                                  width: '100%',
                                  padding: '8px 10px',
                                  border: '1px solid var(--color-outline-variant)',
                                  borderRadius: 'var(--radius-xs)',
                                }}
                              />
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {qn.options.map((opt) => (
                                  <label
                                    key={opt.id}
                                    style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.92rem' }}
                                  >
                                    <input
                                      type="radio"
                                      name={`q-${qn.id}`}
                                      checked={quizAnswers[qn.id] === opt.id}
                                      onChange={() =>
                                        setQuizAnswers((prev) => ({
                                          ...prev,
                                          [qn.id]: opt.id,
                                        }))
                                      }
                                    />
                                    <span>{opt.label}</span>
                                  </label>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      <div style={{ display: 'flex', gap: '10px' }}>
                        <button
                          type="submit"
                          disabled={submittingQuiz}
                          className={`${ui.btn} ${ui.btnPrimary}`}
                        >
                          {submittingQuiz ? 'Submitting…' : 'Submit Quiz Answers'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveQuizSession(null)}
                          className={`${ui.btn} ${ui.btnSecondary}`}
                        >
                          Exit View
                        </button>
                      </div>
                    </form>
                  ) : quizzes.length === 0 ? (
                    <div className={player.panel}>
                      <p className={ui.muted} style={{ marginBottom: 0 }}>
                        No quizzes added to this programme yet.
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      {quizzes.map((qz) => {
                        const latest = qz.attempts?.[0] || null;
                        const passedAlready = (qz.attempts || []).some((a) => a.passed);
                        return (
                          <article key={qz.id} className={player.panel}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                              <div>
                                <h3 style={{ fontSize: '1.15rem', marginBottom: '4px' }}>{qz.title}</h3>
                                <div className={`${ui.muted} tabular`} style={{ fontSize: '0.84rem' }}>
                                  {qz.questions?.length || 0} questions · Time limit{' '}
                                  {Math.round(qz.timeLimitSec / 60)} min · Pass {qz.passMarkPct}% ·
                                  Attempts used {qz.attempts?.length || 0}/{qz.maxAttempts}
                                </div>
                                {latest && latest.status !== 'IN_PROGRESS' && (
                                  <div style={{ marginTop: '6px', fontSize: '0.86rem' }}>
                                    Latest attempt: <strong className="tabular">{latest.scoreMarks}/{latest.maxMarks}</strong>{' '}
                                    ({latest.passed ? 'Passed' : latest.status})
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={!passedAlready && (qz.attempts?.length || 0) >= qz.maxAttempts}
                                onClick={() => handleStartQuiz(qz.id)}
                                className={`${ui.btn} ${passedAlready ? ui.btnSecondary : ui.btnPrimary} ${ui.btnSm}`}
                              >
                                {latest?.status === 'IN_PROGRESS'
                                  ? 'Resume Timed Quiz'
                                  : passedAlready
                                  ? 'Retake Quiz'
                                  : 'Start Timed Quiz'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}

                  {/* Completion Certificates inside 4. Improve */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    <div className={player.panel}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                        <Certificate size={26} color="var(--color-primary)" aria-hidden="true" />
                        <h2 style={{ fontSize: '1.25rem' }}>Basic Completion Certificate</h2>
                      </div>

                      {certEligibility?.existingCertificate ? (
                        <div>
                          <p className={ui.muted}>
                            Your Basic Completion Certificate is issued and publicly verifiable (
                            <code>{certEligibility.existingCertificate.certificateCode}</code>).
                          </p>
                          <Link
                            href={`/certificates/${certEligibility.existingCertificate.certificateCode}`}
                            className={`${ui.btn} ${ui.btnPrimary}`}
                          >
                            Open &amp; Verify Basic Certificate →
                          </Link>
                        </div>
                      ) : (
                        <>
                          {certEligibility?.rules && (
                            <ul style={{ paddingLeft: '20px', marginBottom: '16px' }}>
                              <li>
                                Lessons completed: {certEligibility.rules.completedLessons}/
                                {certEligibility.rules.totalLessons}
                              </li>
                              <li>
                                Quizzes passed: {certEligibility.rules.passedQuizzes}/
                                {certEligibility.rules.totalQuizzes}
                              </li>
                              <li>
                                Assignments graded: {certEligibility.rules.gradedAssignments}/
                                {certEligibility.rules.totalAssignments}
                              </li>
                            </ul>
                          )}
                          <p className={ui.muted} style={{ fontSize: '0.86rem' }}>
                            Note: LearnNEarn completion certificates document structured study
                            completion only and are not professional or SEBI qualifications.
                          </p>
                          <button
                            type="button"
                            disabled={!certEligibility?.eligible || claimingCert}
                            onClick={() => handleClaimCertificate('BASIC')}
                            className={`${ui.btn} ${ui.btnPrimary}`}
                          >
                            {claimingCert
                              ? 'Issuing certificate…'
                              : certEligibility?.eligible
                              ? 'Claim Basic Completion Certificate'
                              : 'Complete all rules above to unlock certificate'}
                          </button>
                        </>
                      )}
                    </div>

                    <div className={player.panel}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                        <ShieldCheck size={26} color="var(--color-primary)" aria-hidden="true" />
                        <h2 style={{ fontSize: '1.25rem' }}>Practical Mastery Certificate</h2>
                      </div>

                      {certEligibility?.existingPracticalCertificate ? (
                        <div>
                          <p className={ui.muted}>
                            Your Practical Mastery Certificate is issued and publicly verifiable (
                            <code>{certEligibility.existingPracticalCertificate.certificateCode}</code>).
                          </p>
                          <Link
                            href={`/certificates/${certEligibility.existingPracticalCertificate.certificateCode}`}
                            className={`${ui.btn} ${ui.btnPrimary}`}
                          >
                            Open &amp; Verify Practical Certificate →
                          </Link>
                        </div>
                      ) : (
                        <>
                          {certEligibility?.practicalRules && (
                            <ul style={{ paddingLeft: '20px', marginBottom: '16px' }}>
                              <li>All Basic certificate requirements passed</li>
                              <li>
                                Practice Lab chart drills (score 60%+):{' '}
                                {certEligibility.practicalRules.practicePassedCount}/
                                {certEligibility.practicalRules.requiredPracticeCount}
                              </li>
                              <li>
                                Closed Trading Journal logs with lessons learned:{' '}
                                {certEligibility.practicalRules.journalCompletedCount}/
                                {certEligibility.practicalRules.requiredJournalCount}
                              </li>
                            </ul>
                          )}
                          <button
                            type="button"
                            disabled={!certEligibility?.practicalEligible || claimingCert}
                            onClick={() => handleClaimCertificate('PRACTICAL')}
                            className={`${ui.btn} ${ui.btnSecondary}`}
                          >
                            {claimingCert
                              ? 'Issuing certificate…'
                              : certEligibility?.practicalEligible
                              ? 'Claim Practical Mastery Certificate'
                              : 'Complete Practice Lab + Journal criteria to unlock'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}

export default function LessonPlayerPage() {
  return (
    <Suspense fallback={<PageShellSkeleton variant="classroom" />}>
      <LessonPlayerInner />
    </Suspense>
  );
}
