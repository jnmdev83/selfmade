import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './studio.controller.js';

const router = Router();

const studentsQuerySchema = z.object({
  courseId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  completion: z.enum(['ALL', 'COMPLETED', 'IN_PROGRESS', 'NOT_STARTED']).optional(),
  scope: z.enum(['mine', 'all']).optional(),
  q: z.string().trim().max(100).optional(),
});

router.get('/overview', requireAuth, asyncHandler(controller.getOverview));

router.get(
  '/students',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ query: studentsQuerySchema }),
  asyncHandler(controller.getStudents)
);

export default router;
