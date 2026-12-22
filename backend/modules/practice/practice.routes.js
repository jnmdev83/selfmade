import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './practice.controller.js';

const router = Router();

const slugParam = z.object({ slug: z.string().trim().min(2).max(160) });
const uuidParam = (key = 'id') => z.object({ [key]: z.string().uuid('Invalid UUID.') });

const listQuerySchema = z.object({
  courseId: z.string().uuid().optional(),
  type: z
    .enum([
      'TREND_IDENTIFICATION',
      'SUPPORT_RESISTANCE',
      'CHART_PATTERN',
      'ENTRY_EXIT_REASONING',
      'STOP_TARGET_PLACEMENT',
      'SIMULATED_TRADE',
    ])
    .optional(),
});

const candleSchema = z.object({
  time: z.string().min(4),
  open: z.number().positive(),
  high: z.number().positive(),
  low: z.number().positive(),
  close: z.number().positive(),
});

const createExerciseSchema = z.object({
  courseId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(6).max(160),
  prompt: z.string().trim().min(15).max(3000),
  type: z.enum([
    'TREND_IDENTIFICATION',
    'SUPPORT_RESISTANCE',
    'CHART_PATTERN',
    'ENTRY_EXIT_REASONING',
    'STOP_TARGET_PLACEMENT',
    'SIMULATED_TRADE',
  ]),
  symbol: z.string().trim().min(2).max(40),
  exchange: z.enum(['NSE', 'BSE']).default('NSE'),
  timeframe: z.string().trim().min(1).max(20).default('1D'),
  candleEndAt: z.string().datetime(),
  candlesJson: z.array(candleSchema).min(5).max(365),
  solutionJson: z.record(z.any()),
  isPublicDemo: z.boolean().optional(),
});

const submitAttemptSchema = z.object({
  selectedOption: z.string().trim().max(120).optional(),
  supportLevel: z.coerce.number().positive().optional(),
  resistanceLevel: z.coerce.number().positive().optional(),
  direction: z.enum(['LONG', 'SHORT']).optional(),
  entryPrice: z.coerce.number().positive().optional(),
  stopLoss: z.coerce.number().positive().optional(),
  targetPrice: z.coerce.number().positive().optional(),
  quantity: z.coerce.number().int().positive().optional(),
  reasoning: z.string().trim().max(2000).optional(),
});

router.get(
  '/exercises',
  optionalAuth,
  validate({ query: listQuerySchema }),
  asyncHandler(controller.listExercises)
);

router.get(
  '/exercises/:slug',
  optionalAuth,
  validate({ params: slugParam }),
  asyncHandler(controller.getExercise)
);

router.post(
  '/exercises/:slug/attempts',
  requireAuth,
  validate({ params: slugParam, body: submitAttemptSchema }),
  asyncHandler(controller.postAttempt)
);

router.get(
  '/admin/exercises',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(controller.listAllExercisesForAdmin)
);

router.get(
  '/courses/:courseId/manage',
  requireAuth,
  requireRole('EDUCATOR', 'QUALITY_MANAGER', 'ADMIN'),
  validate({ params: uuidParam('courseId') }),
  asyncHandler(controller.listCourseExercisesForBuilder)
);

router.post(
  '/exercises',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ body: createExerciseSchema }),
  asyncHandler(controller.postExercise)
);

router.patch(
  '/exercises/:id',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('id'), body: createExerciseSchema.partial() }),
  asyncHandler(controller.patchExercise)
);

router.delete(
  '/exercises/:id',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('id') }),
  asyncHandler(controller.removeExercise)
);

export default router;
