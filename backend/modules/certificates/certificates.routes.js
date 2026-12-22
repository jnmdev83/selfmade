import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './certificates.controller.js';

const router = Router();

const claimBody = z.object({
  courseId: z.string().uuid('Invalid course ID.'),
  type: z.enum(['BASIC', 'PRACTICAL']).default('BASIC'),
});
const courseParam = z.object({ courseId: z.string().uuid('Invalid course ID.') });
const codeParam = z.object({ code: z.string().trim().min(6).max(60) });

router.get('/verify/:code', validate({ params: codeParam }), asyncHandler(controller.getPublicVerify));
router.get('/me', requireAuth, asyncHandler(controller.listMine));
router.get(
  '/eligibility/:courseId',
  requireAuth,
  validate({ params: courseParam }),
  asyncHandler(controller.getEligibility)
);
router.post('/claim', requireAuth, validate({ body: claimBody }), asyncHandler(controller.postClaim));

export default router;
