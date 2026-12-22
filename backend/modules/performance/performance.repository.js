import { prisma } from '../../config/db.js';

export async function getStudentPerformanceSnapshot(userId) {
  const [enrolments, attendances, quizAttempts, submissions, practiceAttempts, journalEntries] =
    await Promise.all([
      prisma.enrolment.findMany({
        where: { userId, status: 'ACTIVE', course: { deletedAt: null } },
        include: {
          course: {
            select: {
              id: true,
              title: true,
              modules: {
                where: { deletedAt: null },
                select: { lessons: { where: { deletedAt: null }, select: { id: true } } },
              },
            },
          },
          lessonProgress: { where: { isCompleted: true }, select: { lessonId: true } },
        },
      }),
      prisma.sessionAttendance.findMany({
        where: { userId },
        select: { status: true },
      }),
      prisma.quizAttempt.findMany({
        where: { userId, status: { in: ['SUBMITTED', 'GRADED'] } },
        select: { scoreMarks: true, maxMarks: true, passed: true },
      }),
      prisma.submission.findMany({
        where: { userId, status: 'GRADED' },
        include: {
          assignment: { select: { title: true, maxMarks: true } },
          evaluations: {
            where: { isPublished: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { rubricScores: true },
          },
        },
      }),
      prisma.practiceAttempt.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }],
        include: {
          exercise: { select: { id: true, title: true, slug: true, type: true, symbol: true } },
        },
      }),
      prisma.journalEntry.findMany({
        where: { userId, deletedAt: null },
        select: {
          id: true,
          plannedRiskReward: true,
          exitPrice: true,
          lessonsLearned: true,
          mistakes: true,
          tradeDate: true,
        },
      }),
    ]);

  return {
    enrolments,
    attendances,
    quizAttempts,
    submissions,
    practiceAttempts,
    journalEntries,
  };
}
