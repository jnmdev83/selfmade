import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './community.controller.js';

const router = Router();

const courseParam = z.object({ courseId: z.string().uuid('Invalid course ID.') });
const idParam = z.object({ id: z.string().uuid('Invalid ID.') });

const attachmentSchema = z.object({
  s3Key: z.string().trim().min(3).max(400),
  mimeType: z.string().trim().min(3).max(100),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
});

const createDiscussionSchema = z.object({
  title: z.string().trim().min(4).max(180),
  body: z.string().trim().min(10).max(4000),
  attachments: z.array(attachmentSchema).max(3).optional(),
});

const replySchema = z.object({
  body: z.string().trim().min(3).max(3000),
});

const moderateSchema = z.object({
  isResolved: z.boolean().optional(),
  isHidden: z.boolean().optional(),
  acceptedReplyId: z.string().uuid().optional(),
});

const reportSchema = z.object({
  targetType: z.enum(['DISCUSSION', 'REPLY', 'COURSE', 'EDUCATOR', 'USER']),
  targetId: z.string().uuid('Invalid target ID.'),
  reason: z.string().trim().min(5).max(1000),
});

const reportsQuery = z.object({
  status: z.enum(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED']).optional(),
});

const resolveReportSchema = z.object({
  status: z.enum(['RESOLVED', 'DISMISSED']),
  resolution: z.string().trim().max(1000).optional(),
  hideTarget: z.boolean().optional(),
});

router.use(requireAuth);

router.get(
  '/courses/:courseId/discussions',
  validate({ params: courseParam }),
  asyncHandler(controller.listDiscussions)
);
router.post(
  '/courses/:courseId/discussions',
  validate({ params: courseParam, body: createDiscussionSchema }),
  asyncHandler(controller.postDiscussion)
);
router.post(
  '/discussions/:id/replies',
  validate({ params: idParam, body: replySchema }),
  asyncHandler(controller.postReply)
);
router.post(
  '/discussions/:id/like',
  validate({ params: idParam }),
  asyncHandler(controller.postLike)
);
router.patch(
  '/discussions/:id/moderate',
  validate({ params: idParam, body: moderateSchema }),
  asyncHandler(controller.patchModerate)
);

router.post('/reports', validate({ body: reportSchema }), asyncHandler(controller.postReport));
router.get(
  '/reports',
  requireRole('ADMIN', 'QUALITY_MANAGER'),
  validate({ query: reportsQuery }),
  asyncHandler(controller.getReports)
);
router.patch(
  '/reports/:id',
  requireRole('ADMIN', 'QUALITY_MANAGER'),
  validate({ params: idParam, body: resolveReportSchema }),
  asyncHandler(controller.patchReport)
);

export default router;
