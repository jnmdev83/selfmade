import { prisma } from '../../config/db.js';
import { containsBlockedStockTip } from '../../config/constants.js';
import { AppError } from '../../utils/errors.js';
import * as reviewsRepo from './reviews.repository.js';

async function syncCourseAndEducatorRating(tx, courseId, educatorId) {
  const agg = await tx.review.aggregate({
    where: { courseId, deletedAt: null, isHidden: false },
    _avg: { rating: true },
    _count: { _all: true },
  });

  await tx.course.update({
    where: { id: courseId },
    data: {
      ratingAvg: Number((agg._avg.rating || 0).toFixed(2)),
      ratingCount: agg._count._all,
    },
  });

  const edAgg = await tx.review.aggregate({
    where: {
      deletedAt: null,
      isHidden: false,
      course: { educatorId, deletedAt: null },
    },
    _avg: { rating: true },
    _count: { _all: true },
  });

  await tx.educatorProfile.updateMany({
    where: { userId: educatorId },
    data: {
      ratingAvg: Number((edAgg._avg.rating || 0).toFixed(2)),
      ratingCount: edAgg._count._all,
    },
  });
}

/**
 * Lists visible verified learner reviews for a course along with rating distribution.
 * @param {string} courseId
 * @param {{ id: string }|null} user
 */
export async function getCourseReviews(courseId, user = null) {
  const course = await reviewsRepo.findCourseForReview(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Programme not found.');
  }

  const rows = await reviewsRepo.listVisibleCourseReviews(courseId);
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const r of rows) {
    distribution[r.rating] = (distribution[r.rating] || 0) + 1;
    sum += r.rating;
  }

  let canReview = false;
  if (user) {
    const enr = await reviewsRepo.findActiveEnrolment(user.id, courseId);
    canReview = Boolean(enr);
  }

  return {
    ratingAvg: rows.length > 0 ? Number((sum / rows.length).toFixed(2)) : 0,
    ratingCount: rows.length,
    distribution,
    canReview,
    reviews: rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      studentName: r.user?.profile?.fullName || 'Verified Learner',
      rating: r.rating,
      comment: r.comment,
      isVerified: r.isVerified,
      createdAt: r.createdAt,
    })),
  };
}

/**
 * Creates or updates an enrolled student's review and recalculates course & educator rating.
 * @param {string} courseId
 * @param {{ id: string }} user
 * @param {{ rating: number, comment: string }} input
 */
export async function upsertCourseReview(courseId, user, input) {
  const course = await reviewsRepo.findCourseForReview(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Programme not found.');
  }
  const enr = await reviewsRepo.findActiveEnrolment(user.id, courseId);
  if (!enr) {
    throw new AppError(403, 'ENROLMENT_REQUIRED', 'Only enrolled learners can review this programme.');
  }

  if (containsBlockedStockTip(input.comment)) {
    throw new AppError(
      400,
      'REVIEW_BLOCKED_CONTENT',
      'Reviews must not contain stock tips, buy/sell signals, or profit guarantees.'
    );
  }

  const review = await prisma.$transaction(async (tx) => {
    const saved = await tx.review.upsert({
      where: { courseId_userId: { courseId, userId: user.id } },
      update: {
        rating: input.rating,
        comment: input.comment,
        isHidden: false,
        deletedAt: null,
      },
      create: {
        courseId,
        userId: user.id,
        rating: input.rating,
        comment: input.comment,
        isVerified: true,
      },
    });
    await syncCourseAndEducatorRating(tx, courseId, course.educatorId);
    return saved;
  });

  return review;
}

/**
 * Deletes own review or moderates (hides) a review as Admin/Quality Manager.
 * @param {string} reviewId
 * @param {{ id: string, roles: string[] }} user
 */
export async function deleteOrHideReview(reviewId, user) {
  const rev = await reviewsRepo.findReviewById(reviewId);
  if (!rev) {
    throw new AppError(404, 'REVIEW_NOT_FOUND', 'Review not found.');
  }
  const isStaff = user.roles.includes('ADMIN') || user.roles.includes('QUALITY_MANAGER');
  if (rev.userId !== user.id && !isStaff) {
    throw new AppError(403, 'FORBIDDEN', 'You can only remove your own review.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.review.update({
      where: { id: reviewId },
      data: rev.userId === user.id ? { deletedAt: new Date() } : { isHidden: true },
    });
    await syncCourseAndEducatorRating(tx, rev.courseId, rev.course.educatorId);
  });

  return { removed: true };
}

/**
 * Lists all non-deleted reviews (including hidden) for course staff in CMS.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 */
export async function getCourseReviewsForStaff(courseId, user) {
  const course = await reviewsRepo.findCourseForReview(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Programme not found.');
  }
  const canInspect =
    course.educatorId === user.id ||
    user.roles.includes('ADMIN') ||
    user.roles.includes('QUALITY_MANAGER');
  if (!canInspect) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to inspect reviews.');
  }

  const rows = await reviewsRepo.listAllCourseReviewsForStaff(courseId);
  return {
    reviews: rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      studentName: r.user?.profile?.fullName || r.user?.email || 'Verified Learner',
      studentEmail: r.user?.email || null,
      rating: r.rating,
      comment: r.comment,
      isVerified: r.isVerified,
      isHidden: r.isHidden,
      createdAt: r.createdAt,
    })),
  };
}

/**
 * Toggles visibility (isHidden) of a review for Admin or Quality Manager and syncs ratings.
 * @param {string} reviewId
 * @param {{ id: string, roles: string[] }} user
 * @param {boolean} isHidden
 */
export async function setReviewVisibility(reviewId, user, isHidden) {
  const rev = await reviewsRepo.findReviewById(reviewId);
  if (!rev) {
    throw new AppError(404, 'REVIEW_NOT_FOUND', 'Review not found.');
  }
  if (!user.roles.includes('ADMIN') && !user.roles.includes('QUALITY_MANAGER')) {
    throw new AppError(403, 'FORBIDDEN', 'Only Admin or Quality Manager can moderate reviews.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.review.update({
      where: { id: reviewId },
      data: { isHidden: Boolean(isHidden) },
    });
    await syncCourseAndEducatorRating(tx, rev.courseId, rev.course.educatorId);
    return saved;
  });

  return { review: updated };
}
