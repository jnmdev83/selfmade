import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './quality.controller.js';

const router = Router();

const listQuerySchema = z.object({
  status: z
    .enum(['PENDING', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'VERIFIED', 'REJECTED', 'SUSPENDED'])
    .optional(),
});

const idParamSchema = z.object({
  id: z.string().uuid('Invalid application ID.'),
});

const decisionSchema = z.object({
  decision: z.enum(['UNDER_REVIEW', 'CHANGES_REQUESTED', 'VERIFIED', 'REJECTED', 'SUSPENDED']),
  notes: z.string().trim().max(2000).optional(),
});

const courseListQuerySchema = z.object({
  status: z
    .enum([
      'DRAFT',
      'SUBMITTED',
      'UNDER_REVIEW',
      'CHANGES_REQUESTED',
      'APPROVED',
      'PUBLISHED',
      'SUSPENDED',
    ])
    .optional(),
});

const courseDecisionSchema = z.object({
  decision: z.enum(['UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'SUSPENDED']),
  notes: z.string().trim().max(2000).optional(),
});

router.use(requireAuth, requireRole('QUALITY_MANAGER', 'ADMIN'));

router.get(
  '/educator-applications',
  validate({ query: listQuerySchema }),
  asyncHandler(controller.listApplications)
);

router.get(
  '/educator-applications/:id',
  validate({ params: idParamSchema }),
  asyncHandler(controller.getApplication)
);

router.post(
  '/educator-applications/:id/decision',
  validate({ params: idParamSchema, body: decisionSchema }),
  asyncHandler(controller.decideApplication)
);

router.get(
  '/courses',
  validate({ query: courseListQuerySchema }),
  asyncHandler(controller.listCourses)
);

router.get(
  '/courses/:id',
  validate({ params: idParamSchema }),
  asyncHandler(controller.getCourse)
);

router.post(
  '/courses/:id/decision',
  validate({ params: idParamSchema, body: courseDecisionSchema }),
  asyncHandler(controller.decideCourse)
);

export default router;
