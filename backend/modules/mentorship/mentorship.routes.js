import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './mentorship.controller.js';

const router = Router();

const idParam = z.object({ id: z.string().uuid('Invalid UUID.') });

const slotsQuery = z.object({
  educatorId: z.string().uuid().optional(),
  mode: z.enum(['ONE_TO_ONE', 'GROUP']).optional(),
});

const createSlotSchema = z.object({
  title: z.string().trim().min(5).max(160),
  mode: z.enum(['ONE_TO_ONE', 'GROUP']).default('ONE_TO_ONE'),
  startsAt: z.string().datetime('Provide an ISO date/time.'),
  durationMin: z.coerce.number().int().min(15).max(240),
  capacity: z.coerce.number().int().min(1).max(50).optional(),
  feeInr: z.coerce.number().int().min(0).max(50000).optional(),
  meetingUrl: z.string().trim().url('Enter a valid https:// Google Meet or Zoom URL.'),
  notes: z.string().trim().max(1500).nullable().optional(),
});

const bookSchema = z.object({
  goalNote: z.string().trim().min(5, 'Share what trading skill or topic you want to focus on.').max(1000),
});

const patchBookingSchema = z.object({
  status: z.enum(['BOOKED', 'COMPLETED', 'CANCELLED']).optional(),
  learningPlanText: z.string().trim().max(3000).optional(),
});

router.get(
  '/slots',
  optionalAuth,
  validate({ query: slotsQuery }),
  asyncHandler(controller.getSlots)
);
router.get('/my', requireAuth, asyncHandler(controller.getMyOverview));
router.post(
  '/slots',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ body: createSlotSchema }),
  asyncHandler(controller.postSlot)
);
router.post(
  '/slots/:id/book',
  requireAuth,
  validate({ params: idParam, body: bookSchema }),
  asyncHandler(controller.postBooking)
);
router.patch(
  '/bookings/:id',
  requireAuth,
  validate({ params: idParam, body: patchBookingSchema }),
  asyncHandler(controller.patchBooking)
);

export default router;
