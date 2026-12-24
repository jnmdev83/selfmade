import { prisma } from '../../config/db.js';

export function findEducatorCoursesAnalytics(educatorId) {
  return prisma.course.findMany({
    where: { educatorId, deletedAt: null },
    orderBy: [{ updatedAt: 'desc' }],
    include: {
      modules: {
        where: { deletedAt: null },
        select: {
          id: true,
          lessons: { where: { deletedAt: null }, select: { id: true } },
        },
      },
      enrolments: {
        where: { status: 'ACTIVE' },
        select: {
          id: true,
          userId: true,
          batchId: true,
          completedAt: true,
          enrolledAt: true,
          lessonProgress: {
            where: { isCompleted: true },
            select: { lessonId: true, updatedAt: true },
          },
        },
      },
      batches: {
        orderBy: [{ startDate: 'desc' }],
        include: {
          liveSessions: {
            where: { deletedAt: null },
            select: { id: true, startsAt: true, status: true },
          },
        },
      },
      liveSessions: {
        where: { deletedAt: null },
        orderBy: [{ startsAt: 'asc' }],
        include: {
          batch: { select: { id: true, name: true, code: true } },
          _count: { select: { attendances: true } },
        },
      },
      assignments: {
        where: { deletedAt: null },
        select: {
          id: true,
          submissions: {
            where: { status: { in: ['SUBMITTED', 'RESUBMIT_REQUESTED'] } },
            select: { id: true },
          },
        },
      },
      _count: {
        select: { certificates: true },
      },
    },
  });
}

export async function getEducatorNetEarningsPaise(educatorId) {
  const agg = await prisma.educatorEarning.aggregate({
    where: { educatorId, status: { not: 'REVERSED' } },
    _sum: { amountPaise: true },
  });
  return agg._sum?.amountPaise || 0;
}

export async function getQualityPipelineStats() {
  const [appGroups, courseGroups, recentApps, recentCourses] = await Promise.all([
    prisma.educatorProfile.groupBy({
      by: ['verificationStatus'],
      _count: { _all: true },
    }),
    prisma.course.groupBy({
      by: ['status'],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
    prisma.educatorProfile.findMany({
      where: { verificationStatus: { in: ['PENDING', 'UNDER_REVIEW'] } },
      orderBy: [{ updatedAt: 'desc' }],
      take: 5,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
    }),
    prisma.course.findMany({
      where: { deletedAt: null, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
      orderBy: [{ updatedAt: 'desc' }],
      take: 5,
      include: {
        educator: {
          select: {
            email: true,
            profile: { select: { fullName: true } },
          },
        },
        category: { select: { name: true } },
      },
    }),
  ]);

  return { appGroups, courseGroups, recentApps, recentCourses };
}

export async function getAdminPlatformStats() {
  const now = new Date();
  // Batch in small chunks to stay comfortably under Supabase session pooler limits.
  const [totalUsers, suspendedUsers, roleCounts] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null, status: 'SUSPENDED' } }),
    prisma.userRole.findMany({
      where: { user: { deletedAt: null } },
      select: { role: { select: { code: true } } },
    }),
  ]);

  const [enrolmentStatusCounts, batchStatusCounts, commissionAgg, refundAgg] = await Promise.all([
    prisma.enrolment.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.courseBatch.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.commission.aggregate({
      _sum: { grossPaise: true, platformFeePaise: true, educatorNetPaise: true },
    }),
    prisma.refund.aggregate({
      where: { status: 'PROCESSED' },
      _sum: { amountPaise: true },
    }),
  ]);

  const [paidOrdersCount, upcomingLiveSessions, certificatesIssued, courses] = await Promise.all([
    prisma.order.count({ where: { status: 'PAID' } }),
    prisma.liveSession.count({
      where: { deletedAt: null, status: { not: 'CANCELLED' }, startsAt: { gte: now } },
    }),
    prisma.certificate.count(),
    prisma.course.findMany({
      where: { deletedAt: null },
      include: {
        educator: { select: { email: true, profile: { select: { fullName: true } } } },
        modules: {
          where: { deletedAt: null },
          select: { lessons: { where: { deletedAt: null }, select: { id: true } } },
        },
        enrolments: {
          where: { status: 'ACTIVE' },
          select: {
            id: true,
            completedAt: true,
            lessonProgress: { where: { isCompleted: true }, select: { lessonId: true } },
          },
        },
        _count: { select: { batches: true, certificates: true } },
      },
    }),
  ]);

  return {
    totalUsers,
    suspendedUsers,
    roleCounts,
    enrolmentStatusCounts,
    batchStatusCounts,
    commissionAgg,
    refundAgg,
    paidOrdersCount,
    upcomingLiveSessions,
    certificatesIssued,
    courses,
  };
}

export async function findStudioStudentEnrolments({
  educatorId = null,
  courseId = null,
  batchId = null,
  q = null,
}) {
  return prisma.enrolment.findMany({
    where: {
      status: 'ACTIVE',
      ...(courseId ? { courseId } : {}),
      ...(batchId ? { batchId } : {}),
      course: {
        deletedAt: null,
        ...(educatorId ? { educatorId } : {}),
      },
      ...(q
        ? {
            user: {
              OR: [
                { email: { contains: q, mode: 'insensitive' } },
                { profile: { fullName: { contains: q, mode: 'insensitive' } } },
              ],
            },
          }
        : {}),
    },
    orderBy: [{ enrolledAt: 'desc' }],
    include: {
      user: {
        select: {
          id: true,
          email: true,
          profile: { select: { fullName: true, city: true, state: true } },
          submissions: {
            select: {
              id: true,
              status: true,
              assignment: { select: { courseId: true, maxMarks: true } },
              evaluations: {
                orderBy: { createdAt: 'desc' },
                take: 1,
                select: { totalMarks: true, isPublished: true },
              },
            },
          },
          certificates: {
            select: { courseId: true, certificateCode: true, issuedAt: true },
          },
        },
      },
      course: {
        select: {
          id: true,
          title: true,
          slug: true,
          modules: {
            where: { deletedAt: null },
            select: { lessons: { where: { deletedAt: null }, select: { id: true } } },
          },
        },
      },
      batch: {
        select: { id: true, name: true, code: true, status: true },
      },
      lessonProgress: {
        select: { lessonId: true, isCompleted: true, updatedAt: true },
      },
    },
  });
}

export function findAuthorCourseAndBatchOptions(educatorId = null) {
  return Promise.all([
    prisma.course.findMany({
      where: { deletedAt: null, ...(educatorId ? { educatorId } : {}) },
      orderBy: [{ title: 'asc' }],
      select: { id: true, title: true, slug: true, status: true },
    }),
    prisma.courseBatch.findMany({
      where: { course: { deletedAt: null, ...(educatorId ? { educatorId } : {}) } },
      orderBy: [{ startDate: 'desc' }],
      select: { id: true, courseId: true, name: true, code: true, status: true },
    }),
  ]);
}
