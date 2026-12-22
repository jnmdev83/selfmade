import { prisma } from '../../config/db.js';

export function findCourseForCommunity(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    select: { id: true, title: true, slug: true, educatorId: true },
  });
}

export function findActiveEnrolment(userId, courseId) {
  return prisma.enrolment.findFirst({
    where: { userId, courseId, status: 'ACTIVE' },
    select: { id: true },
  });
}

export function listDiscussionsForCourse(courseId, includeHidden = false) {
  return prisma.discussion.findMany({
    where: {
      courseId,
      deletedAt: null,
      ...(includeHidden ? {} : { isHidden: false }),
    },
    orderBy: [{ isResolved: 'asc' }, { createdAt: 'desc' }],
    include: {
      author: {
        select: {
          id: true,
          profile: { select: { fullName: true, displayName: true } },
        },
      },
      attachments: true,
      likes: { select: { userId: true } },
      replies: {
        where: { deletedAt: null, ...(includeHidden ? {} : { isHidden: false }) },
        orderBy: [{ isAcceptedAnswer: 'desc' }, { createdAt: 'asc' }],
        include: {
          author: {
            select: {
              id: true,
              profile: { select: { fullName: true, displayName: true } },
            },
          },
        },
      },
    },
  });
}

export function findDiscussionWithCourse(discussionId) {
  return prisma.discussion.findFirst({
    where: { id: discussionId, deletedAt: null },
    include: {
      course: { select: { id: true, slug: true, title: true, educatorId: true } },
    },
  });
}

export function listModerationReports(status = null) {
  return prisma.report.findMany({
    where: status ? { status } : {},
    orderBy: [{ createdAt: 'desc' }],
    take: 50,
    include: {
      reporter: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
      resolvedBy: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
    },
  });
}
