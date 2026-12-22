import { prisma } from '../../config/db.js';

export function listStudentCertificates(userId) {
  return prisma.certificate.findMany({
    where: { userId, revokedAt: null },
    orderBy: [{ issuedAt: 'desc' }],
    include: {
      course: { select: { slug: true, level: true, style: true } },
    },
  });
}

export function findCertificateByCode(code) {
  return prisma.certificate.findUnique({
    where: { certificateCode: code },
    include: {
      course: { select: { slug: true, title: true, level: true, style: true } },
    },
  });
}

export function findExistingCertificate(userId, courseId, type = 'BASIC') {
  return prisma.certificate.findUnique({
    where: { userId_courseId_type: { userId, courseId, type } },
  });
}

export async function getEligibilitySnapshot(userId, courseId) {
  const [user, course, enrolment] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, profile: { select: { fullName: true } } },
    }),
    prisma.course.findFirst({
      where: { id: courseId, deletedAt: null },
      include: {
        educator: { select: { profile: { select: { fullName: true, displayName: true } } } },
        modules: {
          where: { deletedAt: null },
          include: { lessons: { where: { deletedAt: null }, select: { id: true } } },
        },
        quizzes: { where: { deletedAt: null }, select: { id: true, title: true, passMarkPct: true } },
        assignments: { where: { deletedAt: null }, select: { id: true, title: true } },
      },
    }),
    prisma.enrolment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      include: { lessonProgress: { where: { isCompleted: true }, select: { lessonId: true } } },
    }),
  ]);

  if (!course || !user) return null;

  const lessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const completedSet = new Set((enrolment?.lessonProgress || []).map((p) => p.lessonId));
  const completedLessons = lessonIds.filter((id) => completedSet.has(id)).length;

  const quizIds = course.quizzes.map((q) => q.id);
  const passedAttempts = quizIds.length
    ? await prisma.quizAttempt.findMany({
        where: { userId, quizId: { in: quizIds }, passed: true },
        select: { quizId: true },
      })
    : [];
  const passedQuizSet = new Set(passedAttempts.map((a) => a.quizId));

  const assignmentIds = course.assignments.map((a) => a.id);
  const gradedSubmissions = assignmentIds.length
    ? await prisma.submission.findMany({
        where: { userId, assignmentId: { in: assignmentIds }, status: 'GRADED' },
        select: { assignmentId: true },
      })
    : [];
  const gradedAssignmentSet = new Set(gradedSubmissions.map((s) => s.assignmentId));

  const [practiceAttempts, journalCompletedCount] = await Promise.all([
    prisma.practiceAttempt.findMany({
      where: {
        userId,
        scorePct: { gte: 60 },
        exercise: {
          deletedAt: null,
        },
      },
      select: { exerciseId: true },
    }),
    prisma.journalEntry.count({
      where: {
        userId,
        deletedAt: null,
        exitPrice: { not: null },
        lessonsLearned: { not: null },
      },
    }),
  ]);
  const passedExerciseSet = new Set(practiceAttempts.map((a) => a.exerciseId));

  return {
    user,
    course,
    enrolment,
    totalLessons: lessonIds.length,
    completedLessons,
    totalQuizzes: quizIds.length,
    passedQuizzes: quizIds.filter((id) => passedQuizSet.has(id)).length,
    totalAssignments: assignmentIds.length,
    gradedAssignments: assignmentIds.filter((id) => gradedAssignmentSet.has(id)).length,
    practicePassedCount: passedExerciseSet.size,
    journalCompletedCount,
  };
}
