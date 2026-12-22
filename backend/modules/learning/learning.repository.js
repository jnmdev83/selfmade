import { prisma } from '../../config/db.js';

export function findPublishedCourseForEnrol(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, status: 'PUBLISHED', deletedAt: null },
    select: {
      id: true,
      slug: true,
      title: true,
      priceInr: true,
      accessPeriodDays: true,
    },
  });
}

export function findEnrolmentByUserAndCourse(userId, courseId) {
  return prisma.enrolment.findUnique({
    where: { userId_courseId: { userId, courseId } },
  });
}

export function createFreeEnrolment({ userId, courseId, expiresAt }) {
  return prisma.enrolment.upsert({
    where: { userId_courseId: { userId, courseId } },
    update: {
      status: 'ACTIVE',
      enrolledAt: new Date(),
      expiresAt,
    },
    create: {
      userId,
      courseId,
      status: 'ACTIVE',
      expiresAt,
    },
  });
}

export function listStudentEnrolments(userId) {
  return prisma.enrolment.findMany({
    where: {
      userId,
      status: 'ACTIVE',
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      course: { deletedAt: null },
    },
    orderBy: [{ enrolledAt: 'desc' }],
    include: {
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          subtitle: true,
          level: true,
          style: true,
          format: true,
          estimatedHours: true,
          educator: {
            select: {
              profile: { select: { fullName: true, displayName: true } },
            },
          },
          modules: {
            where: { deletedAt: null },
            orderBy: { sortOrder: 'asc' },
            include: {
              lessons: {
                where: { deletedAt: null },
                orderBy: { sortOrder: 'asc' },
                select: { id: true, title: true, durationSec: true },
              },
            },
          },
        },
      },
      batch: {
        select: {
          id: true,
          name: true,
          code: true,
          startDate: true,
          endDate: true,
          scheduleNote: true,
        },
      },
      lessonProgress: true,
    },
  });
}

export function findCourseClassroomBySlug(slug) {
  return prisma.course.findFirst({
    where: { slug, deletedAt: null },
    include: {
      category: { select: { name: true, slug: true } },
      educator: {
        select: {
          id: true,
          profile: { select: { fullName: true, displayName: true } },
        },
      },
      modules: {
        where: { deletedAt: null },
        orderBy: { sortOrder: 'asc' },
        include: {
          lessons: {
            where: { deletedAt: null },
            orderBy: { sortOrder: 'asc' },
            include: {
              video: {
                select: {
                  provider: true,
                  youtubeId: true,
                  uploadStatus: true,
                  durationSec: true,
                  isPublished: true,
                },
              },
              resources: {
                select: {
                  id: true,
                  title: true,
                  s3Key: true,
                  mimeType: true,
                  sizeBytes: true,
                },
              },
            },
          },
        },
      },
    },
  });
}

export function listLessonNotesForCourse(userId, lessonIds) {
  if (!lessonIds.length) return Promise.resolve([]);
  return prisma.lessonNote.findMany({
    where: { userId, lessonId: { in: lessonIds } },
  });
}

export function findLessonWithCourseForStudent(lessonId) {
  return prisma.lesson.findFirst({
    where: { id: lessonId, deletedAt: null },
    include: {
      module: {
        include: {
          course: {
            select: { id: true, educatorId: true, priceInr: true },
          },
        },
      },
    },
  });
}

export function upsertLessonProgress({ enrolmentId, lessonId, lastPositionSec, isCompleted }) {
  return prisma.lessonProgress.upsert({
    where: { enrolmentId_lessonId: { enrolmentId, lessonId } },
    update: {
      ...(lastPositionSec !== undefined ? { lastPositionSec } : {}),
      ...(isCompleted !== undefined
        ? {
            isCompleted,
            completedAt: isCompleted ? new Date() : null,
          }
        : {}),
    },
    create: {
      enrolmentId,
      lessonId,
      lastPositionSec: lastPositionSec ?? 0,
      isCompleted: Boolean(isCompleted),
      completedAt: isCompleted ? new Date() : null,
    },
  });
}

export async function recomputeEnrolmentCompletion(enrolmentId, courseId) {
  const totalLessons = await prisma.lesson.count({
    where: {
      deletedAt: null,
      module: { courseId, deletedAt: null },
    },
  });
  const completedCount = await prisma.lessonProgress.count({
    where: { enrolmentId, isCompleted: true },
  });
  const allDone = totalLessons > 0 && completedCount >= totalLessons;
  return prisma.enrolment.update({
    where: { id: enrolmentId },
    data: { completedAt: allDone ? new Date() : null },
  });
}

export function findLessonNote(userId, lessonId) {
  return prisma.lessonNote.findUnique({
    where: { userId_lessonId: { userId, lessonId } },
  });
}

export function upsertLessonNote(userId, lessonId, content) {
  return prisma.lessonNote.upsert({
    where: { userId_lessonId: { userId, lessonId } },
    update: { content },
    create: { userId, lessonId, content },
  });
}
