import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { prisma } from '../config/db.js';
import { createApp } from '../app.js';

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

test('CMS parity: course settings, custom rubric, chart drills CRUD, and review moderation', async (t) => {
  await prisma.$queryRaw`SELECT 1`;

  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;

  let createdCourseId = null;

  t.after(async () => {
    if (createdCourseId) {
      await prisma.exercise.deleteMany({ where: { courseId: createdCourseId } }).catch(() => {});
      await prisma.course.delete({ where: { id: createdCourseId } }).catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });

  const adminLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'admin@practicedesk.in', password: 'DeskPass123!' },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.accessToken;

  const edLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'meera.kulkarni@practicedesk.in', password: 'DeskPass123!' },
  });
  assert.equal(edLogin.status, 200);
  const edToken = edLogin.data.accessToken;

  const catRes = await reqJson('/categories');
  assert.equal(catRes.status, 200);
  const categoryId = catRes.data.categories[0].id;

  const pubRes = await reqJson('/courses?limit=5');
  const existingCourseId = pubRes.data.courses[0].id;

  // 1. Educator creates a draft course, updates all newly exposed settings + custom rubric + prerequisites
  const createdRes = await reqJson('/courses', {
    method: 'POST',
    token: edToken,
    body: {
      title: `CMS Parity Programme ${Date.now()}`,
      subtitle: 'Custom CMS settings verification',
      description: 'Verification description covering structured Indian market study rules.',
      objectives: ['Read historical price levels clearly'],
      outcomes: ['Document risk-capped setups'],
      refundPolicyText: '7-day refund policy under 25% video completion.',
      categoryId,
      level: 'INTERMEDIATE',
      style: 'SWING',
      format: 'HYBRID',
      language: 'English',
      priceInr: 1499,
      estimatedHours: 4,
    },
  });
  assert.equal(createdRes.status, 201);
  const courseId = createdRes.data.course.id;
  createdCourseId = courseId;
  const courseSlug = createdRes.data.course.slug;

  const customRubric = [
    { key: 'structure', label: 'Trend & Market Structure', maxMarks: 30 },
    { key: 'entry', label: 'Setup Trigger Quality', maxMarks: 30 },
    { key: 'risk', label: 'Invalidation & 1% Risk', maxMarks: 40 },
  ];

  // Educator cannot flip isOfficial
  const forbiddenOfficial = await reqJson(`/courses/${courseId}`, {
    method: 'PATCH',
    token: edToken,
    body: { isOfficial: true },
  });
  assert.equal(forbiddenOfficial.status, 403);

  const patchRes = await reqJson(`/courses/${courseId}`, {
    method: 'PATCH',
    token: edToken,
    body: {
      language: 'Hindi',
      prerequisitesText: 'Basic candle anatomy required.',
      eligibilityText: '18+ learners with DPDP consent.',
      chartComplianceText: 'NSE daily series >= 30 days',
      certificateText: 'Verified Swing Completion Record',
      accessPeriodDays: 180,
      maxStudents: 250,
      rubricCriteria: customRubric,
    },
  });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.data.course.language, 'Hindi');
  assert.equal(patchRes.data.course.prerequisitesText, 'Basic candle anatomy required.');
  assert.equal(patchRes.data.course.eligibilityText, '18+ learners with DPDP consent.');
  assert.equal(patchRes.data.course.chartComplianceText, 'NSE daily series >= 30 days');
  assert.equal(patchRes.data.course.certificateText, 'Verified Swing Completion Record');
  assert.equal(patchRes.data.course.accessPeriodDays, 180);
  assert.equal(patchRes.data.course.maxStudents, 250);
  assert.equal(patchRes.data.course.rubricCriteriaJson.length, 3);

  const preqRes = await reqJson(`/courses/${courseId}/prerequisites`, {
    method: 'PUT',
    token: edToken,
    body: { prerequisiteCourseIds: [existingCourseId] },
  });
  assert.equal(preqRes.status, 200);

  // Assignment created without explicit criteria inherits course's custom rubric
  const asgRes = await reqJson(`/assessments/courses/${courseId}/assignments`, {
    method: 'POST',
    token: edToken,
    body: {
      title: 'Swing Invalidation Desk Exercise',
      format: 'CHART_ANALYSIS',
      instructions: 'Identify higher low support and document your stop-loss invalidation zone.',
    },
  });
  assert.equal(asgRes.status, 201);
  assert.equal(asgRes.data.assignment.rubric.criteria.length, 3);
  assert.equal(asgRes.data.assignment.maxMarks, 100);

  // 2. Chart drills CRUD in CMS (create -> manage list -> edit -> delete)
  const sampleCandles = [
    { time: '2026-10-01', open: 100, high: 104, low: 99, close: 103 },
    { time: '2026-10-02', open: 103, high: 106, low: 102, close: 105 },
    { time: '2026-10-05', open: 105, high: 108, low: 104, close: 107 },
    { time: '2026-10-06', open: 107, high: 110, low: 106, close: 109 },
    { time: '2026-10-07', open: 109, high: 112, low: 108, close: 111 },
  ];

  // Recent date violates 30-day rule
  const recentDrill = await reqJson('/practice/exercises', {
    method: 'POST',
    token: edToken,
    body: {
      courseId,
      title: 'Recent Drill Should Fail',
      prompt: 'Must fail because candleEndAt is less than 30 days ago.',
      type: 'SUPPORT_RESISTANCE',
      symbol: 'NSE:INFY',
      exchange: 'NSE',
      timeframe: '1D',
      candleEndAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      candlesJson: sampleCandles,
      solutionJson: { expectedSupport: 100, expectedResistance: 112 },
    },
  });
  assert.equal(recentDrill.status, 400);

  const createdDrill = await reqJson('/practice/exercises', {
    method: 'POST',
    token: edToken,
    body: {
      courseId,
      title: 'CMS Author Chart Drill',
      prompt: 'Identify key higher low demand zone and breakout resistance level.',
      type: 'SUPPORT_RESISTANCE',
      symbol: 'NSE:INFY',
      exchange: 'NSE',
      timeframe: '1D',
      candleEndAt: '2026-10-07T00:00:00.000Z',
      candlesJson: sampleCandles,
      solutionJson: { expectedSupport: 100, expectedResistance: 112, tolerancePct: 2 },
    },
  });
  assert.equal(createdDrill.status, 201);
  const drillId = createdDrill.data.exercise.id;

  const manageDrills = await reqJson(`/practice/courses/${courseId}/manage`, { token: edToken });
  assert.equal(manageDrills.status, 200);
  assert.equal(manageDrills.data.exercises.length, 1);

  const patchDrill = await reqJson(`/practice/exercises/${drillId}`, {
    method: 'PATCH',
    token: edToken,
    body: { title: 'Updated CMS Chart Drill', symbol: 'NSE:TCS' },
  });
  assert.equal(patchDrill.status, 200);
  assert.equal(patchDrill.data.exercise.title, 'Updated CMS Chart Drill');
  assert.equal(patchDrill.data.exercise.symbol, 'NSE:TCS');

  // 3. Submit module/lesson, publish as Admin, toggle isOfficial as Admin, verify public GET
  const modRes = await reqJson(`/courses/${courseId}/modules`, {
    method: 'POST',
    token: edToken,
    body: { title: 'Module 1' },
  });
  assert.equal(modRes.status, 201);
  const lesRes = await reqJson(`/courses/modules/${modRes.data.module.id}/lessons`, {
    method: 'POST',
    token: edToken,
    body: {
      title: 'Lesson 1 Preview',
      isFreePreview: true,
      video: { provider: 'YOUTUBE', youtubeId: 'dQw4w9WgXcQ' },
    },
  });
  assert.equal(lesRes.status, 201);

  const subRes = await reqJson(`/courses/${courseId}/submit`, { method: 'POST', token: edToken });
  assert.equal(subRes.status, 200);
  const pubCourseRes = await reqJson(`/quality/courses/${courseId}/decision`, {
    method: 'POST',
    token: adminToken,
    body: { decision: 'PUBLISHED', notes: 'Approved for CMS parity test' },
  });
  assert.equal(pubCourseRes.status, 200);

  const adminOfficialRes = await reqJson(`/courses/${courseId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { isOfficial: true },
  });
  assert.equal(adminOfficialRes.status, 200);
  assert.equal(adminOfficialRes.data.course.isOfficial, true);

  const publicDetail = await reqJson(`/courses/${courseSlug}`);
  assert.equal(publicDetail.status, 200);
  assert.equal(publicDetail.data.course.isOfficial, true);
  assert.equal(publicDetail.data.course.language, 'Hindi');
  assert.equal(publicDetail.data.course.eligibilityText, '18+ learners with DPDP consent.');
  assert.equal(publicDetail.data.course.chartComplianceText, 'NSE daily series >= 30 days');
  assert.equal(publicDetail.data.course.certificateText, 'Verified Swing Completion Record');
  assert.equal(publicDetail.data.course.rubricCriteria.length, 3);
  assert.equal(publicDetail.data.course.prerequisites.length, 1);
  assert.equal(publicDetail.data.course.exercises.length, 1);

  // Delete drill and confirm count drops to 0
  const delDrill = await reqJson(`/practice/exercises/${drillId}`, {
    method: 'DELETE',
    token: edToken,
  });
  assert.equal(delDrill.status, 200);

  const afterDelDetail = await reqJson(`/courses/${courseSlug}`);
  assert.equal(afterDelDetail.status, 200);
  assert.equal(afterDelDetail.data.course.exercises.length, 0);

  // 4. Reviews moderation manage + visibility toggle on existing seeded course
  const revManage = await reqJson(`/reviews/courses/${existingCourseId}/manage`, {
    token: adminToken,
  });
  assert.equal(revManage.status, 200);
  if (revManage.data.reviews.length > 0) {
    const targetRev = revManage.data.reviews[0];
    const hideRes = await reqJson(`/reviews/${targetRev.id}/visibility`, {
      method: 'PATCH',
      token: adminToken,
      body: { isHidden: !targetRev.isHidden },
    });
    assert.equal(hideRes.status, 200);
    // Restore original visibility cleanly
    const restoreRes = await reqJson(`/reviews/${targetRev.id}/visibility`, {
      method: 'PATCH',
      token: adminToken,
      body: { isHidden: targetRev.isHidden },
    });
    assert.equal(restoreRes.status, 200);
  }
});
