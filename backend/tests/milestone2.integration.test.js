import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { prisma } from '../config/db.js';
import { createApp } from '../app.js';
import { isHistoricalDataCompliant } from '../config/constants.js';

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

test('Milestone 2 end-to-end flow: catalogue, 30d+ demo chart, builder, YouTube rule, and QM publishing', async (t) => {
  await prisma.$queryRaw`SELECT 1`;
  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;

  let createdCourseId = null;

  t.after(async () => {
    if (createdCourseId) {
      await prisma.course.delete({ where: { id: createdCourseId } }).catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });

  // 1. Public home exercise obeys 30-day rule and checks answers on server
  const home = await reqJson('/public/home-exercise');
  assert.equal(home.status, 200);
  assert.ok(home.data.exercise.candles.length >= 20);
  assert.equal(isHistoricalDataCompliant(home.data.exercise.candleEndAt), true);
  assert.equal(home.data.exercise.correctOption, undefined);

  const check = await reqJson('/public/home-exercise/check', {
    method: 'POST',
    body: {
      exerciseId: home.data.exercise.id,
      selectedOption: 'uptrend_pullback_support_1788',
    },
  });
  assert.equal(check.status, 200);
  assert.equal(check.data.isCorrect, true);

  // 2. Official 8-module Practical Equity Trading programme is published
  const officialDetail = await reqJson('/courses/practical-equity-trading');
  assert.equal(officialDetail.status, 200);
  assert.equal(officialDetail.data.course.isOfficial, true);
  assert.equal(officialDetail.data.course.modules.length, 8);

  // 3. Catalogue filtering & search
  const freeOnly = await reqJson('/courses?maxPrice=0');
  assert.equal(freeOnly.status, 200);
  assert.ok(freeOnly.data.courses.every((c) => c.priceInr === 0));

  const searchRes = await reqJson('/search?q=Practical');
  assert.equal(searchRes.status, 200);
  assert.ok(searchRes.data.courses.some((c) => c.slug === 'practical-equity-trading'));

  // 4. Educator course builder flow
  const edLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'meera.kulkarni@practicedesk.in', password: 'DeskPass123!' },
  });
  assert.equal(edLogin.status, 200);
  const edToken = edLogin.data.accessToken;

  const cats = await reqJson('/categories');
  const categoryId = cats.data.categories[0].id;

  // Educator cannot create an official programme
  const forbiddenOfficial = await reqJson('/courses', {
    method: 'POST',
    token: edToken,
    body: {
      title: 'Attempted Official Course',
      description: 'Detailed educational curriculum covering risk management rules.',
      objectives: ['Learn risk management'],
      outcomes: ['Write a trading plan'],
      refundPolicyText: '7 day refund policy applies before 20% completion.',
      categoryId,
      isOfficial: true,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'RECORDED',
      priceInr: 1500,
    },
  });
  assert.equal(forbiddenOfficial.status, 403);

  // Create valid educator draft course
  const created = await reqJson('/courses', {
    method: 'POST',
    token: edToken,
    body: {
      title: `E2E Risk Workshop ${Date.now()}`,
      description: 'Structured workshop on position sizing, stop placement, and trade review.',
      objectives: ['Size trades using 1% capital risk'],
      outcomes: ['Complete two historical chart evaluations'],
      refundPolicyText: 'Full refund within 7 days before 20% completion.',
      categoryId,
      level: 'INTERMEDIATE',
      style: 'SWING',
      format: 'RECORDED',
      priceInr: 1999,
      estimatedHours: 5,
    },
  });
  assert.equal(created.status, 201);
  createdCourseId = created.data.course.id;
  const createdSlug = created.data.course.slug;

  // Cannot submit empty course
  const emptySubmit = await reqJson(`/courses/${createdCourseId}/submit`, {
    method: 'POST',
    token: edToken,
  });
  assert.equal(emptySubmit.status, 400);

  // Add module
  const mod1 = await reqJson(`/courses/${createdCourseId}/modules`, {
    method: 'POST',
    token: edToken,
    body: { title: 'Module 1: Invalidation levels' },
  });
  assert.equal(mod1.status, 201);
  const modId = mod1.data.module.id;

  // YouTube embed must be rejected on non-free paid lesson
  const badYoutube = await reqJson(`/courses/modules/${modId}/lessons`, {
    method: 'POST',
    token: edToken,
    body: {
      title: 'Gated YouTube attempt',
      isFreePreview: false,
      video: { provider: 'YOUTUBE', youtubeId: 'dQw4w9WgXcQ' },
    },
  });
  assert.equal(badYoutube.status, 400);
  assert.equal(badYoutube.data.error.code, 'YOUTUBE_ONLY_FOR_FREE');

  // Add valid free preview YouTube lesson + paid Backblaze B2 lesson
  const freeLesson = await reqJson(`/courses/modules/${modId}/lessons`, {
    method: 'POST',
    token: edToken,
    body: {
      title: 'Introduction to invalidation stops',
      durationSec: 420,
      isFreePreview: true,
      video: { provider: 'YOUTUBE', youtubeId: 'dQw4w9WgXcQ' },
    },
  });
  assert.equal(freeLesson.status, 201);

  const paidLesson = await reqJson(`/courses/modules/${modId}/lessons`, {
    method: 'POST',
    token: edToken,
    body: {
      title: 'ATR position sizing worksheet',
      durationSec: 780,
      isFreePreview: false,
      video: { provider: 'BACKBLAZE' },
    },
  });
  assert.equal(paidLesson.status, 201);

  // Submit for Quality Manager review
  const submitted = await reqJson(`/courses/${createdCourseId}/submit`, {
    method: 'POST',
    token: edToken,
  });
  assert.equal(submitted.status, 200);
  assert.equal(submitted.data.course.status, 'SUBMITTED');

  // Still hidden from public detail before publish
  const hiddenDetail = await reqJson(`/courses/${createdSlug}`);
  assert.equal(hiddenDetail.status, 404);

  // 5. Quality Manager requests changes -> educator resubmits -> QM publishes
  const qmLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'quality@practicedesk.in', password: 'DeskPass123!' },
  });
  const qmToken = qmLogin.data.accessToken;

  const reqChanges = await reqJson(`/quality/courses/${createdCourseId}/decision`, {
    method: 'POST',
    token: qmToken,
    body: { decision: 'CHANGES_REQUESTED', notes: 'Add prerequisites text.' },
  });
  assert.equal(reqChanges.status, 200);
  assert.equal(reqChanges.data.course.status, 'CHANGES_REQUESTED');

  const updated = await reqJson(`/courses/${createdCourseId}`, {
    method: 'PATCH',
    token: edToken,
    body: { prerequisitesText: 'Basic familiarity with daily candlesticks.' },
  });
  assert.equal(updated.status, 200);

  await reqJson(`/courses/${createdCourseId}/submit`, { method: 'POST', token: edToken });

  const published = await reqJson(`/quality/courses/${createdCourseId}/decision`, {
    method: 'POST',
    token: qmToken,
    body: { decision: 'PUBLISHED', notes: 'Approved for public catalogue.' },
  });
  assert.equal(published.status, 200);
  assert.equal(published.data.course.status, 'PUBLISHED');

  // Now visible publicly
  const publicDetail = await reqJson(`/courses/${createdSlug}`);
  assert.equal(publicDetail.status, 200);
  assert.equal(publicDetail.data.course.modules[0].lessons.length, 2);
});
