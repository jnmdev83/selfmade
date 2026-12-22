import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './users.controller.js';

const router = Router();

const patchProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    displayName: z.string().trim().min(2).max(60).nullable().optional(),
    phone: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s]{8,20}$/, 'Enter a valid phone number.')
      .nullable()
      .optional(),
    city: z.string().trim().max(80).nullable().optional(),
    state: z.string().trim().max(80).nullable().optional(),
    bio: z.string().trim().max(600).nullable().optional(),
    preferredLanguage: z.string().trim().min(2).max(40).optional(),
    avatarS3Key: z.string().trim().max(300).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one profile field to update.',
  });

router.use(requireAuth);

router.get('/me', asyncHandler(controller.getMe));
router.patch('/me', validate({ body: patchProfileSchema }), asyncHandler(controller.patchMe));
router.get('/me/export', asyncHandler(controller.exportMe));
router.delete('/me', asyncHandler(controller.deleteMe));

export default router;
