import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './revenue.controller.js';

const router = Router();

const ratesSchema = z.object({
  platformFeePct: z.coerce.number().min(0).max(50).optional(),
  gstPct: z.coerce.number().min(0).max(28).optional(),
  tdsPct: z.coerce.number().min(0).max(20).optional(),
});

const payoutSchema = z.object({
  educatorId: z.string().uuid('Invalid educator ID.'),
  notes: z.string().trim().max(400).optional(),
});

router.use(requireAuth);

router.get(
  '/educator/overview',
  requireRole('EDUCATOR', 'ADMIN'),
  asyncHandler(controller.getEducatorOverview)
);

router.get(
  '/admin/summary',
  requireRole('ADMIN'),
  asyncHandler(controller.getAdminSummary)
);

router.put(
  '/admin/settings',
  requireRole('ADMIN'),
  validate({ body: ratesSchema }),
  asyncHandler(controller.putAdminRates)
);

router.post(
  '/admin/payouts',
  requireRole('ADMIN'),
  validate({ body: payoutSchema }),
  asyncHandler(controller.postAdminPayout)
);

export default router;
