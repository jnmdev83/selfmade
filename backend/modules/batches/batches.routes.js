import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './batches.controller.js';

const router = Router();

const idParam = z.object({ id: z.string().uuid('Invalid batch ID.') });

const listQuerySchema = z.object({
  courseId: z.string().uuid().optional(),
  status: z.enum(['UPCOMING', 'ACTIVE', 'COMPLETED', 'ARCHIVED']).optional(),
});

const createBatchSchema = z.object({
  courseId: z.string().uuid('Invalid course ID.'),
  name: z.string().trim().min(3).max(120),
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, hyphens, and underscores.'),
  startDate: z.string().datetime('Provide an ISO start date/time.'),
  endDate: z.string().datetime().nullable().optional(),
  maxStudents: z.number().int().min(1).max(2000).nullable().optional(),
  scheduleNote: z.string().trim().max(400).nullable().optional(),
  status: z.enum(['UPCOMING', 'ACTIVE', 'COMPLETED', 'ARCHIVED']).optional(),
});

const patchBatchSchema = createBatchSchema.omit({ courseId: true }).partial();

const assignEnrolmentSchema = z.object({
  enrolmentId: z.string().uuid('Invalid enrolment ID.'),
});

router.use(requireAuth, requireRole('EDUCATOR', 'ADMIN'));

router.get('/', validate({ query: listQuerySchema }), asyncHandler(controller.listBatches));
router.post('/', validate({ body: createBatchSchema }), asyncHandler(controller.postBatch));
router.patch(
  '/:id',
  validate({ params: idParam, body: patchBatchSchema }),
  asyncHandler(controller.patchBatch)
);
router.post(
  '/:id/enrolments',
  validate({ params: idParam, body: assignEnrolmentSchema }),
  asyncHandler(controller.postBatchEnrolment)
);

export default router;
