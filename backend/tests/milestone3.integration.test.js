import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { createApp } from '../app.js';
import { signHmac } from '../utils/crypto.js';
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

test('Milestone 3: Video gating, Razorpay webhook idempotency, progress, notes, and refund', async (t) => {
  await prisma.$queryRaw`SELECT 1`;

  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });

  // 1. Register & verify a fresh 18+ student
  const suffix = Date.now();
  const studentEmail = `m3.student.${suffix}@practicedesk.in`;
  clearDevOutbox();
  const reg = await reqJson('/auth/register', {
    method: 'POST',
    body: {
      email: studentEmail,
      password: 'DeskPass123!',
      fullName: 'Milestone3 Learner',
      dateOfBirth: '1996-08-15',
      dpdpConsent: true,
      riskDisclaimerAccepted: true,
    },
  });
  assert.equal(reg.status, 201);

  const verifyMail = getDevOutbox().find((m) => m.to === studentEmail);
  assert.ok(verifyMail);
  const tokMatch = verifyMail.text.match(/token=([A-Za-z0-9_-]+)/i);
  assert.ok(tokMatch);

  const verified = await reqJson('/auth/verify-email', {
    method: 'POST',
    body: { token: tokMatch[1] },
  });
  assert.equal(verified.status, 200);

  const studentLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: studentEmail, password: 'DeskPass123!' },
  });
  assert.equal(studentLogin.status, 200);
  const studentToken = studentLogin.data.accessToken;

  // 2. Admin sign-in to look up seeded courses & issue refund later
  const adminLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'admin@practicedesk.in', password: 'DeskPass123!' },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.accessToken;

  // Find seeded paid & free courses
  const paidCourseRes = await reqJson('/courses/practical-equity-trading');
  assert.equal(paidCourseRes.status, 200);
  const paidCourse = paidCourseRes.data.course;
  assert.ok(paidCourse.priceInr > 0);

  const freeCourseRes = await reqJson('/courses/reading-nse-candlesticks-free');
  assert.equal(freeCourseRes.status, 200);
  const freeCourse = freeCourseRes.data.course;
  assert.equal(freeCourse.priceInr, 0);

  const paidLessons = paidCourse.modules.flatMap((m) => m.lessons);
  const readyB2Video = await prisma.video.findFirst({
    where: {
      provider: 'BACKBLAZE',
      uploadStatus: 'READY',
      lesson: { deletedAt: null, isFreePreview: false, module: { courseId: paidCourse.id } },
    },
    select: { lessonId: true },
  });
  assert.ok(readyB2Video, 'Need at least one READY Backblaze B2 paid lesson in Practical Equity Trading');
  const gatedLesson = paidLessons.find((l) => l.id === readyB2Video.lessonId);
  assert.ok(gatedLesson, 'Paid Backblaze B2 lesson must appear in course syllabus');

  // 3. Security gate: unauthenticated & unpaid student must NOT access gated Backblaze playback
  const unauthPlayback = await reqJson(`/lessons/${gatedLesson.id}/playback`);
  assert.equal(unauthPlayback.status, 401);

  const unpaidPlayback = await reqJson(`/lessons/${gatedLesson.id}/playback`, {
    token: studentToken,
  });
  assert.equal(unpaidPlayback.status, 403);
  assert.equal(unpaidPlayback.data.error.code, 'ENROLMENT_REQUIRED');

  // 4. Free enrolment succeeds only on zero-price course
  const freeBlockedOnPaid = await reqJson('/enrolments/free', {
    method: 'POST',
    token: studentToken,
    body: { courseId: paidCourse.id },
  });
  assert.equal(freeBlockedOnPaid.status, 400);
  assert.equal(freeBlockedOnPaid.data.error.code, 'PAYMENT_REQUIRED');

  const freeOk = await reqJson('/enrolments/free', {
    method: 'POST',
    token: studentToken,
    body: { courseId: freeCourse.id },
  });
  assert.equal(freeOk.status, 201);

  // 5. Paid checkout: server creates order -> verify signature -> signed Razorpay webhook
  const orderCreate = await reqJson('/payments/orders', {
    method: 'POST',
    token: studentToken,
    body: { courseId: paidCourse.id },
  });
  assert.equal(orderCreate.status, 201);
  const order = orderCreate.data.order;

  const rzpPaymentId = `pay_test_${crypto.randomBytes(5).toString('hex')}`;
  const sigSecret = env.razorpayKeySecret || env.jwtAccessSecret;
  const clientSig = signHmac(`${order.razorpayOrderId}|${rzpPaymentId}`, sigSecret);

  const verifyPay = await reqJson('/payments/verify', {
    method: 'POST',
    token: studentToken,
    body: {
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: clientSig,
    },
  });
  assert.equal(verifyPay.status, 200);
  assert.equal(verifyPay.data.verified, true);
  const paymentRecordId = verifyPay.data.paymentId;

  // Send signed webhook twice -> 2nd must be duplicate and must NOT create extra commission
  const webhookPayload = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: rzpPaymentId,
          order_id: order.razorpayOrderId,
          amount: order.amountPaise,
          currency: 'INR',
          method: 'upi',
        },
      },
    },
  });
  const webhookSecret = env.razorpayWebhookSecret || env.jwtRefreshSecret;
  const webhookSig = signHmac(webhookPayload, webhookSecret);
  const evtId = `evt_m3_${suffix}`;

  const wh1 = await reqJson('/payments/webhooks/razorpay', {
    method: 'POST',
    headers: {
      'x-razorpay-signature': webhookSig,
      'x-razorpay-event-id': evtId,
    },
    body: JSON.parse(webhookPayload),
  });
  assert.equal(wh1.status, 200);
  assert.equal(wh1.data.status, 'enrolled');

  const wh2 = await reqJson('/payments/webhooks/razorpay', {
    method: 'POST',
    headers: {
      'x-razorpay-signature': webhookSig,
      'x-razorpay-event-id': evtId,
    },
    body: JSON.parse(webhookPayload),
  });
  assert.equal(wh2.status, 200);
  assert.equal(wh2.data.duplicate, true);

  const commCount = await prisma.commission.count({ where: { paymentId: paymentRecordId } });
  assert.equal(commCount, 1, 'Duplicate webhook must not duplicate commission');

  // 6. Now student can watch paid lesson, save timestamp & completion, and save private notes
  const paidPlayback = await reqJson(`/lessons/${gatedLesson.id}/playback`, {
    token: studentToken,
  });
  assert.equal(paidPlayback.status, 200);
  assert.equal(paidPlayback.data.playback.provider, 'BACKBLAZE');
  assert.ok(paidPlayback.data.playback.streamUrl);

  const prog = await reqJson(`/lessons/${gatedLesson.id}/progress`, {
    method: 'PUT',
    token: studentToken,
    body: { lastPositionSec: 125, isCompleted: true },
  });
  assert.equal(prog.status, 200);
  assert.equal(prog.data.progress.lastPositionSec, 125);
  assert.equal(prog.data.progress.isCompleted, true);

  const note = await reqJson(`/lessons/${gatedLesson.id}/notes`, {
    method: 'PUT',
    token: studentToken,
    body: { content: 'Check 30-day+ swing invalidation levels.' },
  });
  assert.equal(note.status, 200);

  const learning = await reqJson('/learning/courses', { token: studentToken });
  assert.equal(learning.status, 200);
  assert.ok(learning.data.courses.some((c) => c.course.id === paidCourse.id));

  // 7. Admin processes refund -> reverses enrolment & blocks paid video again
  const refundRes = await reqJson('/payments/refunds', {
    method: 'POST',
    token: adminToken,
    body: { paymentId: paymentRecordId, reason: 'Student requested 7-day refund test' },
  });
  assert.equal(refundRes.status, 201);
  assert.equal(refundRes.data.refund.status, 'PROCESSED');

  const blockedAfterRefund = await reqJson(`/lessons/${gatedLesson.id}/playback`, {
    token: studentToken,
  });
  assert.equal(blockedAfterRefund.status, 403);
  assert.equal(blockedAfterRefund.data.error.code, 'ENROLMENT_REQUIRED');
});
