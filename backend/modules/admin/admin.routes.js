import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { programmesPageConfigSchema } from '../public/page-config.service.js';
import {
  homePageConfigSchema,
  siteConfigSchema,
} from '../public/home-site-config.service.js';
import { seoConfigSchema } from '../public/seo-config.service.js';
import {
  educatorsPageConfigSchema,
  mentorshipPageConfigSchema,
  practicePageConfigSchema,
} from '../public/listing-pages-config.service.js';
import {
  programmeDetailConfigSchema,
  educatorDetailConfigSchema,
  certificateDetailConfigSchema,
} from '../public/detail-pages-config.service.js';
import * as controller from './admin.controller.js';

const router = Router();

const listUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  role: z.enum(['STUDENT', 'EDUCATOR', 'QUALITY_MANAGER', 'ADMIN']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const idParamSchema = z.object({
  id: z.string().uuid('Invalid user ID.'),
});

const statusBodySchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
  reason: z.string().trim().max(500).optional(),
});

const rolesBodySchema = z.object({
  roles: z
    .array(z.enum(['STUDENT', 'EDUCATOR', 'QUALITY_MANAGER', 'ADMIN']))
    .min(1, 'Assign at least one role.'),
});

const safeImageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/') ||
      /^https?:\/\//i.test(val),
    'Artwork URL must start with https://, http://, or /'
  )
  .nullable()
  .optional();

const hexColorSchema = z
  .string()
  .trim()
  .refine(
    (val) => val === '' || /^#[0-9a-fA-F]{6}$/.test(val),
    'Accent color must be a 6-digit hex code like #14b57f.'
  )
  .nullable()
  .optional();

const categoryBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.'),
  description: z.string().trim().max(400).nullable().optional(),
  imageUrl: safeImageUrlSchema,
  accentColor: hexColorSchema,
  sortOrder: z.number().int().min(0).max(999).optional(),
});

const featuredBodySchema = z.object({
  isFeatured: z.boolean(),
});

const impersonateCandidatesQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const startImpersonationBodySchema = z.object({
  userId: z.string().uuid('Invalid user ID.'),
});

const stopImpersonationBodySchema = z.object({
  targetUserId: z.string().uuid('Invalid user ID.').optional(),
});

router.use(requireAuth, requireRole('ADMIN'));

router.get('/users', validate({ query: listUsersQuerySchema }), asyncHandler(controller.getUsers));

router.patch(
  '/users/:id/status',
  validate({ params: idParamSchema, body: statusBodySchema }),
  asyncHandler(controller.patchUserStatus)
);

router.patch(
  '/users/:id/roles',
  validate({ params: idParamSchema, body: rolesBodySchema }),
  asyncHandler(controller.patchUserRoles)
);

router.post(
  '/categories',
  validate({ body: categoryBodySchema }),
  asyncHandler(controller.postCategory)
);

router.patch(
  '/categories/:id',
  validate({ params: idParamSchema, body: categoryBodySchema.partial() }),
  asyncHandler(controller.patchCategory)
);

router.patch(
  '/courses/:id/featured',
  validate({ params: idParamSchema, body: featuredBodySchema }),
  asyncHandler(controller.patchCourseFeatured)
);

router.get('/pages/programmes', asyncHandler(controller.getProgrammesPageConfig));

router.put(
  '/pages/programmes',
  validate({ body: programmesPageConfigSchema }),
  asyncHandler(controller.putProgrammesPageConfig)
);

router.get('/pages/home', asyncHandler(controller.getHomePageConfigAdmin));

router.put(
  '/pages/home',
  validate({ body: homePageConfigSchema }),
  asyncHandler(controller.putHomePageConfigAdmin)
);

router.get('/pages/:pageName(educators|mentorship|practice)', asyncHandler(controller.getListingPageConfigAdmin));

router.put(
  '/pages/educators',
  validate({ body: educatorsPageConfigSchema }),
  (req, res, next) => {
    req.params.pageName = 'educators';
    return asyncHandler(controller.putListingPageConfigAdmin)(req, res, next);
  }
);

router.put(
  '/pages/mentorship',
  validate({ body: mentorshipPageConfigSchema }),
  (req, res, next) => {
    req.params.pageName = 'mentorship';
    return asyncHandler(controller.putListingPageConfigAdmin)(req, res, next);
  }
);

router.put(
  '/pages/practice',
  validate({ body: practicePageConfigSchema }),
  (req, res, next) => {
    req.params.pageName = 'practice';
    return asyncHandler(controller.putListingPageConfigAdmin)(req, res, next);
  }
);

router.get(
  '/pages/:pageName(programme-detail|educator-detail|certificate-detail)',
  asyncHandler(controller.getDetailPageConfigAdmin)
);

router.put(
  '/pages/programme-detail',
  validate({ body: programmeDetailConfigSchema }),
  (req, res, next) => {
    req.params.pageName = 'programme-detail';
    return asyncHandler(controller.putDetailPageConfigAdmin)(req, res, next);
  }
);

router.put(
  '/pages/educator-detail',
  validate({ body: educatorDetailConfigSchema }),
  (req, res, next) => {
    req.params.pageName = 'educator-detail';
    return asyncHandler(controller.putDetailPageConfigAdmin)(req, res, next);
  }
);

router.put(
  '/pages/certificate-detail',
  validate({ body: certificateDetailConfigSchema }),
  (req, res, next) => {
    req.params.pageName = 'certificate-detail';
    return asyncHandler(controller.putDetailPageConfigAdmin)(req, res, next);
  }
);

router.get('/site', asyncHandler(controller.getSiteConfigAdmin));

router.put(
  '/site',
  validate({ body: siteConfigSchema }),
  asyncHandler(controller.putSiteConfigAdmin)
);

router.get('/seo', asyncHandler(controller.getSeoConfigAdmin));

router.put(
  '/seo',
  validate({ body: seoConfigSchema }),
  asyncHandler(controller.putSeoConfigAdmin)
);

router.get(
  '/impersonate/candidates',
  validate({ query: impersonateCandidatesQuerySchema }),
  asyncHandler(controller.getImpersonationCandidates)
);

router.post(
  '/impersonate/start',
  validate({ body: startImpersonationBodySchema }),
  asyncHandler(controller.postStartImpersonation)
);

router.post(
  '/impersonate/stop',
  validate({ body: stopImpersonationBodySchema }),
  asyncHandler(controller.postStopImpersonation)
);

export default router;
