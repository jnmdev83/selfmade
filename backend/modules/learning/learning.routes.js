import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { optionalAuth, requireAuth } from '../../middleware/auth.js';
import * as controller from './learning.controller.js';

const uuidParam = z.object({
  id: z.string().uuid('Invalid lesson ID.'),
});

const enrolFreeSchema = z.object({
  courseId: z.string().uuid('Invalid course ID.'),
});

const progressBodySchema = z.object({
  lastPositionSec: z.number().int().min(0).max(86400).optional(),
  isCompleted: z.boolean().optional(),
});

const noteBodySchema = z.object({
  content: z.string().max(20000),
});

export const enrolmentsRouter = Router();
enrolmentsRouter.post(
  '/free',
  requireAuth,
  validate({ body: enrolFreeSchema }),
  asyncHandler(controller.postFreeEnrolment)
);

export const learningRouter = Router();
learningRouter.get('/home', requireAuth, asyncHandler(controller.getMyLearningHome));
learningRouter.get('/courses', requireAuth, asyncHandler(controller.getMyLearningCourses));
learningRouter.get('/courses/:slug', requireAuth, asyncHandler(controller.getClassroom));

export const lessonsRouter = Router();
lessonsRouter.get(
  '/:id/playback',
  optionalAuth,
  validate({ params: uuidParam }),
  asyncHandler(controller.getLessonPlayback)
);
lessonsRouter.put(
  '/:id/progress',
  requireAuth,
  validate({ params: uuidParam, body: progressBodySchema }),
  asyncHandler(controller.putLessonProgress)
);
lessonsRouter.get(
  '/:id/notes',
  requireAuth,
  validate({ params: uuidParam }),
  asyncHandler(controller.getLessonNote)
);
lessonsRouter.put(
  '/:id/notes',
  requireAuth,
  validate({ params: uuidParam, body: noteBodySchema }),
  asyncHandler(controller.putLessonNote)
);
