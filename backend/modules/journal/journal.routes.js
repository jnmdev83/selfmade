import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './journal.controller.js';

const router = Router();

const idParam = z.object({ id: z.string().uuid('Invalid journal entry ID.') });

const attachmentSchema = z.object({
  s3Key: z.string().trim().min(3).max(400),
  mimeType: z.string().trim().min(3).max(100),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
});

const listQuerySchema = z.object({
  style: z.enum(['DELIVERY', 'SWING', 'INTRADAY']).optional(),
  direction: z.enum(['LONG', 'SHORT']).optional(),
  q: z.string().trim().max(80).optional(),
});

const createEntrySchema = z.object({
  symbol: z.string().trim().min(1).max(32),
  exchange: z.enum(['NSE', 'BSE']).default('NSE'),
  tradeDate: z.string().min(8).max(40),
  style: z.enum(['DELIVERY', 'SWING', 'INTRADAY']),
  direction: z.enum(['LONG', 'SHORT']),
  entryPrice: z.coerce.number().positive(),
  stopLoss: z.coerce.number().positive(),
  targetPrice: z.coerce.number().positive(),
  exitPrice: z.coerce.number().positive().nullable().optional(),
  quantity: z.coerce.number().int().positive().max(1000000),
  setupName: z.string().trim().min(2).max(120),
  entryReason: z.string().trim().min(5).max(3000),
  exitReason: z.string().trim().max(3000).nullable().optional(),
  mistakes: z.string().trim().max(1000).nullable().optional(),
  lessonsLearned: z.string().trim().max(3000).nullable().optional(),
  isSharedWithEducator: z.boolean().optional(),
  attachments: z.array(attachmentSchema).max(4).optional(),
});

const patchEntrySchema = createEntrySchema.partial();

const sharedQuerySchema = z.object({
  studentId: z.string().uuid().optional(),
});

router.use(requireAuth);

router.get('/', validate({ query: listQuerySchema }), asyncHandler(controller.getMine));
router.post('/', validate({ body: createEntrySchema }), asyncHandler(controller.postEntry));
router.patch(
  '/:id',
  validate({ params: idParam, body: patchEntrySchema }),
  asyncHandler(controller.patchEntry)
);
router.delete(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(controller.deleteEntry)
);

router.get(
  '/shared',
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ query: sharedQuerySchema }),
  asyncHandler(controller.getShared)
);

export default router;
