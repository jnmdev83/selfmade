import express, { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, AppError } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { env } from '../../config/env.js';
import { prisma } from '../../config/db.js';
import {
  createPresignedUpload,
  saveLocalSignedUpload,
  createPresignedDownload,
  verifyLocalSignedDownload,
} from '../../services/storage.service.js';

const router = Router();

const presignUploadSchema = z.object({
  folder: z.enum([
    'avatars',
    'educator-docs',
    'submissions',
    'lesson-resources',
    'journal',
    'discussions',
  ]),
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().min(3).max(100),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
});

const presignDownloadQuerySchema = z.object({
  key: z.string().trim().min(3).max(400),
});

/**
 * Verifies the caller owns the object key or is a Quality Manager / Admin.
 * Public avatar/photo keys are allowed for authenticated users when prefixed with avatars/.
 */
async function canAccessKey(user, key) {
  if (user.roles.includes('ADMIN') || user.roles.includes('QUALITY_MANAGER')) {
    return true;
  }
  const parts = key.split('/');
  if (parts.length >= 2 && parts[1] === user.id) {
    return true;
  }
  if (parts[0] === 'lesson-resources') {
    const resource = await prisma.lessonResource.findFirst({
      where: { s3Key: key },
      select: {
        lesson: {
          select: {
            isFreePreview: true,
            module: {
              select: {
                course: {
                  select: {
                    id: true,
                    priceInr: true,
                    educatorId: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    const course = resource?.lesson?.module?.course;
    if (!course) return false;
    if (course.educatorId === user.id) return true;
    const enrolment = await prisma.enrolment.findFirst({
      where: {
        userId: user.id,
        courseId: course.id,
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    return Boolean(enrolment);
  }
  if (parts[0] === 'submissions') {
    const att = await prisma.submissionAttachment.findFirst({
      where: { s3Key: key },
      select: {
        submission: {
          select: {
            assignment: { select: { course: { select: { educatorId: true } } } },
          },
        },
      },
    });
    return att?.submission?.assignment?.course?.educatorId === user.id;
  }
  if (parts[0] === 'journal') {
    const att = await prisma.journalAttachment.findFirst({
      where: { s3Key: key },
      select: {
        entry: {
          select: {
            userId: true,
            tradeDate: true,
            isSharedWithEducator: true,
          },
        },
      },
    });
    if (!att?.entry) return false;
    if (att.entry.userId === user.id) return true;
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    if (!att.entry.isSharedWithEducator || new Date(att.entry.tradeDate) > cutoff) {
      return false;
    }
    const isEducatorOfStudent = await prisma.enrolment.findFirst({
      where: {
        userId: att.entry.userId,
        status: 'ACTIVE',
        course: { educatorId: user.id },
      },
      select: { id: true },
    });
    return Boolean(isEducatorOfStudent);
  }
  if (parts[0] === 'discussions') {
    const att = await prisma.discussionAttachment.findFirst({
      where: { s3Key: key },
      select: {
        discussion: {
          select: {
            courseId: true,
            course: { select: { educatorId: true } },
          },
        },
      },
    });
    const course = att?.discussion?.course;
    if (!course) return false;
    if (course.educatorId === user.id) return true;
    const enr = await prisma.enrolment.findFirst({
      where: { userId: user.id, courseId: att.discussion.courseId, status: 'ACTIVE' },
      select: { id: true },
    });
    return Boolean(enr);
  }
  return false;
}

function getEffectiveApiBaseUrl(req) {
  if (env.apiPublicUrl && !(env.isProduction && env.apiPublicUrl.includes('localhost'))) {
    return env.apiPublicUrl;
  }
  return `${req.protocol}://${req.get('host')}`;
}

router.post(
  '/presign-upload',
  requireAuth,
  validate({ body: presignUploadSchema }),
  asyncHandler(async (req, res) => {
    const result = await createPresignedUpload({
      userId: req.user.id,
      apiBaseUrl: getEffectiveApiBaseUrl(req),
      ...req.body,
    });
    res.status(200).json(result);
  })
);

router.put(
  '/local-upload',
  express.raw({ type: '*/*', limit: '6mb' }),
  asyncHandler(async (req, res) => {
    const { key, mime, exp, sig } = req.query;
    const saved = await saveLocalSignedUpload({
      s3Key: String(key || ''),
      mimeType: String(mime || ''),
      exp: Number(exp || 0),
      sig: String(sig || ''),
      buffer: Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || ''),
    });
    res.status(200).json(saved);
  })
);

router.get(
  '/presign-download',
  requireAuth,
  validate({ query: presignDownloadQuerySchema }),
  asyncHandler(async (req, res) => {
    const { key } = req.query;
    const allowed = await canAccessKey(req.user, key);
    if (!allowed) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this file.');
    }
    const result = await createPresignedDownload(key, getEffectiveApiBaseUrl(req));
    res.status(200).json(result);
  })
);

router.get(
  '/local-download',
  asyncHandler(async (req, res) => {
    const { key, exp, sig } = req.query;
    const filePath = await verifyLocalSignedDownload({
      s3Key: String(key || ''),
      exp: Number(exp || 0),
      sig: String(sig || ''),
    });
    res.sendFile(filePath);
  })
);

export default router;
