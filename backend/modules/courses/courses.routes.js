import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './courses.controller.js';

const router = Router();

const catalogueQuerySchema = z.object({
  category: z.string().trim().max(80).optional(),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
  style: z.enum(['DELIVERY', 'SWING', 'INTRADAY']).optional(),
  format: z.enum(['RECORDED', 'LIVE', 'HYBRID']).optional(),
  educatorId: z.string().uuid().optional(),
  official: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  q: z.string().trim().max(120).optional(),
  sort: z.enum(['featured', 'newest', 'price_asc', 'price_desc', 'rating']).default('featured'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(10),
});

const uuidParam = (key = 'id') => z.object({ [key]: z.string().uuid() });

const rubricCriterionSchema = z.object({
  key: z.string().trim().min(1).max(40),
  label: z.string().trim().min(2).max(100),
  maxMarks: z.coerce.number().int().min(1).max(100),
});

const safeThumbnailUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => val === '' || val.startsWith('/') || /^https?:\/\//i.test(val),
    'Thumbnail URL must start with https://, http://, or /'
  )
  .nullable()
  .optional();

const courseBodySchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters.').max(140),
  subtitle: z.string().trim().max(260).nullable().optional(),
  description: z.string().trim().min(30, 'Description must be at least 30 characters.').max(5000),
  thumbnailUrl: safeThumbnailUrlSchema,
  objectives: z.array(z.string().trim().min(4).max(240)).min(1).max(12),
  outcomes: z.array(z.string().trim().min(4).max(240)).min(1).max(12),
  prerequisitesText: z.string().trim().max(600).nullable().optional(),
  eligibilityText: z.string().trim().max(300).nullable().optional(),
  chartComplianceText: z.string().trim().max(160).nullable().optional(),
  certificateText: z.string().trim().max(160).nullable().optional(),
  rubricCriteria: z.array(rubricCriterionSchema).min(2).max(10).nullable().optional(),
  refundPolicyText: z.string().trim().min(10).max(1000),
  categoryId: z.string().uuid('Select a category.'),
  isOfficial: z.boolean().optional(),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']),
  style: z.enum(['DELIVERY', 'SWING', 'INTRADAY']),
  format: z.enum(['RECORDED', 'LIVE', 'HYBRID']),
  language: z.string().trim().min(2).max(40).optional(),
  priceInr: z.number().int().min(0).max(500000),
  maxStudents: z.number().int().min(1).max(5000).nullable().optional(),
  accessPeriodDays: z.number().int().min(30).max(3650).nullable().optional(),
  estimatedHours: z.number().min(0.5).max(500).optional(),
});

const moduleBodySchema = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().max(600).nullable().optional(),
});

const videoInputSchema = z
  .object({
    provider: z.enum(['BACKBLAZE', 'YOUTUBE']),
    youtubeId: z.string().trim().max(40).nullable().optional(),
  })
  .optional();

const lessonBodySchema = z.object({
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().max(600).nullable().optional(),
  bodyMarkdown: z.string().trim().max(20000).nullable().optional(),
  durationSec: z.number().int().min(0).max(36000).optional(),
  isFreePreview: z.boolean().optional(),
  prerequisiteLessonId: z.string().uuid().nullable().optional(),
  video: videoInputSchema,
});

const resourceSchema = z.object({
  title: z.string().trim().min(2).max(140),
  s3Key: z.string().trim().min(5).max(300),
  mimeType: z.string().trim().min(3).max(100),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
});

// Educator & Admin course builder routes (placed before /:slug)
router.get(
  '/mine',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  asyncHandler(controller.listMyCourses)
);

router.get(
  '/builder/:id',
  requireAuth,
  requireRole('EDUCATOR', 'QUALITY_MANAGER', 'ADMIN'),
  validate({ params: uuidParam('id') }),
  asyncHandler(controller.getCourseBuilder)
);

router.post(
  '/',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ body: courseBodySchema }),
  asyncHandler(controller.createCourse)
);

router.patch(
  '/:id',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('id'), body: courseBodySchema.partial() }),
  asyncHandler(controller.updateCourse)
);

router.put(
  '/:id/prerequisites',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({
    params: uuidParam('id'),
    body: z.object({ prerequisiteCourseIds: z.array(z.string().uuid()).max(10) }),
  }),
  asyncHandler(controller.putPrerequisites)
);

router.post(
  '/:id/submit',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('id') }),
  asyncHandler(controller.submitCourse)
);

router.post(
  '/:id/modules',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('id'), body: moduleBodySchema }),
  asyncHandler(controller.addModule)
);

router.put(
  '/:id/modules/reorder',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({
    params: uuidParam('id'),
    body: z.object({ moduleIds: z.array(z.string().uuid()).min(1) }),
  }),
  asyncHandler(controller.reorderModules)
);

router.patch(
  '/modules/:moduleId',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('moduleId'), body: moduleBodySchema.partial() }),
  asyncHandler(controller.updateModule)
);

router.delete(
  '/modules/:moduleId',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('moduleId') }),
  asyncHandler(controller.deleteModule)
);

router.post(
  '/modules/:moduleId/lessons',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('moduleId'), body: lessonBodySchema }),
  asyncHandler(controller.addLesson)
);

router.put(
  '/modules/:moduleId/lessons/reorder',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({
    params: uuidParam('moduleId'),
    body: z.object({ lessonIds: z.array(z.string().uuid()).min(1) }),
  }),
  asyncHandler(controller.reorderLessons)
);

router.patch(
  '/lessons/:lessonId',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('lessonId'), body: lessonBodySchema.partial() }),
  asyncHandler(controller.updateLesson)
);

router.delete(
  '/lessons/:lessonId',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('lessonId') }),
  asyncHandler(controller.deleteLesson)
);

router.post(
  '/lessons/:lessonId/resources',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('lessonId'), body: resourceSchema }),
  asyncHandler(controller.addResource)
);

// Public catalogue & programme detail
router.get('/', validate({ query: catalogueQuerySchema }), asyncHandler(controller.listCatalogue));
router.get('/:slug', asyncHandler(controller.getProgrammeDetail));

export default router;
