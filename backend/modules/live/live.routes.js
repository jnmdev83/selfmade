import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './live.controller.js';

const router = Router();

const courseParam = z.object({ courseId: z.string().uuid('Invalid course ID.') });
const idParam = z.object({ id: z.string().uuid('Invalid live session ID.') });

const createSessionSchema = z.object({
  title: z.string().trim().min(4).max(160),
  agenda: z.string().trim().min(10).max(2000),
  platform: z.enum(['GOOGLE_MEET', 'ZOOM']).default('GOOGLE_MEET'),
  meetingUrl: z.string().trim().url('Enter a valid https:// Meet or Zoom link.'),
  startsAt: z.string().datetime('Provide an ISO date/time.'),
  durationMin: z.number().int().min(10).max(480),
  batchId: z.string().uuid().nullable().optional(),
  capacity: z.number().int().min(1).max(2000).nullable().optional(),
  notesText: z.string().trim().max(5000).nullable().optional(),
});

const patchSessionSchema = createSessionSchema.partial().extend({
  status: z.enum(['SCHEDULED', 'LIVE', 'COMPLETED', 'CANCELLED']).optional(),
  recording: z
    .object({
      provider: z.enum(['BACKBLAZE', 'YOUTUBE']).optional(),
      playbackId: z.string().trim().max(200).nullable().optional(),
      s3Key: z.string().trim().max(300).nullable().optional(),
      durationSec: z.number().int().min(0).max(36000).optional(),
    })
    .optional(),
});

const attendanceSchema = z.object({
  status: z.enum(['REGISTERED', 'PRESENT', 'ABSENT']).optional(),
  userId: z.string().uuid().optional(),
  sendReminders: z.boolean().optional(),
});

router.get(
  '/courses/:courseId/sessions',
  optionalAuth,
  validate({ params: courseParam }),
  asyncHandler(controller.listSessions)
);

router.post(
  '/courses/:courseId/sessions',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: courseParam, body: createSessionSchema }),
  asyncHandler(controller.createSession)
);

router.patch(
  '/sessions/:id',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: idParam, body: patchSessionSchema }),
  asyncHandler(controller.patchSession)
);

router.post(
  '/sessions/:id/attendance',
  requireAuth,
  validate({ params: idParam, body: attendanceSchema }),
  asyncHandler(controller.postAttendance)
);

export default router;
