import { prisma } from '../../config/db.js';

export function findCourseOwnership(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    select: { id: true, slug: true, title: true, educatorId: true, status: true },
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

export function listCourseSessions(courseId, userId = null) {
  return prisma.liveSession.findMany({
    where: { courseId, deletedAt: null },
    orderBy: [{ startsAt: 'asc' }],
    include: {
      batch: { select: { id: true, name: true, code: true } },
      recordings: { orderBy: { createdAt: 'desc' } },
      _count: { select: { attendances: true } },
      ...(userId
        ? {
            attendances: {
              where: { userId },
              select: { status: true, reminderSent: true, joinedAt: true },
            },
          }
        : {}),
    },
  });
}

export function listActiveEnrolledUsers(courseId) {
  return prisma.enrolment.findMany({
    where: { courseId, status: 'ACTIVE' },
    select: { userId: true },
  });
}

export function createSessionRecord(data) {
  return prisma.liveSession.create({
    data,
    include: { recordings: true },
  });
}

export function findSessionWithCourse(sessionId) {
  return prisma.liveSession.findFirst({
    where: { id: sessionId, deletedAt: null },
    include: {
      course: { select: { id: true, slug: true, title: true, educatorId: true } },
      recordings: true,
      _count: { select: { attendances: true } },
    },
  });
}

export function updateSessionRecord(sessionId, data) {
  return prisma.liveSession.update({
    where: { id: sessionId },
    data,
    include: { recordings: true },
  });
}

export function createRecordingRecord({ sessionId, provider, playbackId, s3Key, durationSec }) {
  return prisma.sessionRecording.create({
    data: {
      sessionId,
      provider,
      playbackId: playbackId || null,
      s3Key: s3Key || null,
      durationSec: durationSec || 0,
    },
  });
}

export function upsertAttendance({ sessionId, userId, status, joinedAt, reminderSent }) {
  return prisma.sessionAttendance.upsert({
    where: { sessionId_userId: { sessionId, userId } },
    update: {
      ...(status ? { status } : {}),
      ...(joinedAt !== undefined ? { joinedAt } : {}),
      ...(reminderSent !== undefined ? { reminderSent } : {}),
    },
    create: {
      sessionId,
      userId,
      status: status || 'REGISTERED',
      joinedAt: joinedAt || null,
      reminderSent: Boolean(reminderSent),
    },
  });
}
