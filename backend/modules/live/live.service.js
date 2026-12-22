import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { dispatchNotification } from '../notifications/notifications.repository.js';
import * as liveRepo from './live.repository.js';

function assertCourseAuthorOrAdmin(course, user) {
  const isOwner = course.educatorId === user.id;
  const isAdmin = user.roles.includes('ADMIN');
  if (!isOwner && !isAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'Only the course educator or Admin can manage live sessions.');
  }
}

/**
 * Lists scheduled/past live sessions for a course. Join URLs & recordings are returned
 * ONLY to actively enrolled students, the course educator, Quality Managers, or Admins.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }|null} user
 */
export async function getCourseLiveSessions(courseId, user) {
  const course = await liveRepo.findCourseOwnership(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }

  let canJoin = false;
  if (user) {
    const isElevated =
      course.educatorId === user.id ||
      user.roles.includes('ADMIN') ||
      user.roles.includes('QUALITY_MANAGER');
    if (isElevated) {
      canJoin = true;
    } else {
      const enr = await liveRepo.findActiveEnrolment(user.id, courseId);
      canJoin = Boolean(enr);
    }
  }

  const rows = await liveRepo.listCourseSessions(courseId, user?.id || null);

  return rows.map((s) => ({
    id: s.id,
    courseId: s.courseId,
    batchId: s.batchId || null,
    batch: s.batch || null,
    title: s.title,
    agenda: s.agenda,
    platform: s.platform,
    startsAt: s.startsAt,
    durationMin: s.durationMin,
    capacity: s.capacity,
    status: s.status,
    attendeeCount: s._count?.attendances || 0,
    myAttendance: s.attendances?.[0] || null,
    locked: !canJoin,
    meetingUrl: canJoin ? s.meetingUrl : null,
    notesText: canJoin ? s.notesText : null,
    recordings: canJoin ? s.recordings : [],
  }));
}

/**
 * Schedules a new Google Meet / Zoom live class and notifies enrolled students.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function scheduleLiveSession(courseId, user, input) {
  const course = await liveRepo.findCourseOwnership(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  assertCourseAuthorOrAdmin(course, user);

  const created = await liveRepo.createSessionRecord({
    courseId,
    batchId: input.batchId || null,
    title: input.title,
    agenda: input.agenda,
    platform: input.platform || 'GOOGLE_MEET',
    meetingUrl: input.meetingUrl,
    startsAt: new Date(input.startsAt),
    durationMin: input.durationMin,
    capacity: input.capacity || null,
    notesText: input.notesText || null,
    status: 'SCHEDULED',
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'LIVE_SESSION_SCHEDULED',
    entityType: 'LIVE_SESSION',
    entityId: created.id,
    metaJson: { courseId, startsAt: created.startsAt },
  });

  const enrolled = await liveRepo.listActiveEnrolledUsers(courseId);
  await Promise.all(
    enrolled.map((e) =>
      dispatchNotification({
        userId: e.userId,
        type: 'LIVE_CLASS_SCHEDULED',
        title: `Live class scheduled: ${created.title}`,
        body: `Starts ${created.startsAt.toLocaleString('en-IN')} for ${course.title}.`,
        linkPath: `/learn/${course.slug}`,
        emailChannel: 'emailLiveClasses',
      })
    )
  );

  return created;
}

/**
 * Updates live session schedule, status, notes, or adds a recording reference.
 * @param {string} sessionId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function updateLiveSession(sessionId, user, input) {
  const session = await liveRepo.findSessionWithCourse(sessionId);
  if (!session) {
    throw new AppError(404, 'SESSION_NOT_FOUND', 'Live session not found.');
  }
  assertCourseAuthorOrAdmin(session.course, user);

  const { recording, startsAt, ...fields } = input;
  const updated = await liveRepo.updateSessionRecord(sessionId, {
    ...fields,
    ...(startsAt ? { startsAt: new Date(startsAt) } : {}),
  });

  if (recording) {
    await liveRepo.createRecordingRecord({
      sessionId,
      provider: recording.provider || 'YOUTUBE',
      playbackId: recording.playbackId || null,
      s3Key: recording.s3Key || null,
      durationSec: recording.durationSec || 0,
    });
  }

  return liveRepo.findSessionWithCourse(sessionId).then((s) => s || updated);
}

/**
 * Records student RSVP / join check-in or educator attendance & reminder dispatch.
 * @param {string} sessionId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function recordAttendanceOrReminder(sessionId, user, input) {
  const session = await liveRepo.findSessionWithCourse(sessionId);
  if (!session) {
    throw new AppError(404, 'SESSION_NOT_FOUND', 'Live session not found.');
  }

  const isPrivileged =
    session.course.educatorId === user.id || user.roles.includes('ADMIN');

  if (input.sendReminders) {
    if (!isPrivileged) {
      throw new AppError(403, 'FORBIDDEN', 'Only educators or Admins can dispatch session reminders.');
    }
    const enrolled = await liveRepo.listActiveEnrolledUsers(session.courseId);
    await Promise.all(
      enrolled.map((e) =>
        dispatchNotification({
          userId: e.userId,
          type: 'LIVE_CLASS_REMINDER',
          title: `Reminder: ${session.title}`,
          body: `Live class starts at ${session.startsAt.toLocaleString('en-IN')}.`,
          linkPath: `/learn/${session.course.slug}`,
          emailChannel: 'emailLiveClasses',
        })
      )
    );
    return { remindersSent: enrolled.length };
  }

  const targetUserId = input.userId && isPrivileged ? input.userId : user.id;

  if (!isPrivileged) {
    const enr = await liveRepo.findActiveEnrolment(user.id, session.courseId);
    if (!enr) {
      throw new AppError(403, 'ENROLMENT_REQUIRED', 'Enrol in this course to join live classes.');
    }
    if (
      session.capacity &&
      session._count.attendances >= session.capacity &&
      input.status === 'REGISTERED'
    ) {
      throw new AppError(409, 'SESSION_FULL', 'Live session capacity has been reached.');
    }
  }

  const attendance = await liveRepo.upsertAttendance({
    sessionId,
    userId: targetUserId,
    status: input.status || 'PRESENT',
    joinedAt: (input.status || 'PRESENT') === 'PRESENT' ? new Date() : undefined,
  });

  return { attendance };
}
