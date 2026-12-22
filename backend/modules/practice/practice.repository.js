import { prisma } from '../../config/db.js';

export function listExercises({ courseId = null, type = null, userId = null } = {}) {
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  return prisma.exercise.findMany({
    where: {
      deletedAt: null,
      candleEndAt: { lte: cutoff },
      ...(courseId ? { courseId } : {}),
      ...(type ? { type } : {}),
    },
    orderBy: [{ isPublicDemo: 'desc' }, { createdAt: 'asc' }],
    include: {
      course: { select: { id: true, title: true, slug: true } },
      ...(userId
        ? {
            attempts: {
              where: { userId },
              orderBy: [{ createdAt: 'desc' }],
              take: 3,
              select: { id: true, scorePct: true, feedbackText: true, createdAt: true },
            },
          }
        : {}),
    },
  });
}

export function findExerciseBySlug(slug, userId = null) {
  return prisma.exercise.findFirst({
    where: { slug, deletedAt: null },
    include: {
      course: { select: { id: true, title: true, slug: true, educatorId: true } },
      ...(userId
        ? {
            attempts: {
              where: { userId },
              orderBy: [{ createdAt: 'desc' }],
              take: 10,
            },
          }
        : {}),
    },
  });
}

export function findCourseOwnership(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    select: { id: true, educatorId: true, title: true, slug: true },
  });
}

export function createExerciseRecord(data) {
  return prisma.exercise.create({
    data,
    include: { course: { select: { id: true, title: true, slug: true } } },
  });
}

export function listExercisesForBuilder(courseId) {
  return prisma.exercise.findMany({
    where: { courseId, deletedAt: null },
    orderBy: [{ createdAt: 'asc' }],
  });
}

export function listAllExercisesForAdmin() {
  return prisma.exercise.findMany({
    where: { deletedAt: null },
    orderBy: [{ isPublicDemo: 'desc' }, { createdAt: 'desc' }],
    include: {
      course: { select: { id: true, title: true, slug: true } },
    },
  });
}

export function findExerciseById(id) {
  return prisma.exercise.findFirst({
    where: { id, deletedAt: null },
    include: {
      course: { select: { id: true, educatorId: true, title: true, slug: true, status: true } },
    },
  });
}

export function updateExerciseRecord(id, data) {
  return prisma.exercise.update({
    where: { id },
    data,
    include: { course: { select: { id: true, title: true, slug: true } } },
  });
}

export function softDeleteExerciseRecord(id) {
  return prisma.exercise.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}

export function createAttemptRecord(data) {
  return prisma.practiceAttempt.create({
    data,
  });
}
