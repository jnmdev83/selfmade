import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { sendEmail } from '../../services/email.service.js';
import { createPresignedDownload } from '../../services/storage.service.js';
import * as qualityRepo from './quality.repository.js';

/**
 * Lists educator applications for Quality Managers and Admins.
 * @param {{ status?: string }} query
 * @returns {Promise<Array<object>>}
 */
export async function getEducatorApplicationsQueue(query) {
  return qualityRepo.listEducatorApplications({ status: query.status });
}

/**
 * Fetches one educator application along with short-lived signed document download URLs.
 * @param {string} id
 * @returns {Promise<object>}
 */
export async function getEducatorApplicationDetail(id) {
  const application = await qualityRepo.findEducatorApplicationById(id);
  if (!application) {
    throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Educator application not found.');
  }

  const documentLinks = await Promise.all(
    (application.documentS3Keys || []).map(async (key) => {
      try {
        const signed = await createPresignedDownload(key);
        return { key, downloadUrl: signed.downloadUrl };
      } catch {
        return { key, downloadUrl: null };
      }
    })
  );

  let photoUrl = null;
  if (application.photoS3Key) {
    try {
      const signed = await createPresignedDownload(application.photoS3Key);
      photoUrl = signed.downloadUrl;
    } catch {
      photoUrl = null;
    }
  }

  return {
    ...application,
    photoUrl,
    documentLinks,
  };
}

/**
 * Applies a Quality Manager or Admin verification decision to an educator application.
 * Approving grants the EDUCATOR role and enables the Verified badge.
 * @param {string} applicationId
 * @param {string} reviewerId
 * @param {{ decision: 'UNDER_REVIEW'|'CHANGES_REQUESTED'|'VERIFIED'|'REJECTED'|'SUSPENDED', notes?: string }} input
 * @returns {Promise<object>}
 */
export async function reviewEducatorApplication(applicationId, reviewerId, input) {
  const application = await qualityRepo.findEducatorApplicationById(applicationId);
  if (!application) {
    throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Educator application not found.');
  }

  const requiresNotes = ['CHANGES_REQUESTED', 'REJECTED', 'SUSPENDED'].includes(input.decision);
  if (requiresNotes && (!input.notes || input.notes.trim().length < 5)) {
    throw new AppError(
      400,
      'REVIEW_NOTES_REQUIRED',
      'Provide clear review notes when requesting changes, rejecting, or suspending.'
    );
  }

  let educatorRoleId = null;
  if (input.decision === 'VERIFIED') {
    const educatorRole = await prisma.role.findUnique({ where: { code: 'EDUCATOR' } });
    if (!educatorRole) {
      throw new AppError(500, 'ROLE_NOT_SEEDED', 'EDUCATOR role is missing.');
    }
    educatorRoleId = educatorRole.id;
  }

  const updated = await qualityRepo.applyEducatorDecision({
    educatorProfile: application,
    reviewerId,
    toStatus: input.decision,
    notes: input.notes,
    educatorRoleId,
  });

  await recordAuditLog({
    actorId: reviewerId,
    action: `EDUCATOR_DECISION_${input.decision}`,
    entityType: 'EDUCATOR_PROFILE',
    entityId: application.id,
    metaJson: {
      fromStatus: application.verificationStatus,
      toStatus: input.decision,
      notes: input.notes || null,
    },
  });

  await sendEmail({
    to: application.user.email,
    subject: `Educator application update: ${input.decision.replace('_', ' ')}`,
    text: `Your Practice Desk educator application status is now ${input.decision}.\n\n${
      input.notes ? `Reviewer notes:\n${input.notes}` : ''
    }`,
  });

  return updated;
}

/**
 * Lists courses submitted for or undergoing quality review.
 * @param {{ status?: string }} query
 * @returns {Promise<Array<object>>}
 */
export async function getCourseReviewQueue(query) {
  return qualityRepo.listCoursesForQuality({ status: query.status });
}

/**
 * Returns full curriculum and metadata of a course for Quality Manager audit.
 * @param {string} courseId
 * @returns {Promise<object>}
 */
export async function getCourseReviewDetail(courseId) {
  const course = await qualityRepo.findCourseForQualityById(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  return course;
}

/**
 * Applies a Quality Manager or Admin decision to a course.
 * @param {string} courseId
 * @param {string} reviewerId
 * @param {{ decision: 'UNDER_REVIEW'|'CHANGES_REQUESTED'|'APPROVED'|'PUBLISHED'|'SUSPENDED', notes?: string }} input
 * @returns {Promise<object>}
 */
export async function reviewCourse(courseId, reviewerId, input) {
  const course = await qualityRepo.findCourseForQualityById(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }

  const requiresNotes = ['CHANGES_REQUESTED', 'SUSPENDED'].includes(input.decision);
  if (requiresNotes && (!input.notes || input.notes.trim().length < 5)) {
    throw new AppError(
      400,
      'REVIEW_NOTES_REQUIRED',
      'Provide clear notes when requesting changes or suspending a course.'
    );
  }

  const updated = await qualityRepo.applyCourseDecision({
    course,
    toStatus: input.decision,
    notes: input.notes,
  });

  await recordAuditLog({
    actorId: reviewerId,
    action: `COURSE_DECISION_${input.decision}`,
    entityType: 'COURSE',
    entityId: course.id,
    metaJson: {
      fromStatus: course.status,
      toStatus: input.decision,
      notes: input.notes || null,
    },
  });

  await sendEmail({
    to: course.educator.email,
    subject: `Course review update: ${course.title}`,
    text: `Your course "${course.title}" status is now ${input.decision}.\n\n${
      input.notes ? `Reviewer notes:\n${input.notes}` : ''
    }`,
  });

  return updated;
}
