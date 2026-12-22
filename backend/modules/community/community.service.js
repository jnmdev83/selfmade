import { prisma } from '../../config/db.js';
import { containsBlockedStockTip } from '../../config/constants.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { createPresignedDownload } from '../../services/storage.service.js';
import { dispatchNotification } from '../notifications/notifications.repository.js';
import * as commRepo from './community.repository.js';

function isCourseStaff(course, user) {
  return (
    course.educatorId === user.id ||
    user.roles.includes('ADMIN') ||
    user.roles.includes('QUALITY_MANAGER')
  );
}

async function assertCourseParticipant(courseId, user) {
  const course = await commRepo.findCourseForCommunity(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  const staff = isCourseStaff(course, user);
  if (staff) return { course, staff: true };

  const enr = await commRepo.findActiveEnrolment(user.id, courseId);
  if (!enr) {
    throw new AppError(403, 'ENROLMENT_REQUIRED', 'Enrol in this course to join community Q&A.');
  }
  return { course, staff: false };
}

function assertEducationalContent(text) {
  if (containsBlockedStockTip(text)) {
    throw new AppError(
      400,
      'STOCK_TIPS_PROHIBITED',
      'Live buy/sell stock tips and guaranteed profit claims are strictly prohibited on Practice Desk.'
    );
  }
}

/**
 * Lists course discussions, replies, image attachments, and like status.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 */
export async function getCourseDiscussions(courseId, user) {
  const { staff } = await assertCourseParticipant(courseId, user);
  const rows = await commRepo.listDiscussionsForCourse(courseId, staff);

  return Promise.all(
    rows.map(async (d) => ({
      id: d.id,
      courseId: d.courseId,
      title: d.title,
      body: d.body,
      isResolved: d.isResolved,
      isHidden: d.isHidden,
      authorId: d.authorId,
      authorName: d.author?.profile?.displayName || d.author?.profile?.fullName || 'Learner',
      likesCount: d.likes.length,
      likedByMe: d.likes.some((l) => l.userId === user.id),
      createdAt: d.createdAt,
      attachments: await Promise.all(
        (d.attachments || []).map(async (att) => {
          let downloadUrl = null;
          try {
            downloadUrl = (await createPresignedDownload(att.s3Key)).downloadUrl;
          } catch {
            downloadUrl = null;
          }
          return { ...att, downloadUrl };
        })
      ),
      replies: (d.replies || []).map((r) => ({
        id: r.id,
        authorId: r.authorId,
        authorName: r.author?.profile?.displayName || r.author?.profile?.fullName || 'Learner',
        body: r.body,
        isAcceptedAnswer: r.isAcceptedAnswer,
        isHidden: r.isHidden,
        createdAt: r.createdAt,
      })),
    }))
  );
}

/**
 * Creates a discussion thread in a course, blocking stock tips or profit promises.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function createDiscussionThread(courseId, user, input) {
  await assertCourseParticipant(courseId, user);
  assertEducationalContent(`${input.title} ${input.body}`);

  return prisma.discussion.create({
    data: {
      courseId,
      authorId: user.id,
      title: input.title,
      body: input.body,
      ...(input.attachments?.length
        ? {
            attachments: {
              create: input.attachments.map((a) => ({
                s3Key: a.s3Key,
                mimeType: a.mimeType,
                sizeBytes: a.sizeBytes,
              })),
            },
          }
        : {}),
    },
    include: { attachments: true },
  });
}

/**
 * Posts a reply to a course discussion thread, blocking stock tips and notifying thread author.
 * @param {string} discussionId
 * @param {{ id: string, roles: string[] }} user
 * @param {{ body: string }} input
 */
export async function createDiscussionReply(discussionId, user, input) {
  const disc = await commRepo.findDiscussionWithCourse(discussionId);
  if (!disc) {
    throw new AppError(404, 'DISCUSSION_NOT_FOUND', 'Discussion thread not found.');
  }
  await assertCourseParticipant(disc.courseId, user);
  assertEducationalContent(input.body);

  const reply = await prisma.discussionReply.create({
    data: {
      discussionId,
      authorId: user.id,
      body: input.body,
    },
  });

  if (disc.authorId !== user.id) {
    await dispatchNotification({
      userId: disc.authorId,
      type: 'COMMUNITY_REPLY',
      title: `New reply in "${disc.title}"`,
      body: input.body.slice(0, 140),
      linkPath: `/learn/${disc.course.slug}?tab=community`,
    });
  }

  return reply;
}

/**
 * Toggles a student/educator like on a discussion thread.
 * @param {string} discussionId
 * @param {{ id: string, roles: string[] }} user
 */
export async function toggleDiscussionLike(discussionId, user) {
  const disc = await commRepo.findDiscussionWithCourse(discussionId);
  if (!disc) {
    throw new AppError(404, 'DISCUSSION_NOT_FOUND', 'Discussion thread not found.');
  }
  await assertCourseParticipant(disc.courseId, user);

  const existing = await prisma.discussionLike.findUnique({
    where: { discussionId_userId: { discussionId, userId: user.id } },
  });

  if (existing) {
    await prisma.discussionLike.delete({ where: { id: existing.id } });
    return { liked: false };
  }
  await prisma.discussionLike.create({ data: { discussionId, userId: user.id } });
  return { liked: true };
}

/**
 * Moderates a discussion thread (resolve, hide, or mark accepted answer reply).
 * @param {string} discussionId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function moderateDiscussion(discussionId, user, input) {
  const disc = await commRepo.findDiscussionWithCourse(discussionId);
  if (!disc) {
    throw new AppError(404, 'DISCUSSION_NOT_FOUND', 'Discussion thread not found.');
  }
  const staff = isCourseStaff(disc.course, user);
  const isAuthorOnly = disc.authorId === user.id;

  if (!staff && !(isAuthorOnly && input.isHidden === undefined)) {
    throw new AppError(403, 'FORBIDDEN', 'Only the course educator, Quality Manager, or Admin can moderate.');
  }

  if (input.acceptedReplyId) {
    await prisma.discussionReply.updateMany({
      where: { discussionId },
      data: { isAcceptedAnswer: false },
    });
    await prisma.discussionReply.update({
      where: { id: input.acceptedReplyId },
      data: { isAcceptedAnswer: true },
    });
  }

  return prisma.discussion.update({
    where: { id: discussionId },
    data: {
      ...(input.isResolved !== undefined ? { isResolved: input.isResolved } : {}),
      ...(input.isHidden !== undefined && staff ? { isHidden: input.isHidden } : {}),
    },
  });
}

/**
 * Files a moderation report against a discussion, reply, course, educator, or user.
 * @param {string} reporterId
 * @param {{ targetType: string, targetId: string, reason: string }} input
 */
export async function submitReport(reporterId, input) {
  return prisma.report.create({
    data: {
      reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      status: 'OPEN',
    },
  });
}

/**
 * Lists moderation reports for Admin / Quality Manager triage.
 * @param {string} [status]
 */
export async function listReports(status) {
  const rows = await commRepo.listModerationReports(status || null);
  return rows.map((r) => ({
    id: r.id,
    targetType: r.targetType,
    targetId: r.targetId,
    reason: r.reason,
    status: r.status,
    resolution: r.resolution,
    reporterName: r.reporter?.profile?.fullName || r.reporter?.email || '',
    resolvedByName: r.resolvedBy?.profile?.fullName || r.resolvedBy?.email || null,
    createdAt: r.createdAt,
    resolvedAt: r.resolvedAt,
  }));
}

/**
 * Resolves or dismisses a moderation report and optionally hides reported discussion/reply content.
 * @param {string} reportId
 * @param {string} actorId
 * @param {{ status: 'RESOLVED'|'DISMISSED', resolution?: string, hideTarget?: boolean }} input
 */
export async function resolveModerationReport(reportId, actorId, input) {
  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) {
    throw new AppError(404, 'REPORT_NOT_FOUND', 'Report not found.');
  }

  if (input.hideTarget) {
    if (report.targetType === 'DISCUSSION') {
      await prisma.discussion.updateMany({
        where: { id: report.targetId },
        data: { isHidden: true },
      });
    } else if (report.targetType === 'REPLY') {
      await prisma.discussionReply.updateMany({
        where: { id: report.targetId },
        data: { isHidden: true },
      });
    }
  }

  const updated = await prisma.report.update({
    where: { id: reportId },
    data: {
      status: input.status,
      resolution: input.resolution || null,
      resolvedById: actorId,
      resolvedAt: new Date(),
    },
  });

  await recordAuditLog({
    actorId,
    action: 'REPORT_RESOLVED',
    entityType: 'REPORT',
    entityId: reportId,
    metaJson: { status: input.status, hideTarget: Boolean(input.hideTarget) },
  });

  return updated;
}
