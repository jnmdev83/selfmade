import crypto from 'node:crypto';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { dispatchNotification } from '../notifications/notifications.repository.js';
import * as certRepo from './certificates.repository.js';

const CERTIFICATE_DISCLAIMER =
  'Completion certificate for educational purposes only; not a professional or regulatory qualification.';

/**
 * Returns the authenticated student's issued certificates.
 * @param {string} userId
 */
export async function getMyCertificates(userId) {
  return certRepo.listStudentCertificates(userId);
}

/**
 * Evaluates BASIC certificate eligibility (all lessons completed, all course quizzes passed,
 * and all course assignments graded) for an enrolled student.
 * @param {string} userId
 * @param {string} courseId
 */
export async function checkCourseCertificateEligibility(userId, courseId) {
  const snap = await certRepo.getEligibilitySnapshot(userId, courseId);
  if (!snap) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  const active = Boolean(snap.enrolment && snap.enrolment.status === 'ACTIVE');
  const lessonsOk = snap.totalLessons > 0 && snap.completedLessons >= snap.totalLessons;
  const quizzesOk = snap.passedQuizzes >= snap.totalQuizzes;
  const assignmentsOk = snap.gradedAssignments >= snap.totalAssignments;
  const existing = await certRepo.findExistingCertificate(userId, courseId, 'BASIC');
  const existingPractical = await certRepo.findExistingCertificate(userId, courseId, 'PRACTICAL');

  const requiredPracticeCount = 2;
  const requiredJournalCount = 2;
  const practiceOk = (snap.practicePassedCount || 0) >= requiredPracticeCount;
  const journalOk = (snap.journalCompletedCount || 0) >= requiredJournalCount;
  const basicEligible = active && lessonsOk && quizzesOk && assignmentsOk;

  return {
    eligible: basicEligible,
    practicalEligible: basicEligible && practiceOk && journalOk,
    existingCertificate: existing && !existing.revokedAt ? existing : null,
    existingPracticalCertificate:
      existingPractical && !existingPractical.revokedAt ? existingPractical : null,
    rules: {
      activeEnrolment: active,
      completedLessons: snap.completedLessons,
      totalLessons: snap.totalLessons,
      passedQuizzes: snap.passedQuizzes,
      totalQuizzes: snap.totalQuizzes,
      gradedAssignments: snap.gradedAssignments,
      totalAssignments: snap.totalAssignments,
    },
    practicalRules: {
      practicePassedCount: snap.practicePassedCount || 0,
      requiredPracticeCount,
      journalCompletedCount: snap.journalCompletedCount || 0,
      requiredJournalCount,
    },
  };
}

/**
 * Issues a BASIC or PRACTICAL completion certificate once rule thresholds pass.
 * @param {string} userId
 * @param {string} courseId
 * @param {'BASIC'|'PRACTICAL'} [type='BASIC']
 */
export async function claimCourseCertificate(userId, courseId, type = 'BASIC') {
  const existing = await certRepo.findExistingCertificate(userId, courseId, type);
  if (existing && !existing.revokedAt) {
    return { certificate: existing, alreadyIssued: true };
  }

  const snap = await certRepo.getEligibilitySnapshot(userId, courseId);
  if (!snap) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  if (!snap.enrolment || snap.enrolment.status !== 'ACTIVE') {
    throw new AppError(403, 'ENROLMENT_REQUIRED', 'Active enrolment required to claim a certificate.');
  }
  if (snap.totalLessons === 0 || snap.completedLessons < snap.totalLessons) {
    throw new AppError(
      400,
      'LESSONS_INCOMPLETE',
      `Complete all ${snap.totalLessons} lessons before claiming your certificate.`
    );
  }
  if (snap.passedQuizzes < snap.totalQuizzes) {
    throw new AppError(
      400,
      'QUIZZES_INCOMPLETE',
      `Pass all ${snap.totalQuizzes} required quizzes before claiming your certificate.`
    );
  }
  if (snap.gradedAssignments < snap.totalAssignments) {
    throw new AppError(
      400,
      'ASSIGNMENTS_INCOMPLETE',
      `Complete and pass grading on all ${snap.totalAssignments} assignments first.`
    );
  }

  if (type === 'PRACTICAL') {
    if ((snap.practicePassedCount || 0) < 2) {
      throw new AppError(
        400,
        'PRACTICE_EXERCISES_INCOMPLETE',
        'Complete at least 2 Practice Lab chart exercises (score 60%+) to earn the Practical Certificate.'
      );
    }
    if ((snap.journalCompletedCount || 0) < 2) {
      throw new AppError(
        400,
        'JOURNAL_LOGS_INCOMPLETE',
        'Log and complete at least 2 closed Trading Journal entries with lessons learned to earn the Practical Certificate.'
      );
    }
  }

  const year = new Date().getUTCFullYear();
  const prefix = type === 'PRACTICAL' ? 'PD-PRAC' : 'PD-CERT';
  const code = `${prefix}-${year}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const certificate = await prisma.certificate.create({
    data: {
      userId,
      courseId,
      certificateCode: code,
      type,
      studentName: snap.user.profile?.fullName || 'Practice Desk Learner',
      courseTitle: snap.course.title,
      educatorName:
        snap.course.educator?.profile?.displayName ||
        snap.course.educator?.profile?.fullName ||
        'Practice Desk',
      disclaimerText: CERTIFICATE_DISCLAIMER,
    },
  });

  await recordAuditLog({
    actorId: userId,
    action: 'CERTIFICATE_ISSUED',
    entityType: 'CERTIFICATE',
    entityId: certificate.id,
    metaJson: { courseId, certificateCode: code, type },
  });

  await dispatchNotification({
    userId,
    type: 'CERTIFICATE_ISSUED',
    title: `${type === 'PRACTICAL' ? 'Practical' : 'Completion'} certificate issued: ${snap.course.title}`,
    body: `Your certificate (${code}) is ready and publicly verifiable.`,
    linkPath: `/certificates/${code}`,
    emailChannel: 'emailEnrolment',
  });

  return { certificate, alreadyIssued: false };
}

export async function claimBasicCertificate(userId, courseId) {
  return claimCourseCertificate(userId, courseId, 'BASIC');
}

/**
 * Publicly verifies a certificate by its unique certificateCode.
 * @param {string} code
 */
export async function verifyPublicCertificate(code) {
  const cert = await certRepo.findCertificateByCode(code);
  if (!cert || cert.revokedAt) {
    throw new AppError(404, 'CERTIFICATE_NOT_FOUND', 'Valid certificate not found for this ID.');
  }
  return {
    verified: true,
    certificate: {
      certificateCode: cert.certificateCode,
      type: cert.type,
      studentName: cert.studentName,
      courseTitle: cert.courseTitle,
      courseSlug: cert.course?.slug || null,
      educatorName: cert.educatorName,
      issuedAt: cert.issuedAt,
      disclaimerText: cert.disclaimerText,
    },
  };
}
