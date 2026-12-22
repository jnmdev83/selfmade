import { prisma } from '../../config/db.js';

export function listEducatorApplications({ status }) {
  return prisma.educatorProfile.findMany({
    where: {
      deletedAt: null,
      ...(status ? { verificationStatus: status } : {}),
    },
    orderBy: [{ updatedAt: 'desc' }],
    include: {
      user: {
        select: {
          id: true,
          email: true,
          status: true,
          profile: {
            select: { fullName: true, city: true, state: true },
          },
        },
      },
      verifications: {
        orderBy: { reviewedAt: 'desc' },
        take: 3,
      },
    },
  });
}

export function findEducatorApplicationById(id) {
  return prisma.educatorProfile.findFirst({
    where: { id, deletedAt: null },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          status: true,
          dateOfBirth: true,
          profile: true,
        },
      },
      verifications: {
        orderBy: { reviewedAt: 'desc' },
        include: {
          reviewer: {
            select: { id: true, profile: { select: { fullName: true } } },
          },
        },
      },
    },
  });
}

export function applyEducatorDecision({
  educatorProfile,
  reviewerId,
  toStatus,
  notes,
  educatorRoleId,
}) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.educatorProfile.update({
      where: { id: educatorProfile.id },
      data: {
        verificationStatus: toStatus,
        verifiedAt: toStatus === 'VERIFIED' ? new Date() : educatorProfile.verifiedAt,
      },
    });

    await tx.educatorVerification.create({
      data: {
        educatorProfileId: educatorProfile.id,
        reviewerId,
        fromStatus: educatorProfile.verificationStatus,
        toStatus,
        notes: notes || null,
      },
    });

    if (toStatus === 'VERIFIED' && educatorRoleId) {
      await tx.userRole.upsert({
        where: {
          userId_roleId: {
            userId: educatorProfile.userId,
            roleId: educatorRoleId,
          },
        },
        update: {},
        create: {
          userId: educatorProfile.userId,
          roleId: educatorRoleId,
          assignedBy: reviewerId,
        },
      });
    }

    await tx.notification.create({
      data: {
        userId: educatorProfile.userId,
        type: 'EDUCATOR_VERIFICATION',
        title: `Educator application update: ${toStatus.replace('_', ' ').toLowerCase()}`,
        body: notes || `Your educator application status is now ${toStatus}.`,
        linkPath: '/become-educator',
      },
    });

    return updated;
  });
}

export function listCoursesForQuality({ status }) {
  return prisma.course.findMany({
    where: {
      deletedAt: null,
      ...(status ? { status } : { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'SUSPENDED'] } }),
    },
    orderBy: [{ updatedAt: 'desc' }],
    include: {
      category: { select: { name: true } },
      educator: {
        select: {
          id: true,
          email: true,
          profile: { select: { fullName: true } },
        },
      },
      modules: {
        where: { deletedAt: null },
        select: {
          id: true,
          _count: { select: { lessons: { where: { deletedAt: null } } } },
        },
      },
    },
  });
}

export function findCourseForQualityById(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    include: {
      category: true,
      educator: {
        select: {
          id: true,
          email: true,
          profile: { select: { fullName: true } },
        },
      },
      modules: {
        where: { deletedAt: null },
        orderBy: { sortOrder: 'asc' },
        include: {
          lessons: {
            where: { deletedAt: null },
            orderBy: { sortOrder: 'asc' },
            include: { video: true, resources: true },
          },
        },
      },
    },
  });
}

export function applyCourseDecision({ course, toStatus, notes }) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.course.update({
      where: { id: course.id },
      data: {
        status: toStatus,
        qualityNotes: notes || course.qualityNotes,
        publishedAt: toStatus === 'PUBLISHED' ? course.publishedAt || new Date() : course.publishedAt,
      },
    });

    await tx.notification.create({
      data: {
        userId: course.educatorId,
        type: 'COURSE_QUALITY_REVIEW',
        title: `Course review update: ${course.title}`,
        body: notes || `Your course is now ${toStatus.replace('_', ' ').toLowerCase()}.`,
        linkPath: `/courses/${course.id}`,
      },
    });

    return updated;
  });
}
