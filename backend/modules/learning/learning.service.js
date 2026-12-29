import { env } from '../../config/env.js';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { createPresignedDownload } from '../../services/storage.service.js';
import * as learningRepo from './learning.repository.js';

/**
 * Enrols an authenticated student immediately into a published free course.
 * @param {string} userId
 * @param {string} courseId
 * @returns {Promise<object>}
 */
export async function enrolFreeCourse(userId, courseId) {
  const course = await learningRepo.findPublishedCourseForEnrol(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Published programme not found.');
  }
  const razorpayEnabled = Boolean(env.razorpayKeyId && env.razorpayKeySecret);
  if (course.priceInr > 0 && razorpayEnabled) {
    throw new AppError(
      400,
      'PAYMENT_REQUIRED',
      'Paid programmes require Razorpay checkout before enrolment.'
    );
  }

  const existing = await learningRepo.findEnrolmentByUserAndCourse(userId, courseId);
  if (existing && existing.status === 'ACTIVE') {
    return { enrolment: existing, alreadyEnrolled: true };
  }

  const expiresAt = course.accessPeriodDays
    ? new Date(Date.now() + course.accessPeriodDays * 24 * 60 * 60 * 1000)
    : null;

  const enrolment = await learningRepo.createFreeEnrolment({
    userId,
    courseId,
    expiresAt,
  });

  await recordAuditLog({
    actorId: userId,
    action: course.priceInr > 0 ? 'DIRECT_ENROLMENT_CREATED' : 'FREE_ENROLMENT_CREATED',
    entityType: 'ENROLMENT',
    entityId: enrolment.id,
    metaJson: { courseId, slug: course.slug },
  });

  return { enrolment, alreadyEnrolled: false };
}

/**
 * Lists all active enrolled courses for the student with completion and resume lesson pointers.
 * @param {string} userId
 * @returns {Promise<Array<object>>}
 */
export async function getStudentLearningCourses(userId) {
  const rows = await learningRepo.listStudentEnrolments(userId);

  return rows.map((enr) => {
    const orderedLessons = enr.course.modules.flatMap((m) => m.lessons);
    const totalLessons = orderedLessons.length;
    const progressMap = new Map(enr.lessonProgress.map((p) => [p.lessonId, p]));

    let completedLessons = 0;
    let resumeLesson = orderedLessons[0] || null;

    // Pick most recently touched incomplete lesson, or first incomplete lesson
    const recentProgress = [...enr.lessonProgress].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    )[0];

    for (const l of orderedLessons) {
      if (progressMap.get(l.id)?.isCompleted) {
        completedLessons += 1;
      }
    }

    const firstIncomplete = orderedLessons.find((l) => !progressMap.get(l.id)?.isCompleted);
    if (recentProgress && !recentProgress.isCompleted) {
      const matched = orderedLessons.find((l) => l.id === recentProgress.lessonId);
      if (matched) resumeLesson = matched;
    } else if (firstIncomplete) {
      resumeLesson = firstIncomplete;
    }

    const completionPct =
      totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

    return {
      enrolmentId: enr.id,
      enrolledAt: enr.enrolledAt,
      expiresAt: enr.expiresAt,
      completedAt: enr.completedAt,
      batch: enr.batch || null,
      course: {
        id: enr.course.id,
        slug: enr.course.slug,
        title: enr.course.title,
        subtitle: enr.course.subtitle,
        level: enr.course.level,
        style: enr.course.style,
        format: enr.course.format,
        estimatedHours: Number(enr.course.estimatedHours),
        educatorName:
          enr.course.educator?.profile?.displayName ||
          enr.course.educator?.profile?.fullName ||
          'LearnNEarn',
      },
      progress: {
        totalLessons,
        completedLessons,
        completionPct,
        resumeLessonId: resumeLesson?.id || null,
        resumeLessonTitle: resumeLesson?.title || null,
        resumePositionSec: resumeLesson ? progressMap.get(resumeLesson.id)?.lastPositionSec || 0 : 0,
      },
    };
  });
}

/**
 * Loads full classroom data (modules, lessons, signed handouts, progress, private notes)
 * for an enrolled student or privileged reviewer/author.
 * @param {string} slug
 * @param {{ id: string, roles: string[] }} user
 * @returns {Promise<object>}
 */
export async function getCourseClassroom(slug, user) {
  const course = await learningRepo.findCourseClassroomBySlug(slug);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Programme not found.');
  }

  const isPrivileged =
    course.educatorId === user.id ||
    user.roles.includes('ADMIN') ||
    user.roles.includes('QUALITY_MANAGER');

  const enrolment = await learningRepo.findEnrolmentByUserAndCourse(user.id, course.id);
  const hasActiveEnrolment =
    Boolean(enrolment) &&
    enrolment.status === 'ACTIVE' &&
    (!enrolment.expiresAt || enrolment.expiresAt > new Date());

  if (!hasActiveEnrolment && !isPrivileged) {
    throw new AppError(
      403,
      'ENROLMENT_REQUIRED',
      'Enrol in this programme to access the lesson classroom.'
    );
  }

  const allLessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const [progressRows, noteRows] = await Promise.all([
    hasActiveEnrolment ? learningRepo.listStudentEnrolments(user.id) : Promise.resolve([]),
    learningRepo.listLessonNotesForCourse(user.id, allLessonIds),
  ]);

  const currentEnrolment = progressRows.find((e) => e.course.id === course.id);
  const progressByLesson = Object.fromEntries(
    (currentEnrolment?.lessonProgress || []).map((p) => [
      p.lessonId,
      {
        lastPositionSec: p.lastPositionSec,
        isCompleted: p.isCompleted,
        completedAt: p.completedAt,
      },
    ])
  );
  const notesByLesson = Object.fromEntries(noteRows.map((n) => [n.lessonId, n.content]));

  const modulesWithSignedResources = await Promise.all(
    course.modules.map(async (mod) => ({
      id: mod.id,
      title: mod.title,
      summary: mod.summary,
      sortOrder: mod.sortOrder,
      lessons: await Promise.all(
        mod.lessons.map(async (l) => {
          const resources = await Promise.all(
            l.resources.map(async (r) => {
              let downloadUrl = null;
              try {
                const signed = await createPresignedDownload(r.s3Key);
                downloadUrl = signed.downloadUrl;
              } catch {
                downloadUrl = null;
              }
              return { ...r, downloadUrl };
            })
          );
          return {
            id: l.id,
            title: l.title,
            summary: l.summary,
            bodyMarkdown: l.bodyMarkdown,
            durationSec: l.durationSec,
            sortOrder: l.sortOrder,
            isFreePreview: l.isFreePreview,
            videoProvider: l.video?.provider || 'NONE',
            videoStatus: l.video?.uploadStatus || null,
            resources,
          };
        })
      ),
    }))
  );

  return {
    enrolment: enrolment
      ? {
          id: enrolment.id,
          status: enrolment.status,
          enrolledAt: enrolment.enrolledAt,
          completedAt: enrolment.completedAt,
        }
      : null,
    course: {
      id: course.id,
      slug: course.slug,
      title: course.title,
      subtitle: course.subtitle,
      priceInr: course.priceInr,
      format: course.format,
      level: course.level,
      style: course.style,
      educatorName:
        course.educator?.profile?.displayName ||
        course.educator?.profile?.fullName ||
        'LearnNEarn',
      modules: modulesWithSignedResources,
    },
    progressByLesson,
    notesByLesson,
  };
}

/**
 * Updates playback resume position and/or completion state for an enrolled lesson.
 * @param {string} lessonId
 * @param {string} userId
 * @param {{ lastPositionSec?: number, isCompleted?: boolean }} input
 * @returns {Promise<object>}
 */
export async function updateLessonProgress(lessonId, userId, input) {
  const lesson = await learningRepo.findLessonWithCourseForStudent(lessonId);
  if (!lesson) {
    throw new AppError(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
  }

  const enrolment = await learningRepo.findEnrolmentByUserAndCourse(
    userId,
    lesson.module.course.id
  );
  if (!enrolment || enrolment.status !== 'ACTIVE') {
    throw new AppError(403, 'ENROLMENT_REQUIRED', 'Active enrolment required to track progress.');
  }

  const progress = await learningRepo.upsertLessonProgress({
    enrolmentId: enrolment.id,
    lessonId,
    lastPositionSec: input.lastPositionSec,
    isCompleted: input.isCompleted,
  });

  if (input.isCompleted !== undefined) {
    await learningRepo.recomputeEnrolmentCompletion(enrolment.id, lesson.module.course.id);
  }

  return progress;
}

/**
 * Reads or saves a student's private notes for a specific lesson.
 * @param {string} lessonId
 * @param {{ id: string, roles: string[] }} user
 */
export async function getPrivateLessonNote(lessonId, user) {
  const lesson = await learningRepo.findLessonWithCourseForStudent(lessonId);
  if (!lesson) {
    throw new AppError(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
  }
  const note = await learningRepo.findLessonNote(user.id, lessonId);
  return { lessonId, content: note?.content || '', updatedAt: note?.updatedAt || null };
}

/**
 * Saves a student's private note for an enrolled lesson.
 * @param {string} lessonId
 * @param {{ id: string, roles: string[] }} user
 * @param {string} content
 */
export async function savePrivateLessonNote(lessonId, user, content) {
  const lesson = await learningRepo.findLessonWithCourseForStudent(lessonId);
  if (!lesson) {
    throw new AppError(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
  }

  const isAuthor = lesson.module.course.educatorId === user.id || user.roles.includes('ADMIN');
  const enrolment = await learningRepo.findEnrolmentByUserAndCourse(
    user.id,
    lesson.module.course.id
  );
  if (!isAuthor && (!enrolment || enrolment.status !== 'ACTIVE')) {
    throw new AppError(403, 'ENROLMENT_REQUIRED', 'Enrol in this course to save lesson notes.');
  }

  const saved = await learningRepo.upsertLessonNote(user.id, lessonId, content);
  return saved;
}

/**
 * Builds the student's ordered LearnNEarn Home agenda: enrolled courses, upcoming live
 * classes, pending assignments, latest published educator feedback, notifications, and certificates.
 * @param {string} userId
 */
export async function getStudentLearningHome(userId) {
  const courses = await getStudentLearningCourses(userId);
  const enrolledCourseIds = courses.map((c) => c.course.id);

  if (enrolledCourseIds.length === 0) {
    const [unreadNotifications, certificates] = await Promise.all([
      prisma.notification.count({ where: { userId, readAt: null } }),
      prisma.certificate.findMany({ where: { userId, revokedAt: null } }),
    ]);
    return {
      courses,
      upcomingSessions: [],
      pendingAssignments: [],
      recentFeedback: [],
      unreadNotifications,
      certificates,
    };
  }

  const now = new Date();
  const [upcomingSessions, assignments, recentEvaluations, unreadNotifications, certificates] =
    await Promise.all([
      prisma.liveSession.findMany({
        where: {
          courseId: { in: enrolledCourseIds },
          deletedAt: null,
          status: { in: ['SCHEDULED', 'LIVE'] },
          startsAt: { gte: new Date(now.getTime() - 2 * 60 * 60 * 1000) },
        },
        orderBy: { startsAt: 'asc' },
        take: 6,
        include: {
          course: { select: { slug: true, title: true } },
        },
      }),
      prisma.assignment.findMany({
        where: { courseId: { in: enrolledCourseIds }, deletedAt: null },
        orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
        include: {
          course: { select: { slug: true, title: true } },
          submissions: {
            where: { userId },
            orderBy: { attemptNo: 'desc' },
            take: 1,
          },
        },
      }),
      prisma.evaluation.findMany({
        where: {
          isPublished: true,
          submission: { userId },
        },
        orderBy: { publishedAt: 'desc' },
        take: 4,
        include: {
          grader: { select: { profile: { select: { fullName: true } } } },
          submission: {
            include: {
              assignment: {
                include: { course: { select: { slug: true, title: true } } },
              },
            },
          },
        },
      }),
      prisma.notification.count({ where: { userId, readAt: null } }),
      prisma.certificate.findMany({
        where: { userId, revokedAt: null },
        orderBy: { issuedAt: 'desc' },
      }),
    ]);

  const pendingAssignments = assignments
    .filter((a) => {
      const latest = a.submissions[0];
      return !latest || ['DRAFT', 'RESUBMIT_REQUESTED'].includes(latest.status);
    })
    .slice(0, 6)
    .map((a) => ({
      id: a.id,
      title: a.title,
      dueAt: a.dueAt,
      format: a.format,
      courseSlug: a.course.slug,
      courseTitle: a.course.title,
      submissionStatus: a.submissions[0]?.status || 'NOT_STARTED',
    }));

  const recentFeedback = recentEvaluations.map((ev) => ({
    id: ev.id,
    totalMarks: ev.totalMarks,
    maxMarks: ev.submission.assignment.maxMarks,
    marginFeedback: ev.marginFeedback,
    resubmitRequested: ev.resubmitRequested,
    publishedAt: ev.publishedAt,
    graderName: ev.grader?.profile?.fullName || 'Educator',
    assignmentTitle: ev.submission.assignment.title,
    courseSlug: ev.submission.assignment.course.slug,
    courseTitle: ev.submission.assignment.course.title,
  }));

  return {
    courses,
    upcomingSessions,
    pendingAssignments,
    recentFeedback,
    unreadNotifications,
    certificates,
  };
}
