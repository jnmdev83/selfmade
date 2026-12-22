import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { prisma } from '../config/db.js';
import { createApp } from '../app.js';
import { getDevOutbox, clearDevOutbox } from '../services/email.service.js';

let server;
let baseUrl;

async function reqJson(path, { method = 'GET', body, token, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

test('Milestone 4: Live classes, assignments 5x20 grading, timed quizzes, notifications, certificates', async (t) => {
  await prisma.$queryRaw`SELECT 1`;

  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;

  let createdCourseId = null;

  t.after(async () => {
    if (createdCourseId) {
      await prisma.certificate.deleteMany({ where: { courseId: createdCourseId } }).catch(() => {});
      await prisma.order.deleteMany({ where: { courseId: createdCourseId } }).catch(() => {});
      await prisma.enrolment.deleteMany({ where: { courseId: createdCourseId } }).catch(() => {});
      await prisma.course.delete({ where: { id: createdCourseId } }).catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });

  const suffix = Date.now();
  const studentEmail = `m4.student.${suffix}@practicedesk.in`;
  clearDevOutbox();

  const reg = await reqJson('/auth/register', {
    method: 'POST',
    body: {
      email: studentEmail,
      password: 'DeskPass123!',
      fullName: 'Milestone4 Learner',
      dateOfBirth: '1995-04-20',
      dpdpConsent: true,
      riskDisclaimerAccepted: true,
    },
  });
  assert.equal(reg.status, 201);

  const verifyMail = getDevOutbox().find((m) => m.to === studentEmail);
  const tokMatch = verifyMail.text.match(/token=([A-Za-z0-9_-]+)/i);
  assert.ok(tokMatch);
  await reqJson('/auth/verify-email', { method: 'POST', body: { token: tokMatch[1] } });

  const studentLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: studentEmail, password: 'DeskPass123!' },
  });
  const studentToken = studentLogin.data.accessToken;

  // Sign in educator Meera Kulkarni & create a test free course so Milestone 4 isolates cleanly
  const eduLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'meera.kulkarni@practicedesk.in', password: 'DeskPass123!' },
  });
  assert.equal(eduLogin.status, 200);
  const eduToken = eduLogin.data.accessToken;

  const catRes = await reqJson('/categories');
  const catId = catRes.data.categories[0].id;

  const createdCourse = await reqJson('/courses', {
    method: 'POST',
    token: eduToken,
    body: {
      title: `M4 Live & Cert Test ${suffix}`,
      description: 'Structured Milestone 4 course testing live sessions, 5x20 assignments, quizzes, and certificates.',
      objectives: ['Complete all checks cleanly.'],
      outcomes: ['Earn completion certificate.'],
      refundPolicyText: 'Free educational test programme.',
      categoryId: catId,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'HYBRID',
      priceInr: 0,
      estimatedHours: 2,
    },
  });
  assert.equal(createdCourse.status, 201);
  const courseId = createdCourse.data.course.id;
  createdCourseId = courseId;

  const modRes = await reqJson(`/courses/${courseId}/modules`, {
    method: 'POST',
    token: eduToken,
    body: { title: 'Module 1: Foundations' },
  });
  assert.equal(modRes.status, 201);
  const lessonRes = await reqJson(`/courses/modules/${modRes.data.module.id}/lessons`, {
    method: 'POST',
    token: eduToken,
    body: {
      title: 'Lesson 1: Free YouTube Intro',
      durationSec: 300,
      isFreePreview: true,
      video: { provider: 'YOUTUBE', youtubeId: 'dQw4w9WgXcQ' },
    },
  });
  assert.equal(lessonRes.status, 201);
  const lessonId = lessonRes.data.lesson.id;

  // Submit & publish course via Admin
  await reqJson(`/courses/${courseId}/submit`, { method: 'POST', token: eduToken });
  const adminLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'admin@practicedesk.in', password: 'DeskPass123!' },
  });
  const adminToken = adminLogin.data.accessToken;
  await reqJson(`/quality/courses/${courseId}/decision`, {
    method: 'POST',
    token: adminToken,
    body: { decision: 'PUBLISHED', notes: 'Approved for M4 flow' },
  });

  // 1. Educator schedules live session -> Unenrolled student CANNOT see meetingUrl
  const liveCreate = await reqJson(`/live/courses/${courseId}/sessions`, {
    method: 'POST',
    token: eduToken,
    body: {
      title: 'Weekly Chart Review Q&A',
      agenda: 'Review 30-day+ NSE support/resistance setups and stop invalidation.',
      platform: 'GOOGLE_MEET',
      meetingUrl: 'https://meet.google.com/m4-test-room',
      startsAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      durationMin: 60,
    },
  });
  assert.equal(liveCreate.status, 201);
  const sessionId = liveCreate.data.session.id;

  const lockedLive = await reqJson(`/live/courses/${courseId}/sessions`, { token: studentToken });
  assert.equal(lockedLive.status, 200);
  assert.equal(lockedLive.data.sessions[0].locked, true);
  assert.equal(lockedLive.data.sessions[0].meetingUrl, null);

  // 2. Educator creates Assignment & Timed Quiz
  const asgCreate = await reqJson(`/assessments/courses/${courseId}/assignments`, {
    method: 'POST',
    token: eduToken,
    body: {
      title: 'Chart Analysis 1',
      instructions: 'Identify trend and invalidation stop on a 30-day+ NSE daily chart.',
      format: 'CHART_ANALYSIS',
      maxMarks: 100,
    },
  });
  assert.equal(asgCreate.status, 201);
  const assignmentId = asgCreate.data.assignment.id;

  const quizCreate = await reqJson(`/assessments/courses/${courseId}/quizzes`, {
    method: 'POST',
    token: eduToken,
    body: {
      title: 'Risk Rule Check',
      timeLimitSec: 300,
      passMarkPct: 60,
      maxAttempts: 2,
      questions: [
        {
          type: 'MULTIPLE_CHOICE',
          prompt: 'Which data age is enforced on Practice Desk charts?',
          marks: 2,
          options: [
            { label: 'At least 30 days old', isCorrect: true },
            { label: 'Live tick feed', isCorrect: false },
          ],
        },
        {
          type: 'TRUE_FALSE',
          prompt: 'Stop-loss levels should sit beyond structure invalidation.',
          marks: 2,
          options: [
            { label: 'True', isCorrect: true },
            { label: 'False', isCorrect: false },
          ],
        },
      ],
    },
  });
  assert.equal(quizCreate.status, 201);
  const quiz = quizCreate.data.quiz;

  // 3. Student enrols free -> sees live meetingUrl -> marks attendance
  const enrolRes = await reqJson('/enrolments/free', {
    method: 'POST',
    token: studentToken,
    body: { courseId },
  });
  assert.equal(enrolRes.status, 201);

  const unlockedLive = await reqJson(`/live/courses/${courseId}/sessions`, { token: studentToken });
  assert.equal(unlockedLive.data.sessions[0].locked, false);
  assert.equal(unlockedLive.data.sessions[0].meetingUrl, 'https://meet.google.com/m4-test-room');

  const attRes = await reqJson(`/live/sessions/${sessionId}/attendance`, {
    method: 'POST',
    token: studentToken,
    body: { status: 'PRESENT' },
  });
  assert.equal(attRes.status, 200);

  // 4. Student completes Lesson 1
  const progRes = await reqJson(`/lessons/${lessonId}/progress`, {
    method: 'PUT',
    token: studentToken,
    body: { isCompleted: true },
  });
  assert.equal(progRes.status, 200);

  // 5. Student submits Assignment -> Educator grades with 5x20 rubric + Rani-pink margin note
  const subRes = await reqJson(`/assessments/assignments/${assignmentId}/submissions`, {
    method: 'POST',
    token: studentToken,
    body: {
      contentText: 'Uptrend confirmed; stop placed below swing low at INR 1,788.',
      status: 'SUBMITTED',
    },
  });
  assert.equal(subRes.status, 200);
  const submissionId = subRes.data.submission.id;

  const evalRes = await reqJson(`/assessments/submissions/${submissionId}/evaluate`, {
    method: 'POST',
    token: eduToken,
    body: {
      rubricScores: [
        { criterionKey: 'trend', marksAwarded: 18 },
        { criterionKey: 'setup', marksAwarded: 17 },
        { criterionKey: 'entry', marksAwarded: 16 },
        { criterionKey: 'risk', marksAwarded: 19 },
        { criterionKey: 'exit', marksAwarded: 17 },
      ],
      marginFeedback: 'Strong invalidation level placement below support.',
      resubmitRequested: false,
      isPublished: true,
    },
  });
  assert.equal(evalRes.status, 201);
  assert.equal(evalRes.data.evaluation.totalMarks, 87);

  // Check student notification received
  const notifRes = await reqJson('/notifications', { token: studentToken });
  assert.equal(notifRes.status, 200);
  assert.ok(notifRes.data.notifications.some((n) => n.type === 'ASSIGNMENT_GRADED'));

  // 6. Student starts timed quiz (answers stripped!) & passes
  const startQuiz = await reqJson(`/assessments/quizzes/${quiz.id}/attempts`, {
    method: 'POST',
    token: studentToken,
  });
  assert.equal(startQuiz.status, 201);
  const attemptId = startQuiz.data.attempt.id;
  assert.equal(startQuiz.data.quiz.questions[0].options[0].isCorrect, undefined);

  const answers = quiz.questions.map((qn) => ({
    questionId: qn.id,
    selectedOptionId: qn.options.find((o) => o.isCorrect).id,
  }));
  const submitQuiz = await reqJson(`/assessments/quiz-attempts/${attemptId}/submit`, {
    method: 'POST',
    token: studentToken,
    body: { answers },
  });
  assert.equal(submitQuiz.status, 200);
  assert.equal(submitQuiz.data.attempt.passed, true);
  assert.equal(submitQuiz.data.attempt.scoreMarks, 4);

  // Verify expired attempt rejection
  const lateStart = await reqJson(`/assessments/quizzes/${quiz.id}/attempts`, {
    method: 'POST',
    token: studentToken,
  });
  await prisma.quizAttempt.update({
    where: { id: lateStart.data.attempt.id },
    data: { expiresAt: new Date(Date.now() - 30000) },
  });
  const lateSubmit = await reqJson(`/assessments/quiz-attempts/${lateStart.data.attempt.id}/submit`, {
    method: 'POST',
    token: studentToken,
    body: { answers },
  });
  assert.equal(lateSubmit.status, 400);
  assert.equal(lateSubmit.data.error.code, 'QUIZ_TIME_EXPIRED');

  // 7. Claim Basic Completion Certificate & verify publicly
  const claimRes = await reqJson('/certificates/claim', {
    method: 'POST',
    token: studentToken,
    body: { courseId },
  });
  assert.equal(claimRes.status, 201);
  const certCode = claimRes.data.certificate.certificateCode;
  assert.ok(certCode.startsWith('PD-CERT-'));

  const publicVerify = await reqJson(`/certificates/verify/${certCode}`);
  assert.equal(publicVerify.status, 200);
  assert.equal(publicVerify.data.verified, true);
  assert.match(publicVerify.data.certificate.disclaimerText, /not a professional/i);
});
