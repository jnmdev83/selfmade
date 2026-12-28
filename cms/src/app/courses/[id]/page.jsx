'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import * as Checkbox from '@radix-ui/react-checkbox';
import * as Tabs from '@radix-ui/react-tabs';
import {
  ArrowDown,
  ArrowSquareOut,
  ArrowUp,
  Check,
  FileText,
  PaperPlaneTilt,
  Plus,
  Trash,
  UploadSimple,
  VideoCamera,
  X,
} from '@phosphor-icons/react';
import { CourseBuilderSkeleton } from '../../../components/Skeleton';
import RubricEditor, { DEFAULT_CMS_RUBRIC } from '../../../components/course-builder/RubricEditor';
import ChartDrillsTab from '../../../components/course-builder/ChartDrillsTab';
import CourseReviewsTab from '../../../components/course-builder/CourseReviewsTab';
import { useAuth } from '../../../lib/auth-context';
import {
  apiRequest,
  cancelBackblazeUpload,
  peekApiCache,
  pollBackblazeJob,
  uploadFileWithPresign,
  uploadVideoToBackblaze,
} from '../../../lib/api-client';
import cms from '../../../styles/cms.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';

/**
 * Editable bullet-point list field for course objectives & outcomes (1-12 items).
 */
function BulletListEditor({ title, items, onChange, canEdit, addLabel, placeholder }) {
  const safeItems = items.length ? items : [''];

  const updateItem = (idx, value) => {
    const next = [...safeItems];
    next[idx] = value;
    onChange(next);
  };

  const removeItem = (idx) => {
    if (safeItems.length <= 1) return;
    onChange(safeItems.filter((_, i) => i !== idx));
  };

  const addItem = () => {
    if (safeItems.length >= 12) return;
    onChange([...safeItems, '']);
  };

  return (
    <div className={`${cms.field} ${cms.fullSpan}`}>
      <div className={cms.listEditorCard}>
        <div className={cms.listEditorHead}>
          <span className={cms.listEditorTitle}>{title}</span>
          <span className={`${cms.badge} ${cms.badgeOutline}`}>{`${safeItems.length} / 12`}</span>
        </div>

        {safeItems.map((val, idx) => (
          <div key={idx} className={cms.listEditorRow}>
            <span className={cms.listEditorNum}>{idx + 1}</span>
            <input
              type="text"
              value={val}
              maxLength={240}
              placeholder={placeholder}
              onChange={(e) => updateItem(idx, e.target.value)}
              disabled={!canEdit}
              aria-label={`${title} item ${idx + 1}`}
            />
            {canEdit && (
              <button
                type="button"
                onClick={() => removeItem(idx)}
                disabled={safeItems.length <= 1}
                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                aria-label={`Remove ${title} item ${idx + 1}`}
                title="Remove item"
              >
                <Trash size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}

        {canEdit && safeItems.length < 12 && (
          <div>
            <button
              type="button"
              onClick={addItem}
              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
            >
              <Plus size={14} aria-hidden="true" />
              <span>{addLabel}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Course, Module, Lesson, Video Provider, and Resource CMS (/courses/[id]).
 */
export default function CourseBuilderDetailPage() {
  const params = useParams();
  const courseId = typeof params?.id === 'string' ? params.id : '';
  const { user, loading } = useAuth();

  const [course, setCourse] = useState(null);
  const [categories, setCategories] = useState([]);
  const [fetching, setFetching] = useState(true);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Metadata edit state
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [description, setDescription] = useState('');
  const [objectives, setObjectives] = useState(['']);
  const [outcomes, setOutcomes] = useState(['']);
  const [categoryId, setCategoryId] = useState('');
  const [level, setLevel] = useState('BEGINNER');
  const [style, setStyle] = useState('DELIVERY');
  const [format, setFormat] = useState('RECORDED');
  const [language, setLanguage] = useState('English');
  const [priceInr, setPriceInr] = useState('0');
  const [accessPeriodDays, setAccessPeriodDays] = useState('');
  const [maxStudents, setMaxStudents] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('1');
  const [prerequisitesText, setPrerequisitesText] = useState('');
  const [prerequisiteCourseIds, setPrerequisiteCourseIds] = useState([]);
  const [availableCourses, setAvailableCourses] = useState([]);
  const [eligibilityText, setEligibilityText] = useState(
    'Open to learners 18 years and older under Indian DPDP age guidelines.'
  );
  const [chartComplianceText, setChartComplianceText] = useState(
    'Historical NSE/BSE charts >= 30 days'
  );
  const [certificateText, setCertificateText] = useState(
    'Completion record (non-professional)'
  );
  const [isOfficial, setIsOfficial] = useState(false);
  const [rubricCriteria, setRubricCriteria] = useState(
    DEFAULT_CMS_RUBRIC.map((r) => ({ ...r }))
  );
  const [refundPolicyText, setRefundPolicyText] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  // Module add & edit state
  const [newModTitle, setNewModTitle] = useState('');
  const [newModSummary, setNewModSummary] = useState('');
  const [addingMod, setAddingMod] = useState(false);
  const [editingModuleId, setEditingModuleId] = useState('');
  const [editModTitle, setEditModTitle] = useState('');
  const [editModSummary, setEditModSummary] = useState('');
  const [savingMod, setSavingMod] = useState(false);

  // Lesson modal state (for add or edit)
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [targetModuleId, setTargetModuleId] = useState('');
  const [editingLesson, setEditingLesson] = useState(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonMarkdown, setLessonMarkdown] = useState('');
  const [lessonDurationSec, setLessonDurationSec] = useState('420');
  const [lessonFreePreview, setLessonFreePreview] = useState(false);
  const [videoProvider, setVideoProvider] = useState('YOUTUBE');
  const [youtubeId, setYoutubeId] = useState('');
  const [savingLesson, setSavingLesson] = useState(false);

  // Resource & video upload tracking
  const [uploadingLessonId, setUploadingLessonId] = useState('');
  const [b2WorkingLessonId, setB2WorkingLessonId] = useState('');
  const [b2ProgressPct, setB2ProgressPct] = useState(0);
  const [b2Stage, setB2Stage] = useState('');
  const [b2Meta, setB2Meta] = useState({ etaSec: null, speedX: null, encoder: null });
  const [b2CancellingLessonId, setB2CancellingLessonId] = useState('');
  const [b2LessonErrors, setB2LessonErrors] = useState({});
  const [b2Status, setB2Status] = useState(null);
  const [configuringCors, setConfiguringCors] = useState(false);
  const b2AbortRef = useRef(null);
  const b2CancelledRef = useRef(false);
  const b2ResumedLessonRef = useRef('');

  // Milestone 4 authoring state (Live Classes, Assignments, Quizzes, Chart Drills, Reviews)
  const [liveSessions, setLiveSessions] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [drills, setDrills] = useState([]);
  const [courseReviews, setCourseReviews] = useState([]);
  const [activeTab, setActiveTab] = useState('syllabus');

  const [sessTitle, setSessTitle] = useState('');
  const [sessAgenda, setSessAgenda] = useState('');
  const [sessPlatform, setSessPlatform] = useState('GOOGLE_MEET');
  const [sessUrl, setSessUrl] = useState('https://meet.google.com/abc-defg-hij');
  const [sessStartsAt, setSessStartsAt] = useState('');
  const [sessDuration, setSessDuration] = useState('60');

  const [asgTitle, setAsgTitle] = useState('');
  const [asgFormat, setAsgFormat] = useState('CHART_ANALYSIS');
  const [asgInstructions, setAsgInstructions] = useState('');
  const [asgDueAt, setAsgDueAt] = useState('');

  const [quizTitle, setQuizTitle] = useState('');
  const [quizTimeMin, setQuizTimeMin] = useState('15');
  const [quizPassPct, setQuizPassPct] = useState('60');
  const [qPrompt, setQPrompt] = useState('');
  const [qType, setQType] = useState('MULTIPLE_CHOICE');
  const [qOpt1, setQOpt1] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qOpt3, setQOpt3] = useState('');
  const [qCorrectIdx, setQCorrectIdx] = useState('0');
  const [draftQuestions, setDraftQuestions] = useState([]);

  const roles = user?.roles || [];
  const isAdmin = roles.includes('ADMIN');
  const isQm = roles.includes('QUALITY_MANAGER');

  const applyBuilderSnapshot = useCallback(
    ({ bRes, catRes, sessRes, asgRes, qzRes, drillRes, revRes, mineRes, pubRes }) => {
      const c = bRes?.course;
      if (!c) return;
      setCourse(c);
      setCategories(catRes?.categories || []);
      setLiveSessions(sessRes?.sessions || []);
      setAssignments(asgRes?.assignments || []);
      setQuizzes(qzRes?.quizzes || []);
      setDrills(drillRes?.exercises || []);
      setCourseReviews(revRes?.reviews || []);

      const deduped = new Map();
      [...(mineRes?.courses || []), ...(pubRes?.courses || [])].forEach((item) => {
        if (item?.id && item.id !== courseId && !deduped.has(item.id)) {
          deduped.set(item.id, { id: item.id, title: item.title, level: item.level });
        }
      });
      setAvailableCourses(Array.from(deduped.values()));

      setTitle(c.title || '');
      setSubtitle(c.subtitle || '');
      setThumbnailUrl(c.thumbnailUrl || '');
      setDescription(c.description || '');
      setObjectives(Array.isArray(c.objectives) && c.objectives.length ? c.objectives : ['']);
      setOutcomes(Array.isArray(c.outcomes) && c.outcomes.length ? c.outcomes : ['']);
      setCategoryId(c.categoryId || '');
      setLevel(c.level || 'BEGINNER');
      setStyle(c.style || 'DELIVERY');
      setFormat(c.format || 'RECORDED');
      setLanguage(c.language || 'English');
      setPriceInr(String(c.priceInr ?? 0));
      setAccessPeriodDays(c.accessPeriodDays ? String(c.accessPeriodDays) : '');
      setMaxStudents(c.maxStudents ? String(c.maxStudents) : '');
      setEstimatedHours(String(c.estimatedHours ?? 1));
      setPrerequisitesText(c.prerequisitesText || '');
      setPrerequisiteCourseIds(
        Array.isArray(c.prerequisites)
          ? c.prerequisites
              .map((p) => p.prerequisiteCourseId || p.prerequisiteCourse?.id)
              .filter(Boolean)
          : []
      );
      setEligibilityText(
        c.eligibilityText ||
          'Open to learners 18 years and older under Indian DPDP age guidelines.'
      );
      setChartComplianceText(c.chartComplianceText || 'Historical NSE/BSE charts >= 30 days');
      setCertificateText(c.certificateText || 'Completion record (non-professional)');
      setIsOfficial(Boolean(c.isOfficial));
      setRubricCriteria(
        Array.isArray(c.rubricCriteriaJson) && c.rubricCriteriaJson.length >= 2
          ? c.rubricCriteriaJson.map((r) => ({
              key: r.key,
              label: r.label,
              maxMarks: Number(r.maxMarks ?? r.max ?? 20),
            }))
          : DEFAULT_CMS_RUBRIC.map((r) => ({ ...r }))
      );
      setRefundPolicyText(c.refundPolicyText || '');
    },
    [courseId]
  );

  const loadBuilder = useCallback(async () => {
    if (!courseId) return;
    const cachedBuilder = peekApiCache(`/courses/builder/${courseId}`);
    if (cachedBuilder?.course) {
      applyBuilderSnapshot({
        bRes: cachedBuilder,
        catRes: peekApiCache('/categories'),
        sessRes: peekApiCache(`/live/courses/${courseId}/sessions`),
        asgRes: peekApiCache(`/assessments/courses/${courseId}/assignments`),
        qzRes: peekApiCache(`/assessments/courses/${courseId}/quizzes`),
        drillRes: peekApiCache(`/practice/courses/${courseId}/manage`),
        revRes: peekApiCache(`/reviews/courses/${courseId}/manage`),
        mineRes: peekApiCache('/courses/mine'),
        pubRes: peekApiCache('/courses?limit=30'),
      });
      setFetching(false);
    } else {
      setFetching(true);
    }
    setErrorMsg('');
    try {
      const [bRes, catRes, sessRes, asgRes, qzRes, drillRes, revRes, mineRes, pubRes] =
        await Promise.all([
          apiRequest(`/courses/builder/${courseId}`),
          apiRequest('/categories', { skipAuthRefresh: true }),
          apiRequest(`/live/courses/${courseId}/sessions`).catch(() => ({ sessions: [] })),
          apiRequest(`/assessments/courses/${courseId}/assignments`).catch(() => ({
            assignments: [],
          })),
          apiRequest(`/assessments/courses/${courseId}/quizzes`).catch(() => ({ quizzes: [] })),
          apiRequest(`/practice/courses/${courseId}/manage`).catch(() => ({ exercises: [] })),
          apiRequest(`/reviews/courses/${courseId}/manage`).catch(() => ({ reviews: [] })),
          apiRequest('/courses/mine').catch(() => ({ courses: [] })),
          apiRequest('/courses?limit=30', { skipAuthRefresh: true }).catch(() => ({ courses: [] })),
        ]);
      applyBuilderSnapshot({
        bRes,
        catRes,
        sessRes,
        asgRes,
        qzRes,
        drillRes,
        revRes,
        mineRes,
        pubRes,
      });
    } catch (err) {
      setErrorMsg(err.message || 'Could not load course builder.');
    } finally {
      setFetching(false);
    }
  }, [courseId, applyBuilderSnapshot]);

  useEffect(() => {
    if (user && courseId) {
      loadBuilder();
      apiRequest('/video/b2/status')
        .then((res) => setB2Status(res))
        .catch(() => setB2Status({ configured: false, unreachable: true }));
    } else if (!loading) {
      setFetching(false);
    }
  }, [user, loading, courseId, loadBuilder]);

  // Resume live progress & Cancel control if the page reloads while ffmpeg is still processing a lesson.
  useEffect(() => {
    if (!course || b2WorkingLessonId) return undefined;
    const processingLesson = (course.modules || [])
      .flatMap((m) => m.lessons || [])
      .find((l) => l.video?.provider === 'BACKBLAZE' && l.video?.uploadStatus === 'PROCESSING');

    if (!processingLesson || b2ResumedLessonRef.current === processingLesson.id) {
      return undefined;
    }

    b2ResumedLessonRef.current = processingLesson.id;
    const controller = new AbortController();
    b2AbortRef.current = controller;
    b2CancelledRef.current = false;
    setB2WorkingLessonId(processingLesson.id);
    setB2Stage('COMPRESSING');
    setB2ProgressPct(0);

    pollBackblazeJob(processingLesson.id, {
      signal: controller.signal,
      onProgress: (pct) => setB2ProgressPct(pct),
      onStage: (stage) => setB2Stage(stage),
      onMeta: (meta) => setB2Meta(meta),
    })
      .then(async (res) => {
        const origMb = res.originalBytes ? (res.originalBytes / (1024 * 1024)).toFixed(1) : null;
        const compMb = res.compressedBytes ? (res.compressedBytes / (1024 * 1024)).toFixed(1) : null;
        const sizeText =
          origMb && compMb ? ` (${origMb} MB → ${compMb} MB, ${res.savedPct || 0}% smaller)` : '';
        setNotice(`Uploaded "${processingLesson.title}"${sizeText}.`);
        b2ResumedLessonRef.current = '';
        await loadBuilder();
      })
      .catch((err) => {
        if (err?.code === 'UPLOAD_CANCELLED' || b2CancelledRef.current) {
          return;
        }
        const message = err.message || 'Video processing failed.';
        setB2LessonErrors((prev) => ({ ...prev, [processingLesson.id]: message }));
        setErrorMsg(message);
      })
      .finally(() => {
        if (b2AbortRef.current === controller) {
          b2AbortRef.current = null;
          setB2WorkingLessonId('');
          setB2ProgressPct(0);
          setB2Stage('');
          setB2Meta({ etaSec: null, speedX: null, encoder: null });
        }
      });

    return undefined;
  }, [course, b2WorkingLessonId, loadBuilder]);

  useEffect(() => {
    return () => {
      b2AbortRef.current?.abort();
    };
  }, []);

  const isOwner = Boolean(course) && course.educatorId === user?.id;
  const canEdit =
    Boolean(course) &&
    (isAdmin ||
      (isOwner && ['DRAFT', 'CHANGES_REQUESTED', 'PUBLISHED'].includes(course.status)));

  async function handleSaveMeta(e) {
    e.preventDefault();
    setSavingMeta(true);
    setNotice('');
    setErrorMsg('');
    const cleanObjectives = objectives.map((s) => s.trim()).filter(Boolean);
    const cleanOutcomes = outcomes.map((s) => s.trim()).filter(Boolean);
    if (
      !cleanObjectives.length ||
      !cleanOutcomes.length ||
      cleanObjectives.some((s) => s.length < 4) ||
      cleanOutcomes.some((s) => s.length < 4)
    ) {
      setErrorMsg('Provide at least one learning objective and one outcome (minimum 4 characters each).');
      setSavingMeta(false);
      return;
    }
    if (language.trim().length < 2) {
      setErrorMsg('Language must be at least 2 characters.');
      setSavingMeta(false);
      return;
    }
    const cleanRubric = rubricCriteria.map((r, idx) => ({
      key: String(r.key || `criterion_${idx + 1}`).trim() || `criterion_${idx + 1}`,
      label: String(r.label || '').trim(),
      maxMarks: Number(r.maxMarks) || 0,
    }));
    if (
      cleanRubric.length < 2 ||
      cleanRubric.some((r) => r.label.length < 2 || r.maxMarks < 1 || r.maxMarks > 100)
    ) {
      setErrorMsg('Rubric needs at least 2 criteria, each with a label (2+ chars) and marks between 1 and 100.');
      setSavingMeta(false);
      return;
    }
    try {
      await apiRequest(`/courses/${courseId}`, {
        method: 'PATCH',
        body: {
          title: title.trim(),
          subtitle: subtitle.trim() || null,
          thumbnailUrl: thumbnailUrl.trim() || null,
          description: description.trim(),
          objectives: cleanObjectives,
          outcomes: cleanOutcomes,
          prerequisitesText: prerequisitesText.trim() || null,
          eligibilityText: eligibilityText.trim() || null,
          chartComplianceText: chartComplianceText.trim() || null,
          certificateText: certificateText.trim() || null,
          rubricCriteria: cleanRubric,
          categoryId,
          level,
          style,
          format,
          language: language.trim(),
          priceInr: Number(priceInr),
          accessPeriodDays: accessPeriodDays ? Number(accessPeriodDays) : null,
          maxStudents: maxStudents ? Number(maxStudents) : null,
          estimatedHours: Number(estimatedHours),
          refundPolicyText: refundPolicyText.trim(),
          ...(isAdmin ? { isOfficial } : {}),
        },
      });
      await apiRequest(`/courses/${courseId}/prerequisites`, {
        method: 'PUT',
        body: { prerequisiteCourseIds },
      });
      setNotice('Course settings, rubric, and prerequisites saved.');
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update course settings.');
    } finally {
      setSavingMeta(false);
    }
  }

  async function handleSubmitCourse() {
    setNotice('');
    setErrorMsg('');
    try {
      await apiRequest(`/courses/${courseId}/submit`, { method: 'POST' });
      setNotice('Course submitted for Quality Manager review.');
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not submit course.');
    }
  }

  async function handleAddModule(e) {
    e.preventDefault();
    if (!newModTitle.trim()) return;
    setAddingMod(true);
    setErrorMsg('');
    try {
      await apiRequest(`/courses/${courseId}/modules`, {
        method: 'POST',
        body: {
          title: newModTitle.trim(),
          summary: newModSummary.trim() || null,
        },
      });
      setNewModTitle('');
      setNewModSummary('');
      setNotice('Module added.');
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not add module.');
    } finally {
      setAddingMod(false);
    }
  }

  async function handleMoveModule(index, dir) {
    const mods = [...(course?.modules || [])];
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= mods.length) return;
    const [moved] = mods.splice(index, 1);
    mods.splice(targetIdx, 0, moved);
    try {
      await apiRequest(`/courses/${courseId}/modules/reorder`, {
        method: 'PUT',
        body: { moduleIds: mods.map((m) => m.id) },
      });
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not reorder modules.');
    }
  }

  function openEditModule(mod) {
    setEditingModuleId(mod.id);
    setEditModTitle(mod.title || '');
    setEditModSummary(mod.summary || '');
  }

  function cancelEditModule() {
    setEditingModuleId('');
    setEditModTitle('');
    setEditModSummary('');
  }

  async function handleSaveModuleEdit(e) {
    e.preventDefault();
    if (!editingModuleId || !editModTitle.trim()) return;
    setSavingMod(true);
    setErrorMsg('');
    try {
      await apiRequest(`/courses/modules/${editingModuleId}`, {
        method: 'PATCH',
        body: {
          title: editModTitle.trim(),
          summary: editModSummary.trim() || null,
        },
      });
      cancelEditModule();
      setNotice('Module updated.');
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update module.');
    } finally {
      setSavingMod(false);
    }
  }

  async function handleDeleteModule(modId) {
    try {
      await apiRequest(`/courses/modules/${modId}`, { method: 'DELETE' });
      setNotice('Module removed.');
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete module.');
    }
  }

  function openAddLesson(modId) {
    setEditingLesson(null);
    setTargetModuleId(modId);
    setLessonTitle('');
    setLessonSummary('');
    setLessonMarkdown('');
    setLessonDurationSec('420');
    const isFreeCourse = Number(course?.priceInr || 0) === 0;
    setLessonFreePreview(isFreeCourse);
    setVideoProvider(isFreeCourse ? 'YOUTUBE' : 'BACKBLAZE');
    setYoutubeId('');
    setLessonModalOpen(true);
  }

  function openEditLesson(modId, lesson) {
    setEditingLesson(lesson);
    setTargetModuleId(modId);
    setLessonTitle(lesson.title || '');
    setLessonSummary(lesson.summary || '');
    setLessonMarkdown(lesson.bodyMarkdown || '');
    setLessonDurationSec(String(lesson.durationSec ?? 0));
    setLessonFreePreview(Boolean(lesson.isFreePreview));
    setVideoProvider(
      lesson.video?.provider || (Number(course?.priceInr || 0) === 0 ? 'YOUTUBE' : 'BACKBLAZE')
    );
    setYoutubeId(lesson.video?.youtubeId || '');
    setLessonModalOpen(true);
  }

  async function handleSaveLesson(e) {
    e.preventDefault();
    setSavingLesson(true);
    setErrorMsg('');
    const body = {
      title: lessonTitle.trim(),
      summary: lessonSummary.trim() || null,
      bodyMarkdown: lessonMarkdown.trim() || null,
      durationSec: Number(lessonDurationSec) || 0,
      isFreePreview: Boolean(lessonFreePreview),
      video:
        videoProvider === 'NONE'
          ? undefined
          : {
              provider: videoProvider,
              ...(videoProvider === 'YOUTUBE' ? { youtubeId: youtubeId.trim() } : {}),
            },
    };

    try {
      if (editingLesson) {
        await apiRequest(`/courses/lessons/${editingLesson.id}`, {
          method: 'PATCH',
          body,
        });
        setNotice('Lesson updated.');
      } else {
        await apiRequest(`/courses/modules/${targetModuleId}/lessons`, {
          method: 'POST',
          body,
        });
        setNotice('Lesson created.');
      }
      setLessonModalOpen(false);
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not save lesson.');
    } finally {
      setSavingLesson(false);
    }
  }

  async function handleMoveLesson(mod, index, dir) {
    const lessons = [...(mod.lessons || [])];
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= lessons.length) return;
    const [moved] = lessons.splice(index, 1);
    lessons.splice(targetIdx, 0, moved);
    try {
      await apiRequest(`/courses/modules/${mod.id}/lessons/reorder`, {
        method: 'PUT',
        body: { lessonIds: lessons.map((l) => l.id) },
      });
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not reorder lessons.');
    }
  }

  async function handleDeleteLesson(lessonId) {
    try {
      await apiRequest(`/courses/lessons/${lessonId}`, { method: 'DELETE' });
      setNotice('Lesson deleted.');
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete lesson.');
    }
  }

  async function handleAttachResource(lessonId, file) {
    if (!file) return;
    setUploadingLessonId(lessonId);
    setErrorMsg('');
    try {
      const uploaded = await uploadFileWithPresign(file, 'lesson-resources');
      await apiRequest(`/courses/lessons/${lessonId}/resources`, {
        method: 'POST',
        body: {
          title: uploaded.fileName,
          s3Key: uploaded.s3Key,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
        },
      });
      setNotice(`Attached resource "${uploaded.fileName}".`);
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not attach resource file.');
    } finally {
      setUploadingLessonId('');
    }
  }

  function readVideoDuration(file) {
    return new Promise((resolve) => {
      try {
        const objUrl = URL.createObjectURL(file);
        const vid = document.createElement('video');
        vid.preload = 'metadata';
        vid.onloadedmetadata = () => {
          const secs = Number.isFinite(vid.duration) && vid.duration > 10 ? Math.round(vid.duration) : 0;
          URL.revokeObjectURL(objUrl);
          resolve(secs);
        };
        vid.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve(0);
        };
        vid.src = objUrl;
      } catch {
        resolve(0);
      }
    });
  }

  async function handleUploadBackblazeFile(lesson, file) {
    if (!file) return;
    const controller = new AbortController();
    b2AbortRef.current = controller;
    b2CancelledRef.current = false;
    b2ResumedLessonRef.current = lesson.id;
    setB2WorkingLessonId(lesson.id);
    setB2ProgressPct(0);
    setB2Stage('UPLOADING_RAW');
    setB2LessonErrors((prev) => {
      if (!prev[lesson.id]) return prev;
      const next = { ...prev };
      delete next[lesson.id];
      return next;
    });
    setErrorMsg('');
    setNotice('');
    try {
      const detectedSec = await readVideoDuration(file);
      if (controller.signal.aborted) return;
      const res = await uploadVideoToBackblaze(lesson.id, file, {
        durationSec: detectedSec || lesson.durationSec || 0,
        signal: controller.signal,
        onProgress: (pct) => setB2ProgressPct(pct),
        onStage: (stage) => setB2Stage(stage),
        onMeta: (meta) => setB2Meta(meta),
      });
      const origMb = res.originalBytes ? (res.originalBytes / (1024 * 1024)).toFixed(1) : null;
      const compMb = res.compressedBytes ? (res.compressedBytes / (1024 * 1024)).toFixed(1) : null;
      const sizeText =
        origMb && compMb ? ` (${origMb} MB → ${compMb} MB, ${res.savedPct || 0}% smaller)` : '';
      setNotice(`Uploaded "${file.name}"${sizeText}.`);
      b2ResumedLessonRef.current = '';
      await loadBuilder();
    } catch (err) {
      if (err?.code === 'UPLOAD_CANCELLED' || b2CancelledRef.current) {
        setNotice('Upload cancelled.');
        return;
      }
      const message = err.message || 'Video upload failed. Please try again.';
      setB2LessonErrors((prev) => ({ ...prev, [lesson.id]: message }));
      setErrorMsg(message);
    } finally {
      if (b2AbortRef.current === controller) {
        b2AbortRef.current = null;
        setB2WorkingLessonId('');
        setB2ProgressPct(0);
        setB2Stage('');
        setB2Meta({ etaSec: null, speedX: null, encoder: null });
      }
    }
  }

  async function handleCancelBackblazeUpload(lesson) {
    setB2CancellingLessonId(lesson.id);
    b2CancelledRef.current = true;
    b2AbortRef.current?.abort();
    b2AbortRef.current = null;
    try {
      await cancelBackblazeUpload(lesson.id);
      setB2LessonErrors((prev) => {
        if (!prev[lesson.id]) return prev;
        const next = { ...prev };
        delete next[lesson.id];
        return next;
      });
      setErrorMsg('');
      setNotice(`Cancelled video upload for "${lesson.title}".`);
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not cancel video upload.');
    } finally {
      setB2CancellingLessonId('');
      setB2WorkingLessonId('');
      setB2ProgressPct(0);
      setB2Stage('');
      setB2Meta({ etaSec: null, speedX: null, encoder: null });
      b2ResumedLessonRef.current = '';
    }
  }

  async function handleEnsureB2Cors() {
    setConfiguringCors(true);
    setErrorMsg('');
    setNotice('');
    try {
      const res = await apiRequest('/video/b2/ensure-cors', { method: 'POST' });
      setNotice(
        `Applied Backblaze B2 CORS policy to bucket "${res.bucket}" for direct browser uploads & streaming.`
      );
    } catch (err) {
      setErrorMsg(err.message || 'Could not update Backblaze bucket CORS.');
    } finally {
      setConfiguringCors(false);
    }
  }

  async function handleScheduleSession(e) {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/live/courses/${courseId}/sessions`, {
        method: 'POST',
        body: {
          title: sessTitle.trim(),
          agenda: sessAgenda.trim(),
          platform: sessPlatform,
          meetingUrl: sessUrl.trim(),
          startsAt: new Date(sessStartsAt).toISOString(),
          durationMin: Number(sessDuration) || 60,
        },
      });
      setSessTitle('');
      setSessAgenda('');
      setNotice('Live session scheduled and enrolled students notified.');
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not schedule live session.');
    }
  }

  async function handleSessionStatus(sessionId, status) {
    try {
      await apiRequest(`/live/sessions/${sessionId}`, {
        method: 'PATCH',
        body: { status },
      });
      setNotice(`Live session marked ${status}.`);
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update session.');
    }
  }

  async function handleSendSessionReminders(sessionId) {
    try {
      const res = await apiRequest(`/live/sessions/${sessionId}/attendance`, {
        method: 'POST',
        body: { sendReminders: true },
      });
      setNotice(`Sent reminders to ${res.remindersSent || 0} enrolled student(s).`);
    } catch (err) {
      setErrorMsg(err.message || 'Could not send reminders.');
    }
  }

  async function handleCreateAssignment(e) {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    try {
      const cleanRubric = rubricCriteria
        .map((r, idx) => ({
          key: String(r.key || `criterion_${idx + 1}`).trim() || `criterion_${idx + 1}`,
          label: String(r.label || '').trim(),
          maxMarks: Number(r.maxMarks) || 20,
        }))
        .filter((r) => r.label.length >= 2);

      await apiRequest(`/assessments/courses/${courseId}/assignments`, {
        method: 'POST',
        body: {
          title: asgTitle.trim(),
          format: asgFormat,
          instructions: asgInstructions.trim(),
          dueAt: asgDueAt ? new Date(asgDueAt).toISOString() : null,
          ...(cleanRubric.length >= 2 ? { rubricCriteria: cleanRubric } : { maxMarks: 100 }),
        },
      });
      setAsgTitle('');
      setAsgInstructions('');
      setNotice('Assignment created with programme rubric.');
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not create assignment.');
    }
  }

  function addDraftQuestion() {
    if (!qPrompt.trim()) return;
    if (qType === 'DESCRIPTIVE') {
      setDraftQuestions((prev) => [
        ...prev,
        { type: 'DESCRIPTIVE', prompt: qPrompt.trim(), marks: 5 },
      ]);
    } else {
      const rawOpts =
        qType === 'TRUE_FALSE'
          ? ['True', 'False']
          : [qOpt1.trim(), qOpt2.trim(), qOpt3.trim()].filter(Boolean);
      if (rawOpts.length < 2) {
        setErrorMsg('Provide at least two options for MCQ.');
        return;
      }
      const correctIndex = Number(qCorrectIdx) || 0;
      setDraftQuestions((prev) => [
        ...prev,
        {
          type: qType,
          prompt: qPrompt.trim(),
          marks: 2,
          options: rawOpts.map((label, idx) => ({ label, isCorrect: idx === correctIndex })),
        },
      ]);
    }
    setQPrompt('');
    setQOpt1('');
    setQOpt2('');
    setQOpt3('');
  }

  async function handleCreateQuiz(e) {
    e.preventDefault();
    if (draftQuestions.length === 0) {
      setErrorMsg('Add at least one question before creating the quiz.');
      return;
    }
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/assessments/courses/${courseId}/quizzes`, {
        method: 'POST',
        body: {
          title: quizTitle.trim(),
          timeLimitSec: (Number(quizTimeMin) || 15) * 60,
          passMarkPct: Number(quizPassPct) || 60,
          questions: draftQuestions,
        },
      });
      setQuizTitle('');
      setDraftQuestions([]);
      setNotice('Timed quiz published to course.');
      await loadBuilder();
    } catch (err) {
      setErrorMsg(err.message || 'Could not create quiz.');
    }
  }

  return (
    <div className={cms.container}>
        {loading || (fetching && !course) ? (
          <CourseBuilderSkeleton />
        ) : !course ? (
          <div className={cms.cardBox}>
            <h1 className={cms.pageTitle}>Course unavailable</h1>
            <p className={cms.muted}>{errorMsg || 'You do not have access to this course.'}</p>
            <Link href="/courses" className={`${cms.btn} ${cms.btnPrimary}`}>
              Back to Courses
            </Link>
          </div>
        ) : (
          <div className={cms.stack}>
            <div className={cms.pageHead}>
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
                  <Link href="/courses" className={cms.muted} style={{ textDecoration: 'underline' }}>
                    ← All Courses
                  </Link>
                  <span
                    className={`${cms.badge} ${
                      course.status === 'PUBLISHED'
                        ? cms.badgeSuccess
                        : course.status === 'CHANGES_REQUESTED'
                        ? cms.badgeWarn
                        : cms.badgeOutline
                    }`}
                  >
                    {course.status}
                  </span>
                  {course.isOfficial && (
                    <span className={`${cms.badge} ${cms.badgeWarn}`}>OFFICIAL</span>
                  )}
                </div>
                <h1 className={cms.pageTitle}>{course.title}</h1>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                {course.status === 'PUBLISHED' && (
                  <a
                    href={`${PUBLIC_WEB_URL}/programmes/${course.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${cms.btn} ${cms.btnSecondary}`}
                  >
                    <span>Public Listing</span>
                    <ArrowSquareOut size={15} aria-hidden="true" />
                  </a>
                )}
                {canEdit && ['DRAFT', 'CHANGES_REQUESTED'].includes(course.status) && (
                  <button
                    type="button"
                    onClick={handleSubmitCourse}
                    className={`${cms.btn} ${cms.btnAccent}`}
                  >
                    <PaperPlaneTilt size={16} weight="bold" aria-hidden="true" />
                    <span>Submit for Quality Review</span>
                  </button>
                )}
              </div>
            </div>

            {course.qualityNotes && (
              <div className={cms.warnBox}>
                <strong>Quality reviewer feedback:</strong> {course.qualityNotes}
              </div>
            )}

            {!isAdmin && isOwner && course.status === 'PUBLISHED' && (
              <div className={cms.noticeBox} role="status">
                You can update modules, lessons, videos, and resources on your published course directly. Changes appear live to learners.
              </div>
            )}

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

            {/* Course Metadata Card */}
            <form className={cms.cardBox} onSubmit={handleSaveMeta}>
              <h2 style={{ fontSize: '1.25rem', marginBottom: '14px' }}>Programme Settings</h2>
              <div className={cms.gridTwo}>
                <div className={cms.field}>
                  <label htmlFor="cb-title">Title</label>
                  <input
                    id="cb-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    disabled={!canEdit}
                    required
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-subtitle">Subtitle</label>
                  <input
                    id="cb-subtitle"
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-cat">Category</label>
                  <select
                    id="cb-cat"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    disabled={!canEdit}
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-price">Price (INR)</label>
                  <input
                    id="cb-price"
                    type="number"
                    min={0}
                    value={priceInr}
                    onChange={(e) => setPriceInr(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-level">Level</label>
                  <select
                    id="cb-level"
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    disabled={!canEdit}
                  >
                    <option value="BEGINNER">BEGINNER</option>
                    <option value="INTERMEDIATE">INTERMEDIATE</option>
                    <option value="ADVANCED">ADVANCED</option>
                  </select>
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-style">Trading style</label>
                  <select
                    id="cb-style"
                    value={style}
                    onChange={(e) => setStyle(e.target.value)}
                    disabled={!canEdit}
                  >
                    <option value="DELIVERY">DELIVERY</option>
                    <option value="SWING">SWING</option>
                    <option value="INTRADAY">INTRADAY</option>
                  </select>
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-format">Format</label>
                  <select
                    id="cb-format"
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                    disabled={!canEdit}
                  >
                    <option value="RECORDED">RECORDED</option>
                    <option value="LIVE">LIVE</option>
                    <option value="HYBRID">HYBRID</option>
                  </select>
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-hours">Estimated hours</label>
                  <input
                    id="cb-hours"
                    type="number"
                    min={0.5}
                    step="0.5"
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-lang">Language</label>
                  <input
                    id="cb-lang"
                    type="text"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    disabled={!canEdit}
                    required
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-access">Access period days (blank = lifetime)</label>
                  <input
                    id="cb-access"
                    type="number"
                    min={30}
                    max={3650}
                    value={accessPeriodDays}
                    onChange={(e) => setAccessPeriodDays(e.target.value)}
                    disabled={!canEdit}
                    placeholder="Optional (30 - 3650)"
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-max-stu">Max students (optional)</label>
                  <input
                    id="cb-max-stu"
                    type="number"
                    min={1}
                    max={5000}
                    value={maxStudents}
                    onChange={(e) => setMaxStudents(e.target.value)}
                    disabled={!canEdit}
                    placeholder="Unlimited when blank"
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-chart-comp">Chart compliance badge text</label>
                  <input
                    id="cb-chart-comp"
                    type="text"
                    maxLength={160}
                    value={chartComplianceText}
                    onChange={(e) => setChartComplianceText(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>

                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="cb-thumb">Course thumbnail URL (optional — defaults to Learning Path artwork)</label>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      id="cb-thumb"
                      type="text"
                      maxLength={500}
                      value={thumbnailUrl}
                      onChange={(e) => setThumbnailUrl(e.target.value)}
                      disabled={!canEdit}
                      placeholder="https://... or /images/tracks/equity-foundations.jpg"
                      style={{ flex: '1 1 300px' }}
                    />
                    {canEdit && thumbnailUrl && (
                      <button
                        type="button"
                        onClick={() => setThumbnailUrl('')}
                        className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                      >
                        Use path default
                      </button>
                    )}
                  </div>
                  {(() => {
                    const selectedCat = categories.find((c) => c.id === categoryId);
                    const previewSrc =
                      thumbnailUrl.trim() ||
                      selectedCat?.imageUrl ||
                      (selectedCat?.slug ? `${PUBLIC_WEB_URL}/images/tracks/${selectedCat.slug}.jpg` : '');
                    const resolvedSrc = previewSrc.startsWith('/')
                      ? `${PUBLIC_WEB_URL}${previewSrc}`
                      : previewSrc;
                    return resolvedSrc ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '8px' }}>
                        <img
                          src={resolvedSrc}
                          alt="Course card thumbnail preview"
                          style={{
                            width: '112px',
                            height: '64px',
                            objectFit: 'contain',
                            borderRadius: '8px',
                            border: '1px solid var(--color-outline-variant)',
                            backgroundColor: '#f5f6fa',
                          }}
                        />
                        <span className={cms.muted} style={{ fontSize: '0.78rem' }}>
                          {thumbnailUrl.trim()
                            ? 'Using custom thumbnail URL'
                            : `Inheriting default artwork from ${selectedCat?.name || 'Learning Path'}`}
                        </span>
                      </div>
                    ) : null;
                  })()}
                </div>

                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="cb-desc">Description</label>
                  <textarea
                    id="cb-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>

                <BulletListEditor
                  title="Learning objectives"
                  items={objectives}
                  onChange={setObjectives}
                  canEdit={canEdit}
                  addLabel="Add objective"
                  placeholder="e.g. Read NSE price structure, volume, and invalidation zones"
                />

                <BulletListEditor
                  title="Learning outcomes"
                  items={outcomes}
                  onChange={setOutcomes}
                  canEdit={canEdit}
                  addLabel="Add outcome"
                  placeholder="e.g. Build a documented equity trading plan with 1% risk caps"
                />

                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="cb-prereq">Prerequisites summary</label>
                  <input
                    id="cb-prereq"
                    type="text"
                    maxLength={600}
                    value={prerequisitesText}
                    onChange={(e) => setPrerequisitesText(e.target.value)}
                    disabled={!canEdit}
                    placeholder="No prior trading experience required."
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-elig">Eligibility notice (DPDP / age)</label>
                  <input
                    id="cb-elig"
                    type="text"
                    maxLength={300}
                    value={eligibilityText}
                    onChange={(e) => setEligibilityText(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>

                <div className={cms.field}>
                  <label htmlFor="cb-cert">Completion credential label</label>
                  <input
                    id="cb-cert"
                    type="text"
                    maxLength={160}
                    value={certificateText}
                    onChange={(e) => setCertificateText(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>

                <RubricEditor
                  criteria={rubricCriteria}
                  onChange={setRubricCriteria}
                  canEdit={canEdit}
                />

                <div className={`${cms.field} ${cms.fullSpan}`}>
                  <label htmlFor="cb-refund">Refund policy</label>
                  <input
                    id="cb-refund"
                    type="text"
                    value={refundPolicyText}
                    onChange={(e) => setRefundPolicyText(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>

                {isAdmin && (
                  <div className={`${cms.field} ${cms.fullSpan}`}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Checkbox.Root
                        checked={isOfficial}
                        disabled={!canEdit}
                        onCheckedChange={(v) => setIsOfficial(Boolean(v))}
                        style={{
                          width: '20px',
                          height: '20px',
                          border: '1px solid var(--color-outline)',
                          borderRadius: '4px',
                          background: isOfficial ? 'var(--color-primary)' : '#fff',
                          color: '#fff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Checkbox.Indicator>
                          <Check size={14} weight="bold" />
                        </Checkbox.Indicator>
                      </Checkbox.Root>
                      <span>Official LearnNEarn Programme (Admin only)</span>
                    </label>
                  </div>
                )}
              </div>

              {canEdit && (
                <button
                  type="submit"
                  className={`${cms.btn} ${cms.btnPrimary}`}
                  disabled={savingMeta}
                >
                  {savingMeta ? 'Saving…' : 'Save Programme Settings'}
                </button>
              )}
            </form>

            {/* Course Authoring Tabs: Syllabus, Live Classes, Assignments, Quizzes, Drills, Reviews */}
            <Tabs.Root value={activeTab} onValueChange={setActiveTab}>
              <Tabs.List className={cms.tabsList} aria-label="Course builder sections">
                <Tabs.Trigger value="syllabus" className={cms.tabTrigger}>
                  Syllabus &amp; Videos ({course.modules?.length || 0})
                </Tabs.Trigger>
                <Tabs.Trigger value="live" className={cms.tabTrigger}>
                  Live Classes ({liveSessions.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="assignments" className={cms.tabTrigger}>
                  Assignments ({assignments.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="quizzes" className={cms.tabTrigger}>
                  Quizzes ({quizzes.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="drills" className={cms.tabTrigger}>
                  Chart Drills ({drills.length})
                </Tabs.Trigger>
                <Tabs.Trigger value="reviews" className={cms.tabTrigger}>
                  Reviews ({courseReviews.length})
                </Tabs.Trigger>
              </Tabs.List>

              <Tabs.Content value="syllabus">
                {/* Curriculum Modules & Lessons Tree */}
                <section className={cms.cardBox}>
              <div className={cms.rowBetween} style={{ marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
                <h2 style={{ fontSize: '1.25rem', marginBottom: 0 }}>
                  Curriculum Modules &amp; Lessons
                </h2>
                {b2Status && (() => {
                  const statusLabel = b2Status.configured
                    ? `Backblaze B2 Ready · ${b2Status.bucket} (${b2Status.region})${
                        b2Status.cloudflareProxyEnabled ? ' · Cloudflare Proxy' : ''
                      }`
                    : b2Status.unreachable
                    ? 'Storage status check failed (backend unreachable)'
                    : 'Backblaze B2 not configured (local fallback active)';
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <span
                        role="status"
                        aria-label={statusLabel}
                        title={statusLabel}
                        className={`${cms.statusLight} ${
                          b2Status.configured ? cms.statusLightOk : cms.statusLightErr
                        }`}
                      />
                      {b2Status.configured && canEdit && (
                        <button
                          type="button"
                          disabled={configuringCors}
                          onClick={handleEnsureB2Cors}
                          className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                          title="Apply CORS rules on your Backblaze B2 bucket for direct browser uploads & playback"
                        >
                          {configuringCors ? 'Applying CORS…' : 'Sync Bucket CORS'}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className={cms.stack}>
                {(course.modules || []).map((mod, mIdx) => (
                  <div
                    key={mod.id}
                    style={{
                      border: '1px solid var(--color-outline-variant)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '16px',
                      backgroundColor: 'var(--color-surface-low)',
                    }}
                  >
                    <div className={cms.rowBetween} style={{ marginBottom: '10px', alignItems: 'flex-start', gap: '12px' }}>
                      {editingModuleId === mod.id ? (
                        <form
                          onSubmit={handleSaveModuleEdit}
                          style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px' }}
                        >
                          <span className={cms.mono} style={{ color: 'var(--color-primary)' }}>
                            EDITING MODULE {mIdx + 1}
                          </span>
                          <div className={cms.gridTwo}>
                            <div className={cms.field} style={{ marginBottom: 0 }}>
                              <label htmlFor={`mod-edit-title-${mod.id}`}>Module title</label>
                              <input
                                id={`mod-edit-title-${mod.id}`}
                                type="text"
                                value={editModTitle}
                                onChange={(e) => setEditModTitle(e.target.value)}
                                required
                                maxLength={160}
                              />
                            </div>
                            <div className={cms.field} style={{ marginBottom: 0 }}>
                              <label htmlFor={`mod-edit-summary-${mod.id}`}>
                                Module summary (optional)
                              </label>
                              <input
                                id={`mod-edit-summary-${mod.id}`}
                                type="text"
                                value={editModSummary}
                                onChange={(e) => setEditModSummary(e.target.value)}
                                maxLength={400}
                              />
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="submit"
                              disabled={savingMod}
                              className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                            >
                              {savingMod ? 'Saving…' : 'Save Module'}
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditModule}
                              disabled={savingMod}
                              className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div>
                            <span className={cms.mono} style={{ color: 'var(--color-primary)' }}>
                              MODULE {mIdx + 1}
                            </span>
                            <h3 style={{ fontSize: '1.08rem' }}>{mod.title}</h3>
                            {mod.summary && (
                              <p className={cms.muted} style={{ marginBottom: 0, fontSize: '0.84rem' }}>
                                {mod.summary}
                              </p>
                            )}
                          </div>

                          {canEdit && (
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                onClick={() => handleMoveModule(mIdx, -1)}
                                disabled={mIdx === 0}
                                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                aria-label="Move module up"
                              >
                                <ArrowUp size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveModule(mIdx, 1)}
                                disabled={mIdx === course.modules.length - 1}
                                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                aria-label="Move module down"
                              >
                                <ArrowDown size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModule(mod)}
                                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => openAddLesson(mod.id)}
                                className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                              >
                                <Plus size={14} weight="bold" />
                                <span>Add Lesson</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteModule(mod.id)}
                                className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                                aria-label="Delete module"
                              >
                                <Trash size={14} />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {(mod.lessons || []).length === 0 ? (
                      <p className={cms.muted} style={{ fontSize: '0.84rem', marginBottom: 0 }}>
                        No lessons in this module yet.
                      </p>
                    ) : (
                      <div className={cms.stack} style={{ gap: '8px' }}>
                        {mod.lessons.map((lesson, lIdx) => (
                          <div
                            key={lesson.id}
                            style={{
                              backgroundColor: 'var(--color-surface)',
                              border: '1px solid var(--color-outline-variant)',
                              borderRadius: 'var(--radius-xs)',
                              padding: '12px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <div className={cms.rowBetween}>
                              <div>
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                  <strong>
                                    {lIdx + 1}. {lesson.title}
                                  </strong>
                                  {lesson.isFreePreview && (
                                    <span className={`${cms.badge} ${cms.badgeSuccess}`}>
                                      Free preview
                                    </span>
                                  )}
                                  <span className={`${cms.muted} tabular`} style={{ fontSize: '0.8rem' }}>
                                    {Math.max(1, Math.round((lesson.durationSec || 0) / 60))} min
                                  </span>
                                </div>
                                {lesson.summary && (
                                  <p className={cms.muted} style={{ margin: '4px 0 0', fontSize: '0.82rem' }}>
                                    {lesson.summary}
                                  </p>
                                )}
                              </div>

                              {canEdit && (
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    onClick={() => handleMoveLesson(mod, lIdx, -1)}
                                    disabled={lIdx === 0}
                                    className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                    aria-label="Move lesson up"
                                  >
                                    <ArrowUp size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMoveLesson(mod, lIdx, 1)}
                                    disabled={lIdx === mod.lessons.length - 1}
                                    className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                    aria-label="Move lesson down"
                                  >
                                    <ArrowDown size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditLesson(mod.id, lesson)}
                                    className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLesson(lesson.id)}
                                    className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                                    aria-label="Delete lesson"
                                  >
                                    <Trash size={13} />
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Lesson Attachments */}
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                              {(lesson.resources || []).map((res) => (
                                <span
                                  key={res.id}
                                  className={`${cms.badge} ${cms.badgeOutline}`}
                                  style={{ fontSize: '0.76rem' }}
                                >
                                  <FileText size={13} />
                                  <span>{res.title}</span>
                                </span>
                              ))}

                              {canEdit && (() => {
                                  const isWorking = b2WorkingLessonId === lesson.id;
                                  const isProcessingDb =
                                    lesson.video?.provider === 'BACKBLAZE' &&
                                    lesson.video?.uploadStatus === 'PROCESSING';
                                  const isCompressing = isWorking && b2Stage === 'COMPRESSING';
                                  const isSavingB2 = isWorking && b2Stage === 'UPLOADING_B2';
                                  const isCancelling = b2CancellingLessonId === lesson.id;
                                  const etaLabel =
                                    isCompressing && Number.isFinite(b2Meta.etaSec) && b2Meta.etaSec > 0
                                      ? b2Meta.etaSec >= 60
                                        ? ` · ~${Math.ceil(b2Meta.etaSec / 60)}m left`
                                        : ` · ~${b2Meta.etaSec}s left`
                                      : '';
                                  const lessonErr = b2LessonErrors[lesson.id] || '';
                                  return (
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                      <label
                                        className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                                        style={{ cursor: isWorking ? 'wait' : 'pointer' }}
                                        title={
                                          isCompressing && b2Meta.encoder
                                            ? `Encoder: ${b2Meta.encoder}${b2Meta.speedX ? ` (${b2Meta.speedX}×)` : ''}`
                                            : lesson.video?.provider === 'YOUTUBE'
                                            ? 'Upload a video file (replaces the current YouTube embed)'
                                            : undefined
                                        }
                                      >
                                        <UploadSimple size={14} />
                                        <span>
                                          {isWorking
                                            ? isSavingB2
                                              ? 'Saving to B2…'
                                              : isCompressing
                                              ? `Compressing ${b2ProgressPct}%${etaLabel}`
                                              : `Uploading ${b2ProgressPct}%…`
                                            : lesson.video?.provider === 'BACKBLAZE' &&
                                              lesson.video?.uploadStatus === 'READY'
                                            ? 'Replace Video'
                                            : 'Upload Video'}
                                        </span>
                                        <input
                                          type="file"
                                          accept="video/mp4,video/webm,video/quicktime,video/x-matroska,video/*"
                                          style={{ display: 'none' }}
                                          onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            e.target.value = '';
                                            handleUploadBackblazeFile(lesson, f);
                                          }}
                                          disabled={isWorking}
                                        />
                                      </label>
                                      {isWorking && (
                                        <>
                                          <span
                                            role="status"
                                            aria-label={isCompressing ? 'Compressing video' : isSavingB2 ? 'Saving video to storage' : 'Uploading video'}
                                            title={isCompressing ? `Compressing (${b2ProgressPct}%)` : isSavingB2 ? 'Saving to B2' : `Uploading (${b2ProgressPct}%)`}
                                            className={`${cms.statusLight} ${
                                              isCompressing ? cms.statusLightWarn : cms.statusLightOk
                                            }`}
                                          />
                                          <div
                                            aria-label={`Progress ${b2ProgressPct}%`}
                                            style={{
                                              width: '110px',
                                              height: '8px',
                                              borderRadius: '999px',
                                              background: 'var(--color-surface-container)',
                                              overflow: 'hidden',
                                            }}
                                          >
                                            <div
                                              style={{
                                                width: `${b2ProgressPct}%`,
                                                height: '100%',
                                                background: isCompressing ? '#eab308' : 'var(--color-success-bright)',
                                                transition: 'width 150ms ease',
                                              }}
                                            />
                                          </div>
                                        </>
                                      )}
                                      {(isWorking || isProcessingDb) && (
                                        <button
                                          type="button"
                                          disabled={isCancelling}
                                          onClick={() => handleCancelBackblazeUpload(lesson)}
                                          className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                                          aria-label={`Cancel video upload for ${lesson.title}`}
                                        >
                                          <X size={13} weight="bold" />
                                          <span>{isCancelling ? 'Cancelling…' : 'Cancel'}</span>
                                        </button>
                                      )}
                                      {!isWorking && lessonErr && (
                                        <span
                                          role="alert"
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '7px',
                                            color: 'var(--color-danger)',
                                            fontSize: '0.8rem',
                                            fontWeight: 600,
                                          }}
                                        >
                                          <span
                                            aria-hidden="true"
                                            className={`${cms.statusLight} ${cms.statusLightErr}`}
                                          />
                                          <span>{lessonErr}</span>
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}

                              {canEdit && (
                                <label
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    fontSize: '0.78rem',
                                    fontWeight: 600,
                                    color: 'var(--color-primary)',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <UploadSimple size={14} />
                                  <span>
                                    {uploadingLessonId === lesson.id
                                      ? 'Uploading…'
                                      : 'Attach PDF / Handout'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="application/pdf,image/jpeg,image/png,image/webp"
                                    style={{ display: 'none' }}
                                    onChange={(e) =>
                                      handleAttachResource(lesson.id, e.target.files?.[0])
                                    }
                                    disabled={uploadingLessonId === lesson.id}
                                  />
                                </label>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {canEdit && (
                  <form
                    onSubmit={handleAddModule}
                    style={{
                      border: '1px dashed var(--color-primary)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '16px',
                    }}
                  >
                    <strong style={{ display: 'block', marginBottom: '10px' }}>
                      Add Curriculum Module
                    </strong>
                    <div className={cms.gridTwo}>
                      <div className={cms.field} style={{ marginBottom: 0 }}>
                        <label htmlFor="nm-title">Module title</label>
                        <input
                          id="nm-title"
                          type="text"
                          value={newModTitle}
                          onChange={(e) => setNewModTitle(e.target.value)}
                          placeholder="e.g. Module 1: Reading NSE Market Structure"
                          required
                        />
                      </div>
                      <div className={cms.field} style={{ marginBottom: 0 }}>
                        <label htmlFor="nm-summary">Module summary (optional)</label>
                        <input
                          id="nm-summary"
                          type="text"
                          value={newModSummary}
                          onChange={(e) => setNewModSummary(e.target.value)}
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                      style={{ marginTop: '12px' }}
                      disabled={addingMod}
                    >
                      {addingMod ? 'Adding…' : 'Add Module'}
                    </button>
                  </form>
                )}
              </div>
            </section>
              </Tabs.Content>

              {/* Live Classes Tab */}
              <Tabs.Content value="live">
                <div className={cms.gridTwo}>
                  <section className={cms.panel}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>
                      Scheduled Live Sessions
                    </h2>
                    {liveSessions.length === 0 ? (
                      <p className={cms.muted}>No live classes scheduled yet.</p>
                    ) : (
                      <div className={cms.stack} style={{ gap: '10px' }}>
                        {liveSessions.map((sess) => (
                          <div
                            key={sess.id}
                            style={{
                              border: '1px solid var(--color-outline-variant)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '12px',
                            }}
                          >
                            <div className={cms.rowBetween} style={{ marginBottom: '4px' }}>
                              <strong>{sess.title}</strong>
                              <span className={`${cms.badge} ${cms.badgeOutline}`}>{sess.status}</span>
                            </div>
                            <div className={cms.muted} style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                              {sess.platform} · {new Date(sess.startsAt).toLocaleString('en-IN')} ·{' '}
                              {sess.durationMin}m
                            </div>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                onClick={() => handleSendSessionReminders(sess.id)}
                                className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                              >
                                Send Reminder
                              </button>
                              {sess.status !== 'COMPLETED' && (
                                <button
                                  type="button"
                                  onClick={() => handleSessionStatus(sess.id, 'COMPLETED')}
                                  className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                                >
                                  Mark Completed
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <form className={cms.panel} onSubmit={handleScheduleSession}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>
                      Schedule Live Class
                    </h2>
                    <div className={cms.field}>
                      <label htmlFor="ls-sess-title">Session title</label>
                      <input
                        id="ls-sess-title"
                        type="text"
                        value={sessTitle}
                        onChange={(e) => setSessTitle(e.target.value)}
                        required
                      />
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="ls-sess-agenda">Agenda</label>
                      <textarea
                        id="ls-sess-agenda"
                        rows={2}
                        value={sessAgenda}
                        onChange={(e) => setSessAgenda(e.target.value)}
                        required
                      />
                    </div>
                    <div className={cms.gridTwo}>
                      <div className={cms.field}>
                        <label htmlFor="ls-sess-plat">Platform</label>
                        <select
                          id="ls-sess-plat"
                          value={sessPlatform}
                          onChange={(e) => setSessPlatform(e.target.value)}
                        >
                          <option value="GOOGLE_MEET">GOOGLE_MEET</option>
                          <option value="ZOOM">ZOOM</option>
                        </select>
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="ls-sess-dur">Duration (min)</label>
                        <input
                          id="ls-sess-dur"
                          type="number"
                          min={10}
                          max={480}
                          value={sessDuration}
                          onChange={(e) => setSessDuration(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="ls-sess-url">Meeting URL (hidden from unpaid users)</label>
                      <input
                        id="ls-sess-url"
                        type="url"
                        value={sessUrl}
                        onChange={(e) => setSessUrl(e.target.value)}
                        required
                      />
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="ls-sess-start">Start date &amp; time</label>
                      <input
                        id="ls-sess-start"
                        type="datetime-local"
                        value={sessStartsAt}
                        onChange={(e) => setSessStartsAt(e.target.value)}
                        required
                      />
                    </div>
                    <button type="submit" className={`${cms.btn} ${cms.btnPrimary}`}>
                      Schedule &amp; Notify Students
                    </button>
                  </form>
                </div>
              </Tabs.Content>

              {/* Assignments Tab */}
              <Tabs.Content value="assignments">
                <div className={cms.gridTwo}>
                  <section className={cms.panel}>
                    <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
                      <h2 style={{ fontSize: '1.15rem' }}>Course Assignments (5×20 Rubric)</h2>
                      <Link href="/grading" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}>
                        Open Grading Desk →
                      </Link>
                    </div>
                    {assignments.length === 0 ? (
                      <p className={cms.muted}>No assignments created yet.</p>
                    ) : (
                      <div className={cms.stack} style={{ gap: '10px' }}>
                        {assignments.map((a) => (
                          <div
                            key={a.id}
                            style={{
                              border: '1px solid var(--color-outline-variant)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '12px',
                            }}
                          >
                            <strong>{a.title}</strong>
                            <div className={cms.muted} style={{ fontSize: '0.82rem' }}>
                              {a.format} · Max {a.maxMarks} marks
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <form className={cms.panel} onSubmit={handleCreateAssignment}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>Add Assignment</h2>
                    <div className={cms.field}>
                      <label htmlFor="asg-title">Assignment title</label>
                      <input
                        id="asg-title"
                        type="text"
                        value={asgTitle}
                        onChange={(e) => setAsgTitle(e.target.value)}
                        required
                      />
                    </div>
                    <div className={cms.gridTwo}>
                      <div className={cms.field}>
                        <label htmlFor="asg-fmt">Format</label>
                        <select
                          id="asg-fmt"
                          value={asgFormat}
                          onChange={(e) => setAsgFormat(e.target.value)}
                        >
                          <option value="CHART_ANALYSIS">CHART_ANALYSIS</option>
                          <option value="STOCK_ANALYSIS">STOCK_ANALYSIS</option>
                          <option value="STRATEGY_EXPLANATION">STRATEGY_EXPLANATION</option>
                          <option value="WRITTEN">WRITTEN</option>
                          <option value="SIMULATED_TRADE">SIMULATED_TRADE</option>
                        </select>
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="asg-due">Due date (optional)</label>
                        <input
                          id="asg-due"
                          type="datetime-local"
                          value={asgDueAt}
                          onChange={(e) => setAsgDueAt(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className={cms.field}>
                      <label htmlFor="asg-inst">Instructions</label>
                      <textarea
                        id="asg-inst"
                        rows={3}
                        value={asgInstructions}
                        onChange={(e) => setAsgInstructions(e.target.value)}
                        required
                      />
                    </div>
                    <button type="submit" className={`${cms.btn} ${cms.btnPrimary}`}>
                      Add Assignment
                    </button>
                  </form>
                </div>
              </Tabs.Content>

              {/* Quizzes Tab */}
              <Tabs.Content value="quizzes">
                <div className={cms.gridTwo}>
                  <section className={cms.panel}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>Server-Timed Quizzes</h2>
                    {quizzes.length === 0 ? (
                      <p className={cms.muted}>No quizzes added yet.</p>
                    ) : (
                      <div className={cms.stack} style={{ gap: '10px' }}>
                        {quizzes.map((qz) => (
                          <div
                            key={qz.id}
                            style={{
                              border: '1px solid var(--color-outline-variant)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '12px',
                            }}
                          >
                            <strong>{qz.title}</strong>
                            <div className={cms.muted} style={{ fontSize: '0.82rem' }}>
                              {qz.questions?.length || 0} questions ·{' '}
                              {Math.round(qz.timeLimitSec / 60)} min · Pass {qz.passMarkPct}%
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <form className={cms.panel} onSubmit={handleCreateQuiz}>
                    <h2 style={{ fontSize: '1.15rem', marginBottom: '12px' }}>
                      Create Timed Quiz
                    </h2>
                    <div className={cms.field}>
                      <label htmlFor="qz-title">Quiz title</label>
                      <input
                        id="qz-title"
                        type="text"
                        value={quizTitle}
                        onChange={(e) => setQuizTitle(e.target.value)}
                        required
                      />
                    </div>
                    <div className={cms.gridTwo}>
                      <div className={cms.field}>
                        <label htmlFor="qz-time">Time limit (minutes)</label>
                        <input
                          id="qz-time"
                          type="number"
                          min={1}
                          max={180}
                          value={quizTimeMin}
                          onChange={(e) => setQuizTimeMin(e.target.value)}
                        />
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="qz-pass">Pass threshold (%)</label>
                        <input
                          id="qz-pass"
                          type="number"
                          min={10}
                          max={100}
                          value={quizPassPct}
                          onChange={(e) => setQuizPassPct(e.target.value)}
                        />
                      </div>
                    </div>

                    <div
                      style={{
                        border: '1px solid var(--color-outline-variant)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '12px',
                        marginBottom: '12px',
                      }}
                    >
                      <strong style={{ display: 'block', marginBottom: '8px' }}>
                        Add Question ({draftQuestions.length} queued)
                      </strong>
                      <div className={cms.field}>
                        <label htmlFor="qn-type">Question type</label>
                        <select
                          id="qn-type"
                          value={qType}
                          onChange={(e) => setQType(e.target.value)}
                        >
                          <option value="MULTIPLE_CHOICE">MULTIPLE_CHOICE</option>
                          <option value="TRUE_FALSE">TRUE_FALSE</option>
                          <option value="DESCRIPTIVE">DESCRIPTIVE</option>
                        </select>
                      </div>
                      <div className={cms.field}>
                        <label htmlFor="qn-prompt">Question prompt</label>
                        <input
                          id="qn-prompt"
                          type="text"
                          value={qPrompt}
                          onChange={(e) => setQPrompt(e.target.value)}
                        />
                      </div>
                      {qType === 'MULTIPLE_CHOICE' && (
                        <>
                          <div className={cms.field}>
                            <label htmlFor="qn-o1">Option 1</label>
                            <input id="qn-o1" type="text" value={qOpt1} onChange={(e) => setQOpt1(e.target.value)} />
                          </div>
                          <div className={cms.field}>
                            <label htmlFor="qn-o2">Option 2</label>
                            <input id="qn-o2" type="text" value={qOpt2} onChange={(e) => setQOpt2(e.target.value)} />
                          </div>
                          <div className={cms.field}>
                            <label htmlFor="qn-o3">Option 3 (optional)</label>
                            <input id="qn-o3" type="text" value={qOpt3} onChange={(e) => setQOpt3(e.target.value)} />
                          </div>
                        </>
                      )}
                      {qType !== 'DESCRIPTIVE' && (
                        <div className={cms.field}>
                          <label htmlFor="qn-cor">Correct option index (0-based)</label>
                          <input
                            id="qn-cor"
                            type="number"
                            min={0}
                            max={qType === 'TRUE_FALSE' ? 1 : 2}
                            value={qCorrectIdx}
                            onChange={(e) => setQCorrectIdx(e.target.value)}
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={addDraftQuestion}
                        className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                      >
                        + Queue Question
                      </button>
                    </div>

                    <button type="submit" className={`${cms.btn} ${cms.btnPrimary}`}>
                      Save &amp; Publish Quiz
                    </button>
                  </form>
                </div>
              </Tabs.Content>

              <Tabs.Content value="drills">
                <ChartDrillsTab
                  courseId={courseId}
                  drills={drills}
                  canEdit={Boolean(course) && (isAdmin || course.educatorId === user?.id)}
                  onReload={loadBuilder}
                  onNotice={setNotice}
                  onError={setErrorMsg}
                />
              </Tabs.Content>

              <Tabs.Content value="reviews">
                <CourseReviewsTab
                  course={course}
                  reviews={courseReviews}
                  canModerate={isAdmin || isQm}
                  onReload={loadBuilder}
                  onNotice={setNotice}
                  onError={setErrorMsg}
                />
              </Tabs.Content>
            </Tabs.Root>

            {/* Add / Edit Lesson Modal */}
            <Dialog.Root open={lessonModalOpen} onOpenChange={setLessonModalOpen}>
              <Dialog.Portal>
                <Dialog.Overlay className={cms.dialogOverlay} />
                <Dialog.Content className={cms.dialogContent}>
                  <div className={cms.rowBetween} style={{ marginBottom: '14px' }}>
                    <Dialog.Title asChild>
                      <h2 style={{ fontSize: '1.25rem' }}>
                        {editingLesson ? 'Edit Lesson Content' : 'Add Lesson'}
                      </h2>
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

                  <form onSubmit={handleSaveLesson}>
                    <div className={cms.gridTwo}>
                      <div className={`${cms.field} ${cms.fullSpan}`}>
                        <label htmlFor="ls-title">Lesson title</label>
                        <input
                          id="ls-title"
                          type="text"
                          value={lessonTitle}
                          onChange={(e) => setLessonTitle(e.target.value)}
                          required
                        />
                      </div>

                      <div className={cms.field}>
                        <label htmlFor="ls-dur">Duration (seconds)</label>
                        <input
                          id="ls-dur"
                          type="number"
                          min={0}
                          max={36000}
                          value={lessonDurationSec}
                          onChange={(e) => setLessonDurationSec(e.target.value)}
                        />
                      </div>

                      <div className={cms.field}>
                        <label htmlFor="ls-provider">Video provider</label>
                        <select
                          id="ls-provider"
                          value={videoProvider}
                          onChange={(e) => setVideoProvider(e.target.value)}
                        >
                          <option value="BACKBLAZE">BACKBLAZE B2 (Direct MP4/WebM/MOV upload)</option>
                          <option value="YOUTUBE">YOUTUBE (Free lessons / previews only)</option>
                          <option value="NONE">Text / Notes only</option>
                        </select>
                      </div>

                      {videoProvider === 'YOUTUBE' && (
                        <div className={`${cms.field} ${cms.fullSpan}`}>
                          <label htmlFor="ls-yt">YouTube video ID (e.g. dQw4w9WgXcQ)</label>
                          <input
                            id="ls-yt"
                            type="text"
                            value={youtubeId}
                            onChange={(e) => setYoutubeId(e.target.value)}
                            placeholder="11-char YouTube ID"
                            required
                          />
                        </div>
                      )}

                      <div className={`${cms.field} ${cms.fullSpan}`}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Checkbox.Root
                            checked={lessonFreePreview}
                            onCheckedChange={(v) => setLessonFreePreview(Boolean(v))}
                            style={{
                              width: '20px',
                              height: '20px',
                              border: '1px solid var(--color-outline)',
                              borderRadius: '4px',
                              background: lessonFreePreview ? 'var(--color-primary)' : '#fff',
                              color: '#fff',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Checkbox.Indicator>
                              <Check size={14} weight="bold" />
                            </Checkbox.Indicator>
                          </Checkbox.Root>
                          <span>Allow free preview without payment (required for YouTube on paid courses)</span>
                        </label>
                      </div>

                      <div className={`${cms.field} ${cms.fullSpan}`}>
                        <label htmlFor="ls-sum">Summary</label>
                        <input
                          id="ls-sum"
                          type="text"
                          value={lessonSummary}
                          onChange={(e) => setLessonSummary(e.target.value)}
                        />
                      </div>

                      <div className={`${cms.field} ${cms.fullSpan}`}>
                        <label htmlFor="ls-md">Study notes (Markdown)</label>
                        <textarea
                          id="ls-md"
                          rows={5}
                          value={lessonMarkdown}
                          onChange={(e) => setLessonMarkdown(e.target.value)}
                          placeholder="Key definitions, 30-day+ chart checklists, risk rules…"
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                      <Dialog.Close asChild>
                        <button type="button" className={`${cms.btn} ${cms.btnSecondary}`}>
                          Cancel
                        </button>
                      </Dialog.Close>
                      <button
                        type="submit"
                        className={`${cms.btn} ${cms.btnPrimary}`}
                        disabled={savingLesson}
                      >
                        {savingLesson ? 'Saving…' : 'Save Lesson'}
                      </button>
                    </div>
                  </form>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        )}
    </div>
  );
}
