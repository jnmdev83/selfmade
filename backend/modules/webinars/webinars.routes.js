import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './webinars.controller.js';

const router = Router();

const idParam = z.object({ id: z.string().uuid('Invalid webinar ID.') });
const hostIdParam = z.object({ hostId: z.string().uuid('Invalid host ID.') });
const idOrSlugParam = z.object({ idOrSlug: z.string().trim().min(1).max(160) });

const hostProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter host name.').max(100).optional(),
  city: z.string().trim().max(80).nullable().optional(),
  headline: z.string().trim().min(4, 'Add a short headline.').max(160).optional(),
  biography: z.string().trim().min(10, 'Add a short bio.').max(3000).optional(),
  tradingExperienceYears: z.coerce.number().int().min(0).max(60).optional(),
  specialisations: z.array(z.string().trim().min(2).max(60)).max(8).optional(),
  languages: z.array(z.string().trim().min(2).max(40)).max(6).optional(),
  certifications: z.array(z.string().trim().min(2).max(120)).max(10).optional(),
  sebiRegistered: z.boolean().optional(),
  sebiRegistrationNo: z.string().trim().max(80).nullable().optional(),
  websiteUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => !v || /^https?:\/\//i.test(v),
      'Website URL must start with https:// or http://'
    )
    .nullable()
    .optional(),
  photoS3Key: z.string().trim().max(300).nullable().optional(),
});

const safeImageUrl = z
  .string()
  .trim()
  .max(600)
  .refine(
    (v) => !v || v.startsWith('/') || /^https?:\/\//i.test(v),
    'Cover image URL must start with https://, http://, or /'
  )
  .nullable()
  .optional();

const upcomingQuery = z.object({
  limit: z.coerce.number().int().min(1).max(20).optional(),
});

const createWebinarSchema = z.object({
  title: z.string().trim().min(4, 'Enter a webinar title.').max(140),
  description: z.string().trim().min(10, 'Add a short description.').max(2000),
  topicTag: z.string().trim().min(2).max(30).optional(),
  coverImageUrl: safeImageUrl,
  startsAt: z.string().datetime('Provide an ISO start date/time.'),
  durationMin: z.coerce.number().int().min(15).max(360),
  priceInr: z.coerce.number().int().min(0).max(50000).default(0),
  capacity: z.coerce.number().int().min(1).max(5000).nullable().optional(),
  status: z.enum(['SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED']).optional(),
});

const updateWebinarSchema = createWebinarSchema.partial();

const joinTokenSchema = z.object({
  displayName: z.string().trim().max(60).optional(),
  hostToken: z.string().trim().max(2048).optional(),
});

const endWebinarBodySchema = z
  .object({
    hostToken: z.string().trim().max(2048).optional(),
    hostEndToken: z.string().trim().max(2048).optional(),
  })
  .optional();

const sandboxOrderSchema = z.object({
  razorpayOrderId: z.string().trim().min(4).max(120),
});

const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().trim().min(4).max(120),
  razorpayPaymentId: z.string().trim().min(4).max(120),
  razorpaySignature: z.string().trim().min(16).max(256),
});

// Public upcoming rotation feed (auto-filters ended webinars)
router.get('/upcoming', validate({ query: upcomingQuery }), asyncHandler(controller.getUpcoming));

// CMS / Host management routes (must be registered BEFORE /:idOrSlug)
router.get(
  '/manage/list',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  asyncHandler(controller.getManaged)
);
router.patch(
  '/hosts/:hostId/profile',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: hostIdParam, body: hostProfileSchema }),
  asyncHandler(controller.patchHostProfile)
);
router.post(
  '/',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ body: createWebinarSchema }),
  asyncHandler(controller.postCreate)
);
router.patch(
  '/:id',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: idParam, body: updateWebinarSchema }),
  asyncHandler(controller.patchUpdate)
);
router.post(
  '/:id/host-launch-token',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: idParam }),
  asyncHandler(controller.postHostLaunchToken)
);
router.post(
  '/:id/end',
  optionalAuth,
  validate({ params: idParam, body: endWebinarBodySchema }),
  asyncHandler(controller.postEnd)
);
router.delete(
  '/:id',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: idParam }),
  asyncHandler(controller.remove)
);

// Public detail & join-token endpoints
router.get(
  '/:idOrSlug',
  optionalAuth,
  validate({ params: idOrSlugParam }),
  asyncHandler(controller.getOne)
);
router.post(
  '/:idOrSlug/join-token',
  optionalAuth,
  validate({ params: idOrSlugParam, body: joinTokenSchema }),
  asyncHandler(controller.postJoinToken)
);

// Paid registration checkout & verification
router.post(
  '/:idOrSlug/checkout',
  requireAuth,
  validate({ params: idOrSlugParam }),
  asyncHandler(controller.postCheckout)
);
router.post(
  '/:idOrSlug/verify-payment',
  requireAuth,
  validate({ params: idOrSlugParam, body: verifyPaymentSchema }),
  asyncHandler(controller.postVerifyPayment)
);
router.post(
  '/:idOrSlug/dev-confirm-payment',
  requireAuth,
  validate({ params: idOrSlugParam, body: sandboxOrderSchema }),
  asyncHandler(controller.postDevConfirmPayment)
);

export default router;
