import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './educators.controller.js';

const router = Router();

const listQuerySchema = z.object({
  specialisation: z.string().trim().max(80).optional(),
  language: z.string().trim().max(40).optional(),
  q: z.string().trim().max(100).optional(),
});

const idParamSchema = z.object({
  id: z.string().uuid('Invalid educator ID.'),
});

const applySchema = z.object({
  headline: z.string().trim().min(10, 'Headline must be at least 10 characters.').max(140),
  biography: z.string().trim().min(40, 'Biography must be at least 40 characters.').max(3000),
  tradingExperienceYears: z.number().int().min(1).max(60),
  teachingExperience: z.string().trim().max(1500).nullable().optional(),
  specialisations: z.array(z.string().trim().min(2).max(60)).min(1).max(8),
  methodSummary: z.string().trim().min(20, 'Describe your teaching method.').max(2000),
  education: z.array(z.string().trim().min(2).max(120)).max(10).optional(),
  certifications: z.array(z.string().trim().min(2).max(120)).max(10).optional(),
  sebiRegistered: z.boolean().optional(),
  sebiRegistrationNo: z.string().trim().max(80).nullable().optional(),
  languages: z.array(z.string().trim().min(2).max(40)).min(1).max(6),
  websiteUrl: z.string().trim().url('Enter a valid URL starting with https://').nullable().optional().or(z.literal('')),
  photoS3Key: z.string().trim().max(300).nullable().optional(),
  documentS3Keys: z.array(z.string().trim().max(300)).min(1, 'Upload at least one verification document.').max(5),
});

const patchMineSchema = applySchema.partial().extend({
  resubmit: z.boolean().optional(),
});

router.get('/me/profile', requireAuth, asyncHandler(controller.getMine));
router.patch(
  '/me/profile',
  requireAuth,
  validate({ body: patchMineSchema }),
  asyncHandler(controller.patchMine)
);
router.post(
  '/apply',
  requireAuth,
  validate({ body: applySchema }),
  asyncHandler(controller.apply)
);

router.get('/', validate({ query: listQuerySchema }), asyncHandler(controller.listPublic));
router.get('/:id', validate({ params: idParamSchema }), asyncHandler(controller.getPublicOne));

export default router;
