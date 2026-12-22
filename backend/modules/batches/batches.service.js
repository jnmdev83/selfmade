import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import * as batchesRepo from './batches.repository.js';

function assertCourseAuthorOrAdmin(course, user) {
  if (course.educatorId !== user.id && !user.roles.includes('ADMIN')) {
    throw new AppError(403, 'FORBIDDEN', 'Only the course educator or Admin can manage batches.');
  }
}

/**
 * Lists batches for the signed-in educator's courses (or all courses for Admin)
 * with active headcount, completion rate, average progress, and live session counts.
 * @param {{ id: string, roles: string[] }} user
 * @param {{ courseId?: string, status?: string }} query
 */
export async function listStudioBatches(user, query = {}) {
  const isAdmin = user.roles.includes('ADMIN');
  const rows = await batchesRepo.listBatches({
    educatorId: isAdmin ? null : user.id,
    courseId: query.courseId || null,
    status: query.status || null,
  });

  const now = new Date();
  return rows.map((b) => {
    const lessonCount = (b.course.modules || []).reduce(
      (sum, m) => sum + (m.lessons?.length || 0),
      0
    );
    const activeEnrolments = b.enrolments || [];
    const enrolledCount = activeEnrolments.length;

    let completedCount = 0;
    let progressSum = 0;
    for (const enr of activeEnrolments) {
      const doneLessons = enr.lessonProgress?.length || 0;
      const pct = lessonCount > 0 ? Math.min(100, Math.round((doneLessons / lessonCount) * 100)) : 0;
      if (enr.completedAt || (lessonCount > 0 && doneLessons >= lessonCount)) {
        completedCount += 1;
      }
      progressSum += pct;
    }

    const avgProgressPct = enrolledCount > 0 ? Math.round(progressSum / enrolledCount) : 0;
    const completionRatePct =
      enrolledCount > 0 ? Math.round((completedCount / enrolledCount) * 100) : 0;
    const liveSessionsCount = b.liveSessions?.length || 0;
    const upcomingSessionsCount = (b.liveSessions || []).filter(
      (s) => s.status !== 'CANCELLED' && new Date(s.startsAt) >= now
    ).length;

    return {
      id: b.id,
      courseId: b.courseId,
      courseTitle: b.course.title,
      courseSlug: b.course.slug,
      courseFormat: b.course.format,
      educatorName: b.course.educator?.profile?.fullName || b.course.educator?.email || '',
      name: b.name,
      code: b.code,
      startDate: b.startDate,
      endDate: b.endDate,
      maxStudents: b.maxStudents,
      scheduleNote: b.scheduleNote,
      status: b.status,
      enrolledCount,
      completedCount,
      avgProgressPct,
      completionRatePct,
      liveSessionsCount,
      upcomingSessionsCount,
      createdAt: b.createdAt,
    };
  });
}

/**
 * Creates a new cohort/batch under an educator's course.
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function createBatch(user, input) {
  const course = await batchesRepo.findCourseWithOwner(input.courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  assertCourseAuthorOrAdmin(course, user);

  const created = await batchesRepo.createBatchRecord({
    courseId: input.courseId,
    name: input.name,
    code: input.code.toUpperCase(),
    startDate: new Date(input.startDate),
    endDate: input.endDate ? new Date(input.endDate) : null,
    maxStudents: input.maxStudents ?? null,
    scheduleNote: input.scheduleNote || null,
    status: input.status || 'UPCOMING',
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'BATCH_CREATED',
    entityType: 'COURSE_BATCH',
    entityId: created.id,
    metaJson: { courseId: course.id, code: created.code },
  });

  return created;
}

/**
 * Updates batch schedule, capacity, or lifecycle status.
 * @param {string} batchId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function updateBatch(batchId, user, input) {
  const existing = await batchesRepo.findBatchWithCourse(batchId);
  if (!existing) {
    throw new AppError(404, 'BATCH_NOT_FOUND', 'Batch not found.');
  }
  assertCourseAuthorOrAdmin(existing.course, user);

  const updated = await batchesRepo.updateBatchRecord(batchId, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.code !== undefined ? { code: input.code.toUpperCase() } : {}),
    ...(input.startDate !== undefined ? { startDate: new Date(input.startDate) } : {}),
    ...(input.endDate !== undefined
      ? { endDate: input.endDate ? new Date(input.endDate) : null }
      : {}),
    ...(input.maxStudents !== undefined ? { maxStudents: input.maxStudents } : {}),
    ...(input.scheduleNote !== undefined ? { scheduleNote: input.scheduleNote || null } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'BATCH_UPDATED',
    entityType: 'COURSE_BATCH',
    entityId: batchId,
    metaJson: { status: updated.status },
  });

  return updated;
}

/**
 * Assigns an active student enrolment in the same course to this batch, respecting capacity.
 * @param {string} batchId
 * @param {{ id: string, roles: string[] }} user
 * @param {string} enrolmentId
 */
export async function assignStudentToBatch(batchId, user, enrolmentId) {
  const batch = await batchesRepo.findBatchWithCourse(batchId);
  if (!batch) {
    throw new AppError(404, 'BATCH_NOT_FOUND', 'Batch not found.');
  }
  assertCourseAuthorOrAdmin(batch.course, user);

  const enrolment = await batchesRepo.findEnrolmentById(enrolmentId);
  if (!enrolment) {
    throw new AppError(404, 'ENROLMENT_NOT_FOUND', 'Student enrolment not found.');
  }
  if (enrolment.courseId !== batch.courseId) {
    throw new AppError(400, 'COURSE_MISMATCH', 'Student enrolment belongs to a different course.');
  }
  if (enrolment.status !== 'ACTIVE') {
    throw new AppError(400, 'ENROLMENT_INACTIVE', 'Only active enrolments can join a batch.');
  }

  if (enrolment.batchId !== batch.id && batch.maxStudents) {
    const activeCount = await batchesRepo.countActiveEnrolmentsInBatch(batch.id);
    if (activeCount >= batch.maxStudents) {
      throw new AppError(409, 'BATCH_FULL', 'This batch has reached its maximum seat capacity.');
    }
  }

  return batchesRepo.assignEnrolmentBatch(enrolmentId, batch.id);
}
