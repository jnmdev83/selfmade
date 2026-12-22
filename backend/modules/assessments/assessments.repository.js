import { prisma } from '../../config/db.js';
import { DEFAULT_GRADING_RUBRIC } from '../../config/constants.js';

export function findCourseForAssessment(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    select: {
      id: true,
      slug: true,
      title: true,
      educatorId: true,
      rubricCriteriaJson: true,
    },
  });
}

export function findActiveEnrolment(userId, courseId) {
  return prisma.enrolment.findFirst({
    where: {
      userId,
      courseId,
      status: 'ACTIVE',
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: { id: true },
  });
}

export async function getOrCreateDefaultRubric() {
  const existing = await prisma.rubric.findFirst({
    where: { title: 'Default 5x20 Trading Rubric' },
  });
  if (existing) return existing;
  return prisma.rubric.create({
    data: {
      title: 'Default 5x20 Trading Rubric',
      criteria: DEFAULT_GRADING_RUBRIC,
      totalMarks: 100,
    },
  });
}

export function listAssignmentsForCourse(courseId, studentUserId = null) {
  return prisma.assignment.findMany({
    where: { courseId, deletedAt: null },
    orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
    include: {
      rubric: true,
      ...(studentUserId
        ? {
            submissions: {
              where: { userId: studentUserId },
              orderBy: { attemptNo: 'desc' },
              include: {
                attachments: true,
                evaluations: {
                  where: { isPublished: true },
                  orderBy: { publishedAt: 'desc' },
                  include: {
                    grader: { select: { profile: { select: { fullName: true } } } },
                    rubricScores: true,
                  },
                },
              },
            },
          }
        : {
            _count: { select: { submissions: true } },
          }),
    },
  });
}

export function findAssignmentWithCourse(id) {
  return prisma.assignment.findFirst({
    where: { id, deletedAt: null },
    include: {
      rubric: true,
      course: { select: { id: true, slug: true, title: true, educatorId: true } },
    },
  });
}

export function listStudentSubmissionsForAssignment(assignmentId, userId) {
  return prisma.submission.findMany({
    where: { assignmentId, userId },
    orderBy: { attemptNo: 'desc' },
    include: { attachments: true, evaluations: { include: { rubricScores: true } } },
  });
}

export function listSubmissionsForGrading({ educatorId, status, courseId, isAdminOrQm }) {
  return prisma.submission.findMany({
    where: {
      status: status || { in: ['SUBMITTED', 'RESUBMIT_REQUESTED', 'GRADED'] },
      assignment: {
        deletedAt: null,
        ...(courseId ? { courseId } : {}),
        ...(isAdminOrQm ? {} : { course: { educatorId } }),
      },
    },
    orderBy: [{ submittedAt: 'desc' }, { updatedAt: 'desc' }],
    include: {
      user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
      attachments: true,
      assignment: {
        include: {
          rubric: true,
          course: { select: { id: true, slug: true, title: true, educatorId: true } },
        },
      },
      evaluations: {
        orderBy: { createdAt: 'desc' },
        include: { rubricScores: true },
      },
    },
  });
}

export function findSubmissionDetail(submissionId) {
  return prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
      attachments: true,
      assignment: {
        include: {
          rubric: true,
          course: { select: { id: true, slug: true, title: true, educatorId: true } },
        },
      },
      evaluations: { include: { rubricScores: true } },
    },
  });
}

export function listQuizzesForCourse(courseId, studentUserId = null) {
  return prisma.quiz.findMany({
    where: { courseId, deletedAt: null },
    orderBy: [{ createdAt: 'asc' }],
    include: {
      questions: {
        orderBy: { sortOrder: 'asc' },
        include: { options: { orderBy: { sortOrder: 'asc' } } },
      },
      ...(studentUserId
        ? {
            attempts: {
              where: { userId: studentUserId },
              orderBy: { startedAt: 'desc' },
              include: { answers: true },
            },
          }
        : {}),
    },
  });
}

export function findQuizWithQuestions(quizId) {
  return prisma.quiz.findFirst({
    where: { id: quizId, deletedAt: null },
    include: {
      course: { select: { id: true, slug: true, title: true, educatorId: true } },
      questions: {
        orderBy: { sortOrder: 'asc' },
        include: { options: { orderBy: { sortOrder: 'asc' } } },
      },
    },
  });
}

export function findQuizAttemptDetail(attemptId) {
  return prisma.quizAttempt.findUnique({
    where: { id: attemptId },
    include: {
      quiz: {
        include: {
          course: { select: { id: true, slug: true, title: true, educatorId: true } },
          questions: {
            orderBy: { sortOrder: 'asc' },
            include: { options: { orderBy: { sortOrder: 'asc' } } },
          },
        },
      },
      answers: true,
      user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
    },
  });
}

export function listSubmittedQuizAttemptsForGrading({ educatorId, isAdmin }) {
  return prisma.quizAttempt.findMany({
    where: {
      status: 'SUBMITTED',
      quiz: {
        deletedAt: null,
        ...(isAdmin ? {} : { course: { educatorId } }),
      },
    },
    orderBy: { submittedAt: 'desc' },
    include: {
      user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
      quiz: {
        include: {
          course: { select: { id: true, title: true } },
          questions: { orderBy: { sortOrder: 'asc' } },
        },
      },
      answers: true,
    },
  });
}
