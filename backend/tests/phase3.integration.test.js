import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { prisma } from '../config/db.js';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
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

test('Phase 3: Educator revenue & payouts, verified reviews, community Q&A moderation, and mentorship', async (t) => {
  await prisma.$queryRaw`SELECT 1`;

  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });

  const suffix = Date.now();
  const studentEmail = `p3.student.${suffix}@practicedesk.in`;
  clearDevOutbox();

  const reg = await reqJson('/auth/register', {
    method: 'POST',
    body: {
      email: studentEmail,
      password: 'DeskPass123!',
      fullName: 'Phase3 Marketplace Learner',
      dateOfBirth: '1993-03-11',
      dpdpConsent: true,
      riskDisclaimerAccepted: true,
    },
  });
  assert.equal(reg.status, 201);
  const mail = getDevOutbox().find((m) => m.to === studentEmail);
  const tok = mail.text.match(/token=([A-Za-z0-9_-]+)/i)[1];
  await reqJson('/auth/verify-email', { method: 'POST', body: { token: tok } });

  const [studentLogin, educatorLogin, adminLogin] = await Promise.all([
    reqJson('/auth/login', {
      method: 'POST',
      body: { email: studentEmail, password: 'DeskPass123!' },
    }),
    reqJson('/auth/login', {
      method: 'POST',
      body: { email: 'meera.kulkarni@practicedesk.in', password: 'DeskPass123!' },
    }),
    reqJson('/auth/login', {
      method: 'POST',
      body: { email: 'admin@practicedesk.in', password: 'DeskPass123!' },
    }),
  ]);

  const stToken = studentLogin.data.accessToken;
  const edToken = educatorLogin.data.accessToken;
  const adToken = adminLogin.data.accessToken;

  // 1. Admin configures platform fee & educator purchases paid course
  const ratesRes = await reqJson('/revenue/admin/settings', {
    method: 'PUT',
    token: adToken,
    body: { platformFeePct: 20, gstPct: 18, tdsPct: 1 },
  });
  assert.equal(ratesRes.status, 200);

  const swingRes = await reqJson('/courses/swing-structure-volume-action');
  assert.equal(swingRes.status, 200);
  const paidCourse = swingRes.data.course;

  // Unenrolled user cannot post review or discussion
  const blockedReview = await reqJson(`/reviews/courses/${paidCourse.id}`, {
    method: 'POST',
    token: stToken,
    body: { rating: 5, comment: 'Trying to review before enrolment.' },
  });
  assert.equal(blockedReview.status, 403);

  const orderRes = await reqJson('/payments/orders', {
    method: 'POST',
    token: stToken,
    body: { courseId: paidCourse.id },
  });
  assert.equal(orderRes.status, 201);

  const rzpPaymentId = `pay_p3_${suffix}`;
  const webhookSecret = env.razorpayWebhookSecret || env.jwtRefreshSecret;
  const webhookPayload = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: rzpPaymentId,
          order_id: orderRes.data.order.razorpayOrderId,
          amount: orderRes.data.order.amountPaise,
          method: 'upi',
        },
      },
    },
  });
  const whRes = await reqJson('/payments/webhooks/razorpay', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': signHmac(webhookPayload, webhookSecret),
      'x-razorpay-event-id': `evt_p3_${suffix}`,
    },
    body: JSON.parse(webhookPayload),
  });
  assert.equal(whRes.status, 200);

  const edRev = await reqJson('/revenue/educator/overview', { token: edToken });
  assert.equal(edRev.status, 200);
  assert.ok(edRev.data.summary.pendingPayoutInr > 0);

  const admRev = await reqJson('/revenue/admin/summary', { token: adToken });
  assert.equal(admRev.status, 200);
  const meeraPending = admRev.data.pendingByEducator.find(
    (e) => e.educatorEmail === 'meera.kulkarni@practicedesk.in'
  );
  assert.ok(meeraPending && meeraPending.unpaidInr > 0);

  const settleRes = await reqJson('/revenue/admin/payouts', {
    method: 'POST',
    token: adToken,
    body: { educatorId: meeraPending.educatorId, notes: 'Phase 3 integration payout' },
  });
  assert.equal(settleRes.status, 201);
  assert.ok(settleRes.data.payout.referenceNumber.startsWith('PD-PAY-'));

  // 2. Reviews: stock-tip block + valid verified review
  const tipReview = await reqJson(`/reviews/courses/${paidCourse.id}`, {
    method: 'POST',
    token: stToken,
    body: { rating: 5, comment: 'Guaranteed 100% profit multibagger tip inside!' },
  });
  assert.equal(tipReview.status, 400);

  const goodReview = await reqJson(`/reviews/courses/${paidCourse.id}`, {
    method: 'POST',
    token: stToken,
    body: {
      rating: 5,
      comment: 'Structured explanation of ATR stop placement and accumulation bases.',
    },
  });
  assert.equal(goodReview.status, 201);

  const revList = await reqJson(`/reviews/courses/${paidCourse.id}`);
  assert.equal(revList.status, 200);
  assert.ok(revList.data.ratingCount >= 1);

  // 3. Community Q&A: stock-tip block, post, reply, like, report, Admin hide
  const tipDisc = await reqJson(`/community/courses/${paidCourse.id}/discussions`, {
    method: 'POST',
    token: stToken,
    body: {
      title: 'Sure shot intraday call',
      body: 'Buy now at 1500 for guaranteed profit tomorrow morning.',
    },
  });
  assert.equal(tipDisc.status, 400);
  assert.equal(tipDisc.data.error.code, 'STOCK_TIPS_PROHIBITED');

  const discRes = await reqJson(`/community/courses/${paidCourse.id}/discussions`, {
    method: 'POST',
    token: stToken,
    body: {
      title: 'ATR stop multiplier on mid-cap swing pullbacks',
      body: 'When daily volume contracts on day 3, should we anchor 1.5x ATR below swing low?',
    },
  });
  assert.equal(discRes.status, 201);
  const discId = discRes.data.discussion.id;

  const replyRes = await reqJson(`/community/discussions/${discId}/replies`, {
    method: 'POST',
    token: edToken,
    body: { body: 'Yes, anchor 1.5x ATR below the swing base and keep risk <= 1%.' },
  });
  assert.equal(replyRes.status, 201);

  const modDisc = await reqJson(`/community/discussions/${discId}/moderate`, {
    method: 'PATCH',
    token: edToken,
    body: { isResolved: true, acceptedReplyId: replyRes.data.reply.id },
  });
  assert.equal(modDisc.status, 200);
  assert.equal(modDisc.data.discussion.isResolved, true);

  const repRes = await reqJson('/community/reports', {
    method: 'POST',
    token: stToken,
    body: {
      targetType: 'DISCUSSION',
      targetId: discId,
      reason: 'Testing moderation report resolution',
    },
  });
  assert.equal(repRes.status, 201);

  const resolveRep = await reqJson(`/community/reports/${repRes.data.report.id}`, {
    method: 'PATCH',
    token: adToken,
    body: { status: 'RESOLVED', hideTarget: true, resolution: 'Handled in moderation test' },
  });
  assert.equal(resolveRep.status, 200);
  assert.equal(resolveRep.data.report.status, 'RESOLVED');

  // 4. Mentorship 1:1 availability slot, booking capacity, and personalized learning plan
  const slotRes = await reqJson('/mentorship/slots', {
    method: 'POST',
    token: edToken,
    body: {
      title: `P3 1:1 Review ${suffix}`,
      mode: 'ONE_TO_ONE',
      startsAt: new Date(Date.now() + 72 * 3600000).toISOString(),
      durationMin: 45,
      feeInr: 0,
      meetingUrl: 'https://meet.google.com/p3-mentor-test',
    },
  });
  assert.equal(slotRes.status, 201);
  const slotId = slotRes.data.slot.id;

  const bookRes = await reqJson(`/mentorship/slots/${slotId}/book`, {
    method: 'POST',
    token: stToken,
    body: { goalNote: 'Audit my 30d+ swing entries and ATR stop discipline.' },
  });
  assert.equal(bookRes.status, 201);
  const bookingId = bookRes.data.booking.id;

  // Admin tries booking the already-full 1:1 slot -> 409 SLOT_FULL
  const fullRes = await reqJson(`/mentorship/slots/${slotId}/book`, {
    method: 'POST',
    token: adToken,
    body: { goalNote: 'Waitlist attempt' },
  });
  assert.equal(fullRes.status, 409);

  const planRes = await reqJson(`/mentorship/bookings/${bookingId}`, {
    method: 'PATCH',
    token: edToken,
    body: {
      status: 'COMPLETED',
      learningPlanText: 'Complete 3 weekly swing structure drills and maintain 1:2 R:R logbook.',
    },
  });
  assert.equal(planRes.status, 200);
  assert.equal(planRes.data.booking.status, 'COMPLETED');

  const stMentor = await reqJson('/mentorship/my', { token: stToken });
  assert.equal(stMentor.status, 200);
  const matched = stMentor.data.bookings.find((b) => b.id === bookingId);
  assert.ok(matched && matched.learningPlanText.includes('1:2 R:R'));
});
