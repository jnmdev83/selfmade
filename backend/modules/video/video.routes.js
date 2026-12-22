import express, { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './video.controller.js';

const router = Router();

const lessonParamSchema = z.object({
  id: z.string().uuid('Valid lesson ID is required.'),
});

const b2UploadUrlSchema = z.object({
  lessonId: z.string().uuid('Valid lesson ID is required.'),
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(3).max(120).optional(),
  sizeBytes: z.number().int().positive().max(2 * 1024 * 1024 * 1024),
});

const b2CompleteSchema = z.object({
  lessonId: z.string().uuid('Valid lesson ID is required.'),
  objectKey: z.string().trim().min(5).max(500).optional(),
  durationSec: z.number().int().min(0).max(36000).optional(),
  isLocalFallback: z.boolean().optional(),
});

router.get(
  '/b2/status',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  asyncHandler(controller.getB2Status)
);

router.post(
  '/b2/ensure-cors',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  asyncHandler(controller.postB2EnsureCors)
);

router.post(
  '/b2/upload-url',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ body: b2UploadUrlSchema }),
  asyncHandler(controller.postB2UploadUrl)
);

router.put(
  '/b2/upload-proxy',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  express.raw({ type: '*/*', limit: '250mb' }),
  asyncHandler(controller.putB2UploadProxy)
);

router.put(
  '/b2/local-upload',
  express.raw({ type: '*/*', limit: '250mb' }),
  asyncHandler(controller.putB2LocalUpload)
);

router.get('/b2/local-stream', optionalAuth, asyncHandler(controller.getB2LocalStream));

router.put(
  '/b2/upload-compress',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  asyncHandler(controller.putB2UploadCompress)
);

router.get(
  '/b2/job/:lessonId',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  asyncHandler(controller.getB2JobStatus)
);

router.post(
  '/b2/job/:lessonId/cancel',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  asyncHandler(controller.postB2JobCancel)
);

router.post(
  '/b2/complete',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ body: b2CompleteSchema }),
  asyncHandler(controller.postB2Complete)
);

router.get(
  '/lessons/:id/playback',
  optionalAuth,
  validate({ params: lessonParamSchema }),
  asyncHandler(controller.getPlayback)
);

export default router;
