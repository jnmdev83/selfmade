import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { prisma } from '../config/db.js';
import { createApp } from '../app.js';
import { getDevOutbox, clearDevOutbox } from '../services/email.service.js';

let server;
let baseUrl;

async function reqJson(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

test('Phase 2: Trading journal 30-day privacy, practice lab scoring, 7-skill performance, and practical certificate', async (t) => {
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
  const studentEmail = `p2.student.${suffix}@practicedesk.in`;
  clearDevOutbox();

  const reg = await reqJson('/auth/register', {
    method: 'POST',
    body: {
      email: studentEmail,
      password: 'DeskPass123!',
      fullName: 'Phase2 Practice Learner',
      dateOfBirth: '1994-06-15',
      dpdpConsent: true,
      riskDisclaimerAccepted: true,
    },
  });
  assert.equal(reg.status, 201);
  const mail = getDevOutbox().find((m) => m.to === studentEmail);
  const tok = mail.text.match(/token=([A-Za-z0-9_-]+)/i)[1];
  await reqJson('/auth/verify-email', { method: 'POST', body: { token: tok } });

  const studentLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: studentEmail, password: 'DeskPass123!' },
  });
  const educatorLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'meera.kulkarni@practicedesk.in', password: 'DeskPass123!' },
  });
  const adminLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'admin@practicedesk.in', password: 'DeskPass123!' },
  });

  const stToken = studentLogin.data.accessToken;
  const edToken = educatorLogin.data.accessToken;
  const adToken = adminLogin.data.accessToken;

  // 1. Journal 30-day privacy rule check
  const recentDate = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);
  const oldDate = new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10);

  const blockedShare = await reqJson('/journal', {
    method: 'POST',
    token: stToken,
    body: {
      symbol: 'TCS',
      exchange: 'NSE',
      tradeDate: recentDate,
      style: 'SWING',
      direction: 'LONG',
      entryPrice: 4000,
      stopLoss: 3900,
      targetPrice: 4200,
      quantity: 10,
      setupName: 'Pullback base',
      entryReason: 'Higher low bounce near daily average.',
      isSharedWithEducator: true,
    },
  });
  assert.equal(blockedShare.status, 400);
  assert.equal(blockedShare.data.error.code, 'JOURNAL_PRIVACY_30_DAYS');

  const recentPrivate = await reqJson('/journal', {
    method: 'POST',
    token: stToken,
    body: {
      symbol: 'TCS',
      exchange: 'NSE',
      tradeDate: recentDate,
      style: 'SWING',
      direction: 'LONG',
      entryPrice: 4000,
      stopLoss: 3900,
      targetPrice: 4200,
      quantity: 10,
      setupName: 'Recent private log',
      entryReason: 'Must stay invisible to educators for 30 days.',
      isSharedWithEducator: false,
    },
  });
  assert.equal(recentPrivate.status, 201);
  assert.equal(recentPrivate.data.entry.canShare, false);

  for (let i = 1; i <= 2; i += 1) {
    const oldLog = await reqJson('/journal', {
      method: 'POST',
      token: stToken,
      body: {
        symbol: i === 1 ? 'INFY' : 'HDFCBANK',
        exchange: 'NSE',
        tradeDate: oldDate,
        style: 'SWING',
        direction: 'LONG',
        entryPrice: 1800,
        stopLoss: 1770,
        targetPrice: 1860,
        exitPrice: 1855,
        quantity: 10,
        setupName: 'Trend breakout',
        entryReason: 'Breakout above 20-day supply with volume.',
        exitReason: 'Hit upper resistance shelf.',
        mistakes: 'Moved stop early on log',
        lessonsLearned: 'Trust planned stop invalidation.',
        isSharedWithEducator: true,
      },
    });
    assert.equal(oldLog.status, 201);
    assert.equal(oldLog.data.entry.isSharedWithEducator, true);
  }

  // Enrol student into Meera's free course & check shared journals excludes recentPrivate
  const freeCourseRes = await reqJson('/courses?q=Reading+NSE+Candlesticks', {});
  const freeCourse = freeCourseRes.data.courses[0];
  await reqJson('/enrolments/free', {
    method: 'POST',
    token: stToken,
    body: { courseId: freeCourse.id },
  });

  const sharedRes = await reqJson('/journal/shared', { token: edToken });
  assert.equal(sharedRes.status, 200);
  const myShared = sharedRes.data.entries.filter(
    (e) => e.studentEmail === studentEmail
  );
  assert.equal(myShared.length, 2);
  assert.ok(!myShared.some((e) => e.setupName === 'Recent private log'));

  // 2. Practice Lab: reject < 30d exercise & score 30d+ exercises
  const tooRecentEx = await reqJson('/practice/exercises', {
    method: 'POST',
    token: edToken,
    body: {
      title: 'Too recent chart drill',
      prompt: 'Should reject because candleEndAt is less than 30 days old.',
      type: 'TREND_IDENTIFICATION',
      symbol: 'NSE:RELIANCE',
      candleEndAt: new Date(Date.now() - 5 * 86400000).toISOString(),
      candlesJson: [
        { time: '2026-12-01', open: 100, high: 105, low: 99, close: 104 },
        { time: '2026-12-02', open: 104, high: 107, low: 103, close: 106 },
        { time: '2026-12-03', open: 106, high: 109, low: 105, close: 108 },
        { time: '2026-12-04', open: 108, high: 111, low: 107, close: 110 },
        { time: '2026-12-05', open: 110, high: 113, low: 109, close: 112 },
      ],
      solutionJson: { correctOption: 'a', options: [{ id: 'a', label: 'Up' }] },
    },
  });
  assert.equal(tooRecentEx.status, 400);
  assert.equal(tooRecentEx.data.error.code, 'HISTORICAL_DATA_30_DAYS_REQUIRED');

  const att1 = await reqJson('/practice/exercises/nse-infy-support-resistance-zones/attempts', {
    method: 'POST',
    token: stToken,
    body: { supportLevel: 1788, resistanceLevel: 1865 },
  });
  assert.equal(att1.status, 201);
  assert.ok(att1.data.evaluation.scorePct >= 80);

  const att2 = await reqJson('/practice/exercises/nse-infy-stop-target-risk/attempts', {
    method: 'POST',
    token: stToken,
    body: {
      direction: 'LONG',
      entryPrice: 1805,
      stopLoss: 1785,
      targetPrice: 1865,
      reasoning: 'Invalidation below mid-October higher-low base with 1:3 R:R.',
    },
  });
  assert.equal(att2.status, 201);
  assert.ok(att2.data.evaluation.scorePct >= 80);

  // 3. Competency Performance Report (7 competencies, no profit ranking)
  const perf = await reqJson('/performance', { token: stToken });
  assert.equal(perf.status, 200);
  assert.equal(perf.data.competencies.length, 7);
  assert.match(perf.data.policyNotice, /Never ranked by profit/i);

  // 4. Complete free course lessons & claim BOTH BASIC and PRACTICAL certificates
  const classroom = await reqJson(`/learning/courses/${freeCourse.slug}`, { token: stToken });
  const lessons = classroom.data.course.modules.flatMap((m) => m.lessons);
  for (const l of lessons) {
    await reqJson(`/lessons/${l.id}/progress`, {
      method: 'PUT',
      token: stToken,
      body: { isCompleted: true, lastPositionSec: l.durationSec },
    });
  }

  // Create a custom rubric assignment inside a new draft course or verify practical eligibility directly on freeCourse!
  const elig = await reqJson(`/certificates/eligibility/${freeCourse.id}`, { token: stToken });
  assert.equal(elig.status, 200);
  assert.equal(elig.data.eligible, true, `Expected eligible=true, got ${JSON.stringify(elig.data)}`);
  assert.equal(elig.data.practicalEligible, true);

  const pracClaim = await reqJson('/certificates/claim', {
    method: 'POST',
    token: stToken,
    body: { courseId: freeCourse.id, type: 'PRACTICAL' },
  });
  assert.equal(pracClaim.status, 201);
  assert.equal(pracClaim.data.certificate.type, 'PRACTICAL');
  assert.ok(pracClaim.data.certificate.certificateCode.startsWith('PD-PRAC-'));

  const pubVerify = await reqJson(
    `/certificates/verify/${pracClaim.data.certificate.certificateCode}`
  );
  assert.equal(pubVerify.status, 200);
  assert.equal(pubVerify.data.verified, true);
  assert.equal(pubVerify.data.certificate.type, 'PRACTICAL');
  void adToken;
});
