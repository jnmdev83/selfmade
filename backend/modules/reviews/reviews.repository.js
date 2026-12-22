import { prisma } from '../../config/db.js';

export function findCourseForReview(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    select: { id: true, title: true, educatorId: true, status: true },
  });
}

export function findActiveEnrolment(userId, courseId) {
  return prisma.enrolment.findFirst({
    where: { userId, courseId, status: 'ACTIVE' },
    select: { id: true },
  });
}

export function listVisibleCourseReviews(courseId) {
  return prisma.review.findMany({
    where: { courseId, deletedAt: null, isHidden: false },
    orderBy: [{ createdAt: 'desc' }],
    include: {
      user: { select: { id: true, profile: { select: { fullName: true } } } },
    },
  });
}

export function listAllCourseReviewsForStaff(courseId) {
  return prisma.review.findMany({
    where: { courseId, deletedAt: null },
    orderBy: [{ createdAt: 'desc' }],
    include: {
      user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
    },
  });
}

export function findReviewById(id) {
  return prisma.review.findFirst({
    where: { id, deletedAt: null },
    include: { course: { select: { id: true, educatorId: true } } },
  });
}
