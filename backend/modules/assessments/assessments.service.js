import { prisma } from '../../config/db.js';
import { DEFAULT_GRADING_RUBRIC } from '../../config/constants.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { createPresignedDownload } from '../../services/storage.service.js';
import { dispatchNotification } from '../notifications/notifications.repository.js';
import * as assessRepo from './assessments.repository.js';

function isCourseStaff(course, user) {
  return (
    course.educatorId === user.id ||
    user.roles.includes('ADMIN') ||
    user.roles.includes('QUALITY_MANAGER')
  );
}

async function assertCourseAccess(courseId, user) {
  const course = await assessRepo.findCourseForAssessment(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  const staff = isCourseStaff(course, user);
  if (staff) return { course, staff: true };

  const enr = await assessRepo.findActiveEnrolment(user.id, courseId);
  if (!enr) {
    throw new AppError(403, 'ENROLMENT_REQUIRED', 'Enrol in this course to access assignments and quizzes.');
  }
  return { course, staff: false };
}

/**
 * Lists assignments for a course (including the calling student's submissions and published margin notes).
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 */
export async function getCourseAssignments(courseId, user) {
  const { staff } = await assertCourseAccess(courseId, user);
  const rows = await assessRepo.listAssignmentsForCourse(courseId, staff ? null : user.id);

  if (staff) return rows;

  return Promise.all(
    rows.map(async (a) => ({
      ...a,
      submissions: await Promise.all(
        (a.submissions || []).map(async (s) => ({
          ...s,
          attachments: await Promise.all(
            (s.attachments || []).map(async (att) => {
              let downloadUrl = null;
              try {
                downloadUrl = (await createPresignedDownload(att.s3Key)).downloadUrl;
              } catch {
                downloadUrl = null;
              }
              return { ...att, downloadUrl };
            })
          ),
        }))
      ),
    }))
  );
}

/**
 * Creates a new assignment using the default 5x20 trading rubric unless custom criteria are supplied.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function createCourseAssignment(courseId, user, input) {
  const course = await assessRepo.findCourseForAssessment(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  if (course.educatorId !== user.id && !user.roles.includes('ADMIN')) {
    throw new AppError(403, 'FORBIDDEN', 'Only the course author or Admin can create assignments.');
  }

  const customCriteria =
    Array.isArray(input.rubricCriteria) && input.rubricCriteria.length >= 2
      ? input.rubricCriteria
      : Array.isArray(course.rubricCriteriaJson) && course.rubricCriteriaJson.length >= 2
        ? course.rubricCriteriaJson
        : null;

  let rubric = await assessRepo.getOrCreateDefaultRubric();
  if (customCriteria) {
    const total = customCriteria.reduce((sum, c) => sum + Number(c.maxMarks || 0), 0);
    rubric = await prisma.rubric.create({
      data: {
        title: input.rubricTitle || `${input.title} Rubric`,
        criteria: customCriteria,
        totalMarks: total > 0 ? total : 100,
      },
    });
  }

  const created = await prisma.assignment.create({
    data: {
      courseId,
      rubricId: rubric.id,
      title: input.title,
      instructions: input.instructions,
      format: input.format,
      maxMarks: customCriteria ? rubric.totalMarks : input.maxMarks || rubric.totalMarks || 100,
      referenceText: input.referenceText || null,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      allowResubmit: input.allowResubmit ?? true,
    },
    include: { rubric: true },
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'ASSIGNMENT_CREATED',
    entityType: 'ASSIGNMENT',
    entityId: created.id,
    metaJson: { courseId },
  });

  return created;
}

/**
 * Saves or submits student work for an assignment, honoring deadlines and resubmission rules.
 * @param {string} assignmentId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function submitAssignmentWork(assignmentId, user, input) {
  const assignment = await assessRepo.findAssignmentWithCourse(assignmentId);
  if (!assignment) {
    throw new AppError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment not found.');
  }

  const enr = await assessRepo.findActiveEnrolment(user.id, assignment.courseId);
  if (!enr) {
    throw new AppError(403, 'ENROLMENT_REQUIRED', 'Enrol in this course before submitting work.');
  }

  const now = new Date();
  const status = input.status || 'SUBMITTED';
  const existing = await assessRepo.listStudentSubmissionsForAssignment(assignmentId, user.id);
  const latest = existing[0] || null;

  if (assignment.dueAt && now > assignment.dueAt) {
    const canLateResubmit =
      latest && latest.status === 'RESUBMIT_REQUESTED' && assignment.allowResubmit;
    if (!canLateResubmit) {
      throw new AppError(
        400,
        'ASSIGNMENT_DEADLINE_PASSED',
        'Submission deadline has passed for this assignment.'
      );
    }
  }

  const attachments = input.attachments || [];

  const saved = await prisma.$transaction(async (tx) => {
    // Update editable attempt (DRAFT, or SUBMITTED before deadline / ungraded)
    if (latest && ['DRAFT', 'SUBMITTED'].includes(latest.status)) {
      if (attachments.length > 0) {
        await tx.submissionAttachment.deleteMany({ where: { submissionId: latest.id } });
      }
      return tx.submission.update({
        where: { id: latest.id },
        data: {
          contentText: input.contentText ?? latest.contentText,
          payloadJson: input.payloadJson ?? latest.payloadJson,
          status,
          submittedAt: status === 'SUBMITTED' ? now : latest.submittedAt,
          ...(attachments.length > 0
            ? {
                attachments: {
                  createMany: {
                    data: attachments.map((a) => ({
                      fileName: a.fileName,
                      s3Key: a.s3Key,
                      mimeType: a.mimeType,
                      sizeBytes: a.sizeBytes,
                    })),
                  },
                },
              }
            : {}),
        },
        include: { attachments: true, evaluations: { include: { rubricScores: true } } },
      });
    }

    if (latest && latest.status === 'GRADED' && !assignment.allowResubmit) {
      throw new AppError(400, 'RESUBMISSION_DISABLED', 'This assignment does not allow resubmission.');
    }

    if (latest && latest.status === 'RESUBMIT_REQUESTED' && !assignment.allowResubmit) {
      throw new AppError(400, 'RESUBMISSION_DISABLED', 'Resubmissions are disabled.');
    }

    const nextAttempt = (latest?.attemptNo || 0) + 1;
    return tx.submission.create({
      data: {
        assignmentId,
        userId: user.id,
        attemptNo: nextAttempt,
        contentText: input.contentText || null,
        payloadJson: input.payloadJson || null,
        status,
        submittedAt: status === 'SUBMITTED' ? now : null,
        ...(attachments.length > 0
          ? {
              attachments: {
                createMany: {
                  data: attachments.map((a) => ({
                    fileName: a.fileName,
                    s3Key: a.s3Key,
                    mimeType: a.mimeType,
                    sizeBytes: a.sizeBytes,
                  })),
                },
              },
            }
          : {}),
      },
      include: { attachments: true, evaluations: { include: { rubricScores: true } } },
    });
  });

  return saved;
}

/**
 * Lists submissions for educator grading (or Quality/Admin audit), with signed attachment links.
 * @param {{ id: string, roles: string[] }} user
 * @param {{ status?: string, courseId?: string }} query
 */
export async function getEducatorGradingQueue(user, query) {
  const isAdminOrQm =
    user.roles.includes('ADMIN') || user.roles.includes('QUALITY_MANAGER');

  const rows = await assessRepo.listSubmissionsForGrading({
    educatorId: user.id,
    status: query.status,
    courseId: query.courseId,
    isAdminOrQm,
  });

  return Promise.all(
    rows.map(async (sub) => ({
      ...sub,
      attachments: await Promise.all(
        (sub.attachments || []).map(async (att) => {
          let downloadUrl = null;
          try {
            downloadUrl = (await createPresignedDownload(att.s3Key)).downloadUrl;
          } catch {
            downloadUrl = null;
          }
          return { ...att, downloadUrl };
        })
      ),
    }))
  );
}

/**
 * Grades a student submission against the 5x20 rubric with Rani-pink margin feedback,
 * optionally requesting resubmission or publishing feedback immediately.
 * @param {string} submissionId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function evaluateSubmission(submissionId, user, input) {
  const submission = await assessRepo.findSubmissionDetail(submissionId);
  if (!submission) {
    throw new AppError(404, 'SUBMISSION_NOT_FOUND', 'Submission not found.');
  }

  const course = submission.assignment.course;
  if (course.educatorId !== user.id && !user.roles.includes('ADMIN')) {
    throw new AppError(403, 'FORBIDDEN', 'Only the course educator or Admin can grade this submission.');
  }

  const criteriaList =
    Array.isArray(submission.assignment.rubric?.criteria) &&
    submission.assignment.rubric.criteria.length > 0
      ? submission.assignment.rubric.criteria
      : DEFAULT_GRADING_RUBRIC;

  const criteriaByKey = new Map(criteriaList.map((c) => [c.key, c]));

  let totalMarks = 0;
  const normalizedScores = input.rubricScores.map((entry) => {
    const def = criteriaByKey.get(entry.criterionKey);
    const maxMarks = def?.maxMarks ?? entry.maxMarks ?? 20;
    if (entry.marksAwarded < 0 || entry.marksAwarded > maxMarks) {
      throw new AppError(
        400,
        'INVALID_RUBRIC_SCORE',
        `Marks for ${entry.label || entry.criterionKey} must be between 0 and ${maxMarks}.`
      );
    }
    totalMarks += entry.marksAwarded;
    return {
      criterionKey: entry.criterionKey,
      label: entry.label || def?.label || entry.criterionKey,
      marksAwarded: entry.marksAwarded,
      maxMarks,
      comment: entry.comment || null,
    };
  });

  const resubmitRequested = Boolean(input.resubmitRequested);
  const isPublished = input.isPublished !== undefined ? Boolean(input.isPublished) : true;
  const nextSubmissionStatus = resubmitRequested ? 'RESUBMIT_REQUESTED' : 'GRADED';

  const evaluation = await prisma.$transaction(async (tx) => {
    const createdEval = await tx.evaluation.create({
      data: {
        submissionId,
        graderId: user.id,
        totalMarks,
        marginFeedback: input.marginFeedback,
        resubmitRequested,
        isPublished,
        publishedAt: isPublished ? new Date() : null,
        rubricScores: {
          createMany: {
            data: normalizedScores,
          },
        },
      },
      include: { rubricScores: true },
    });

    await tx.submission.update({
      where: { id: submissionId },
      data: { status: nextSubmissionStatus },
    });

    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: resubmitRequested ? 'SUBMISSION_RESUBMIT_REQUESTED' : 'SUBMISSION_GRADED',
        entityType: 'EVALUATION',
        entityId: createdEval.id,
        metaJson: { submissionId, totalMarks, isPublished },
      },
    });

    return createdEval;
  });

  if (isPublished) {
    await dispatchNotification({
      userId: submission.userId,
      type: resubmitRequested ? 'ASSIGNMENT_RESUBMIT' : 'ASSIGNMENT_GRADED',
      title: resubmitRequested
        ? `Resubmission requested: ${submission.assignment.title}`
        : `Feedback published: ${submission.assignment.title} (${totalMarks}/${submission.assignment.maxMarks})`,
      body: input.marginFeedback,
      linkPath: `/learn/${course.slug}`,
      emailChannel: 'emailGrading',
    });
  }

  return { evaluation, submissionStatus: nextSubmissionStatus };
}

/**
 * Creates a server-timed quiz (MCQ, True/False, Descriptive) inside a course.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function createCourseQuiz(courseId, user, input) {
  const course = await assessRepo.findCourseForAssessment(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  if (course.educatorId !== user.id && !user.roles.includes('ADMIN')) {
    throw new AppError(403, 'FORBIDDEN', 'Only the course educator or Admin can create quizzes.');
  }

  const quiz = await prisma.quiz.create({
    data: {
      courseId,
      moduleId: input.moduleId || null,
      title: input.title,
      description: input.description || null,
      timeLimitSec: input.timeLimitSec,
      passMarkPct: input.passMarkPct ?? 60,
      maxAttempts: input.maxAttempts ?? 3,
      isFinalExam: Boolean(input.isFinalExam),
      questions: {
        create: input.questions.map((q, qIdx) => ({
          type: q.type,
          prompt: q.prompt,
          marks: q.marks || 1,
          sortOrder: qIdx + 1,
          explanation: q.explanation || null,
          ...(q.options && q.options.length > 0
            ? {
                options: {
                  create: q.options.map((opt, oIdx) => ({
                    label: opt.label,
                    isCorrect: Boolean(opt.isCorrect),
                    sortOrder: oIdx + 1,
                  })),
                },
              }
            : {}),
        })),
      },
    },
    include: {
      questions: {
        orderBy: { sortOrder: 'asc' },
        include: { options: { orderBy: { sortOrder: 'asc' } } },
      },
    },
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'QUIZ_CREATED',
    entityType: 'QUIZ',
    entityId: quiz.id,
    metaJson: { courseId, questionCount: quiz.questions.length },
  });

  return quiz;
}

/**
 * Returns course quizzes with answer keys stripped for students.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 */
export async function getCourseQuizzes(courseId, user) {
  const { staff } = await assertCourseAccess(courseId, user);
  const rows = await assessRepo.listQuizzesForCourse(courseId, staff ? null : user.id);

  if (staff) return rows;

  return rows.map((q) => ({
    id: q.id,
    courseId: q.courseId,
    moduleId: q.moduleId,
    title: q.title,
    description: q.description,
    timeLimitSec: q.timeLimitSec,
    passMarkPct: q.passMarkPct,
    maxAttempts: q.maxAttempts,
    isFinalExam: q.isFinalExam,
    questions: q.questions.map((qn) => ({
      id: qn.id,
      type: qn.type,
      prompt: qn.prompt,
      marks: qn.marks,
      sortOrder: qn.sortOrder,
      options: qn.options.map((opt) => ({
        id: opt.id,
        label: opt.label,
        sortOrder: opt.sortOrder,
      })),
    })),
    attempts: q.attempts || [],
  }));
}

/**
 * Starts a server-timed quiz attempt (or resumes an active unexpired attempt) for an enrolled student.
 * @param {string} quizId
 * @param {{ id: string, roles: string[] }} user
 */
export async function startQuizAttempt(quizId, user) {
  const quiz = await assessRepo.findQuizWithQuestions(quizId);
  if (!quiz) {
    throw new AppError(404, 'QUIZ_NOT_FOUND', 'Quiz not found.');
  }

  const enr = await assessRepo.findActiveEnrolment(user.id, quiz.courseId);
  if (!enr) {
    throw new AppError(403, 'ENROLMENT_REQUIRED', 'Enrol in this course to take quizzes.');
  }

  const now = new Date();
  const pastAttempts = await prisma.quizAttempt.findMany({
    where: { quizId, userId: user.id },
    orderBy: { startedAt: 'desc' },
  });

  const activeAttempt = pastAttempts.find(
    (a) => a.status === 'IN_PROGRESS' && a.expiresAt > now
  );

  const sanitizedQuestions = quiz.questions.map((qn) => ({
    id: qn.id,
    type: qn.type,
    prompt: qn.prompt,
    marks: qn.marks,
    sortOrder: qn.sortOrder,
    options: qn.options.map((o) => ({ id: o.id, label: o.label, sortOrder: o.sortOrder })),
  }));

  if (activeAttempt) {
    return { attempt: activeAttempt, quiz: { ...quiz, questions: sanitizedQuestions } };
  }

  if (pastAttempts.length >= quiz.maxAttempts) {
    throw new AppError(
      400,
      'MAX_ATTEMPTS_REACHED',
      `You have used all ${quiz.maxAttempts} attempts for this quiz.`
    );
  }

  const maxMarks = quiz.questions.reduce((acc, qn) => acc + (qn.marks || 1), 0);
  const expiresAt = new Date(now.getTime() + quiz.timeLimitSec * 1000);

  const attempt = await prisma.quizAttempt.create({
    data: {
      quizId,
      userId: user.id,
      startedAt: now,
      expiresAt,
      maxMarks,
      status: 'IN_PROGRESS',
    },
  });

  return {
    attempt,
    quiz: {
      id: quiz.id,
      title: quiz.title,
      timeLimitSec: quiz.timeLimitSec,
      passMarkPct: quiz.passMarkPct,
      questions: sanitizedQuestions,
    },
  };
}

/**
 * Submits quiz answers before the server-enforced deadline and auto-grades objective items.
 * @param {string} attemptId
 * @param {{ id: string, roles: string[] }} user
 * @param {{ answers: Array<{ questionId: string, selectedOptionId?: string, descriptiveText?: string }> }} input
 */
export async function submitQuizAttempt(attemptId, user, input) {
  const attempt = await assessRepo.findQuizAttemptDetail(attemptId);
  if (!attempt || attempt.userId !== user.id) {
    throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Quiz attempt not found.');
  }
  if (attempt.status !== 'IN_PROGRESS') {
    throw new AppError(400, 'ALREADY_SUBMITTED', 'This quiz attempt has already been submitted.');
  }

  const now = new Date();
  const deadlineWithGrace = new Date(attempt.expiresAt.getTime() + 5000);
  if (now > deadlineWithGrace) {
    await prisma.quizAttempt.update({
      where: { id: attemptId },
      data: {
        submittedAt: now,
        status: 'GRADED',
        scoreMarks: 0,
        passed: false,
      },
    });
    throw new AppError(
      400,
      'QUIZ_TIME_EXPIRED',
      'Quiz timer expired on the server before submission.'
    );
  }

  const answersByQ = new Map((input.answers || []).map((a) => [a.questionId, a]));
  let totalScore = 0;
  let hasDescriptive = false;

  const answerRows = attempt.quiz.questions.map((qn) => {
    const provided = answersByQ.get(qn.id);
    if (qn.type === 'DESCRIPTIVE') {
      hasDescriptive = true;
      return {
        attemptId,
        questionId: qn.id,
        selectedOptionId: null,
        descriptiveText: provided?.descriptiveText || '',
        marksAwarded: 0,
      };
    }

    const correctOpt = qn.options.find((o) => o.isCorrect);
    const isRight = Boolean(correctOpt && provided?.selectedOptionId === correctOpt.id);
    const marksAwarded = isRight ? qn.marks || 1 : 0;
    totalScore += marksAwarded;
    return {
      attemptId,
      questionId: qn.id,
      selectedOptionId: provided?.selectedOptionId || null,
      descriptiveText: null,
      marksAwarded,
    };
  });

  const maxMarks = attempt.maxMarks || attempt.quiz.questions.reduce((acc, qn) => acc + (qn.marks || 1), 0);
  const pct = maxMarks > 0 ? (totalScore / maxMarks) * 100 : 0;
  const passed = !hasDescriptive && pct >= attempt.quiz.passMarkPct;
  const nextStatus = hasDescriptive ? 'SUBMITTED' : 'GRADED';

  const updated = await prisma.$transaction(async (tx) => {
    await tx.quizAnswer.deleteMany({ where: { attemptId } });
    await tx.quizAnswer.createMany({ data: answerRows });
    return tx.quizAttempt.update({
      where: { id: attemptId },
      data: {
        submittedAt: now,
        scoreMarks: totalScore,
        maxMarks,
        passed,
        status: nextStatus,
      },
      include: { answers: true },
    });
  });

  return updated;
}

/**
 * Lists submitted quiz attempts containing descriptive answers awaiting educator grading.
 * @param {{ id: string, roles: string[] }} user
 */
export async function getDescriptiveQuizQueue(user) {
  const isAdmin = user.roles.includes('ADMIN') || user.roles.includes('QUALITY_MANAGER');
  return assessRepo.listSubmittedQuizAttemptsForGrading({
    educatorId: user.id,
    isAdmin,
  });
}

/**
 * Allows an educator/Admin to manually grade descriptive quiz answers and finalize pass/fail status.
 * @param {string} attemptId
 * @param {{ id: string, roles: string[] }} user
 * @param {{ grades: Array<{ questionId: string, marksAwarded: number, graderComment?: string }> }} input
 */
export async function gradeDescriptiveQuizAttempt(attemptId, user, input) {
  const attempt = await assessRepo.findQuizAttemptDetail(attemptId);
  if (!attempt) {
    throw new AppError(404, 'ATTEMPT_NOT_FOUND', 'Quiz attempt not found.');
  }
  if (attempt.quiz.course.educatorId !== user.id && !user.roles.includes('ADMIN')) {
    throw new AppError(403, 'FORBIDDEN', 'Only the course educator or Admin can grade this quiz.');
  }

  const questionMap = new Map(attempt.quiz.questions.map((q) => [q.id, q]));
  const gradesMap = new Map((input.grades || []).map((g) => [g.questionId, g]));

  const updated = await prisma.$transaction(async (tx) => {
    for (const ans of attempt.answers) {
      const g = gradesMap.get(ans.questionId);
      if (g) {
        const q = questionMap.get(ans.questionId);
        const cap = q?.marks || 1;
        if (g.marksAwarded < 0 || g.marksAwarded > cap) {
          throw new AppError(400, 'INVALID_MARKS', `Marks must be between 0 and ${cap}.`);
        }
        await tx.quizAnswer.update({
          where: { id: ans.id },
          data: {
            marksAwarded: g.marksAwarded,
            graderComment: g.graderComment || null,
          },
        });
      }
    }

    const freshAnswers = await tx.quizAnswer.findMany({ where: { attemptId } });
    const scoreMarks = freshAnswers.reduce((acc, a) => acc + a.marksAwarded, 0);
    const maxMarks = attempt.maxMarks || 1;
    const passed = (scoreMarks / maxMarks) * 100 >= attempt.quiz.passMarkPct;

    return tx.quizAttempt.update({
      where: { id: attemptId },
      data: {
        scoreMarks,
        passed,
        status: 'GRADED',
      },
      include: { answers: true },
    });
  });

  await dispatchNotification({
    userId: attempt.userId,
    type: 'QUIZ_GRADED',
    title: `Quiz graded: ${attempt.quiz.title} (${updated.scoreMarks}/${updated.maxMarks})`,
    body: updated.passed
      ? 'You passed the assessment threshold.'
      : 'Review your quiz answers and retry if attempts remain.',
    linkPath: `/learn/${attempt.quiz.course.slug}`,
    emailChannel: 'emailGrading',
  });

  return updated;
}
