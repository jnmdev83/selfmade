import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './assessments.controller.js';

const router = Router();

const uuidParam = (key = 'id') => z.object({ [key]: z.string().uuid('Invalid UUID.') });

const createAssignmentSchema = z.object({
  title: z.string().trim().min(4).max(160),
  instructions: z.string().trim().min(15).max(4000),
  format: z.enum([
    'MULTIPLE_CHOICE',
    'WRITTEN',
    'CHART_ANALYSIS',
    'STOCK_ANALYSIS',
    'STRATEGY_EXPLANATION',
    'SCREENSHOT',
    'SIMULATED_TRADE',
    'JOURNAL',
  ]),
  maxMarks: z.number().int().min(10).max(200).optional(),
  referenceText: z.string().trim().max(2000).nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  allowResubmit: z.boolean().optional(),
  rubricTitle: z.string().trim().min(3).max(120).optional(),
  rubricCriteria: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(40),
        label: z.string().trim().min(2).max(100),
        maxMarks: z.number().int().min(1).max(100),
      })
    )
    .min(2)
    .max(10)
    .optional(),
});

const submissionBodySchema = z.object({
  contentText: z.string().trim().max(15000).nullable().optional(),
  payloadJson: z.record(z.any()).nullable().optional(),
  status: z.enum(['DRAFT', 'SUBMITTED']).optional(),
  attachments: z
    .array(
      z.object({
        fileName: z.string().trim().min(1).max(160),
        s3Key: z.string().trim().min(5).max(300),
        mimeType: z.string().trim().min(3).max(100),
        sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
      })
    )
    .max(5)
    .optional(),
});

const evaluationBodySchema = z.object({
  rubricScores: z
    .array(
      z.object({
        criterionKey: z.string().trim().min(1).max(60),
        label: z.string().trim().max(100).optional(),
        marksAwarded: z.number().int().min(0).max(100),
        maxMarks: z.number().int().min(1).max(100).optional(),
        comment: z.string().trim().max(500).nullable().optional(),
      })
    )
    .min(1),
  marginFeedback: z.string().trim().min(10, 'Provide clear educator margin feedback.').max(3000),
  resubmitRequested: z.boolean().optional(),
  isPublished: z.boolean().optional(),
});

const createQuizSchema = z.object({
  title: z.string().trim().min(4).max(160),
  description: z.string().trim().max(1500).nullable().optional(),
  moduleId: z.string().uuid().nullable().optional(),
  timeLimitSec: z.number().int().min(60).max(10800),
  passMarkPct: z.number().int().min(10).max(100).optional(),
  maxAttempts: z.number().int().min(1).max(20).optional(),
  isFinalExam: z.boolean().optional(),
  questions: z
    .array(
      z.object({
        type: z.enum(['MULTIPLE_CHOICE', 'TRUE_FALSE', 'DESCRIPTIVE']),
        prompt: z.string().trim().min(5).max(2000),
        marks: z.number().int().min(1).max(50).optional(),
        explanation: z.string().trim().max(1000).nullable().optional(),
        options: z
          .array(
            z.object({
              label: z.string().trim().min(1).max(400),
              isCorrect: z.boolean(),
            })
          )
          .max(6)
          .optional(),
      })
    )
    .min(1)
    .max(50),
});

const submitQuizSchema = z.object({
  answers: z.array(
    z.object({
      questionId: z.string().uuid(),
      selectedOptionId: z.string().uuid().nullable().optional(),
      descriptiveText: z.string().trim().max(5000).nullable().optional(),
    })
  ),
});

const gradeQuizSchema = z.object({
  grades: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        marksAwarded: z.number().int().min(0).max(50),
        graderComment: z.string().trim().max(500).nullable().optional(),
      })
    )
    .min(1),
});

router.get(
  '/courses/:courseId/assignments',
  requireAuth,
  validate({ params: uuidParam('courseId') }),
  asyncHandler(controller.listAssignments)
);
router.post(
  '/courses/:courseId/assignments',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('courseId'), body: createAssignmentSchema }),
  asyncHandler(controller.postAssignment)
);
router.post(
  '/assignments/:id/submissions',
  requireAuth,
  validate({ params: uuidParam('id'), body: submissionBodySchema }),
  asyncHandler(controller.postSubmission)
);

router.get(
  '/grading-queue',
  requireAuth,
  requireRole('EDUCATOR', 'QUALITY_MANAGER', 'ADMIN'),
  asyncHandler(controller.getGradingQueue)
);
router.post(
  '/submissions/:id/evaluate',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('id'), body: evaluationBodySchema }),
  asyncHandler(controller.postEvaluation)
);

router.get(
  '/courses/:courseId/quizzes',
  requireAuth,
  validate({ params: uuidParam('courseId') }),
  asyncHandler(controller.listQuizzes)
);
router.post(
  '/courses/:courseId/quizzes',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('courseId'), body: createQuizSchema }),
  asyncHandler(controller.postQuiz)
);
router.post(
  '/quizzes/:id/attempts',
  requireAuth,
  validate({ params: uuidParam('id') }),
  asyncHandler(controller.postQuizAttemptStart)
);
router.post(
  '/quiz-attempts/:id/submit',
  requireAuth,
  validate({ params: uuidParam('id'), body: submitQuizSchema }),
  asyncHandler(controller.postQuizAttemptSubmit)
);
router.get(
  '/quiz-attempts/queue',
  requireAuth,
  requireRole('EDUCATOR', 'QUALITY_MANAGER', 'ADMIN'),
  asyncHandler(controller.getQuizGradingQueue)
);
router.post(
  '/quiz-attempts/:id/grade',
  requireAuth,
  requireRole('EDUCATOR', 'ADMIN'),
  validate({ params: uuidParam('id'), body: gradeQuizSchema }),
  asyncHandler(controller.postQuizAttemptGrade)
);

export default router;
