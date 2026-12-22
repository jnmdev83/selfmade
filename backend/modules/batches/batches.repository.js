import { prisma } from '../../config/db.js';

export function findCourseWithOwner(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    select: { id: true, title: true, slug: true, educatorId: true },
  });
}

export function findBatchWithCourse(batchId) {
  return prisma.courseBatch.findUnique({
    where: { id: batchId },
    include: {
      course: { select: { id: true, title: true, slug: true, educatorId: true } },
    },
  });
}

export function listBatches({ educatorId = null, courseId = null, status = null }) {
  return prisma.courseBatch.findMany({
    where: {
      ...(courseId ? { courseId } : {}),
      ...(status ? { status } : {}),
      course: {
        deletedAt: null,
        ...(educatorId ? { educatorId } : {}),
      },
    },
    orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
    include: {
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          format: true,
          educatorId: true,
          educator: { select: { profile: { select: { fullName: true } }, email: true } },
          modules: {
            where: { deletedAt: null },
            select: {
              lessons: { where: { deletedAt: null }, select: { id: true } },
            },
          },
        },
      },
      enrolments: {
        where: { status: 'ACTIVE' },
        select: {
          id: true,
          userId: true,
          completedAt: true,
          lessonProgress: {
            where: { isCompleted: true },
            select: { lessonId: true },
          },
        },
      },
      liveSessions: {
        where: { deletedAt: null },
        select: { id: true, startsAt: true, status: true },
      },
    },
  });
}

export function createBatchRecord(data) {
  return prisma.courseBatch.create({
    data,
    include: {
      course: { select: { id: true, title: true, slug: true } },
    },
  });
}

export function updateBatchRecord(id, data) {
  return prisma.courseBatch.update({
    where: { id },
    data,
    include: {
      course: { select: { id: true, title: true, slug: true } },
    },
  });
}

export function countActiveEnrolmentsInBatch(batchId) {
  return prisma.enrolment.count({
    where: { batchId, status: 'ACTIVE' },
  });
}

export function findEnrolmentById(enrolmentId) {
  return prisma.enrolment.findUnique({
    where: { id: enrolmentId },
    select: { id: true, userId: true, courseId: true, batchId: true, status: true },
  });
}

export function assignEnrolmentBatch(enrolmentId, batchId) {
  return prisma.enrolment.update({
    where: { id: enrolmentId },
    data: { batchId },
    select: { id: true, userId: true, courseId: true, batchId: true, status: true },
  });
}
