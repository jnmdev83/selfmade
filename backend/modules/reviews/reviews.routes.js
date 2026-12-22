import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './reviews.controller.js';

const router = Router();

const courseParam = z.object({ courseId: z.string().uuid('Invalid course ID.') });
const idParam = z.object({ id: z.string().uuid('Invalid review ID.') });

const reviewBodySchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(10, 'Write at least 10 characters describing what you learned.').max(2000),
});

router.get(
  '/courses/:courseId/manage',
  requireAuth,
  requireRole('EDUCATOR', 'QUALITY_MANAGER', 'ADMIN'),
  validate({ params: courseParam }),
  asyncHandler(controller.listCourseReviewsForStaff)
);

router.get(
  '/courses/:courseId',
  optionalAuth,
  validate({ params: courseParam }),
  asyncHandler(controller.listReviews)
);

router.post(
  '/courses/:courseId',
  requireAuth,
  validate({ params: courseParam, body: reviewBodySchema }),
  asyncHandler(controller.postReview)
);

router.patch(
  '/:id/visibility',
  requireAuth,
  requireRole('ADMIN', 'QUALITY_MANAGER'),
  validate({ params: idParam, body: z.object({ isHidden: z.boolean() }) }),
  asyncHandler(controller.patchReviewVisibility)
);

router.delete(
  '/:id',
  requireAuth,
  validate({ params: idParam }),
  asyncHandler(controller.deleteReview)
);

export default router;
