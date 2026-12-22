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

test('Studio role-tailored analytics, CourseBatch CRUD, and student progress roster', async (t) => {
  await prisma.$queryRaw`SELECT 1`;

  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });

  const [studentLogin, qualityLogin, educatorLogin, adminLogin] = await Promise.all([
    reqJson('/auth/login', {
      method: 'POST',
      body: { email: 'student@practicedesk.in', password: 'DeskPass123!' },
    }),
    reqJson('/auth/login', {
      method: 'POST',
      body: { email: 'quality@practicedesk.in', password: 'DeskPass123!' },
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

  assert.equal(studentLogin.status, 200);
  assert.equal(qualityLogin.status, 200);
  assert.equal(educatorLogin.status, 200);
  assert.equal(adminLogin.status, 200);

  const studentToken = studentLogin.data.accessToken;
  const qualityToken = qualityLogin.data.accessToken;
  const educatorToken = educatorLogin.data.accessToken;
  const adminToken = adminLogin.data.accessToken;

  // 1. Role scoping on GET /studio/overview
  const stOv = await reqJson('/studio/overview', { token: studentToken });
  assert.equal(stOv.status, 200);
  assert.equal(stOv.data.educatorOverview, null);
  assert.equal(stOv.data.qualityOverview, null);
  assert.equal(stOv.data.adminOverview, null);

  const quOv = await reqJson('/studio/overview', { token: qualityToken });
  assert.equal(quOv.status, 200);
  assert.ok(quOv.data.qualityOverview);
  assert.equal(quOv.data.educatorOverview, null);
  assert.equal(quOv.data.adminOverview, null);

  const edOv = await reqJson('/studio/overview', { token: educatorToken });
  assert.equal(edOv.status, 200);
  assert.ok(edOv.data.educatorOverview);
  assert.equal(edOv.data.qualityOverview, null);
  assert.equal(edOv.data.adminOverview, null);
  assert.ok(edOv.data.educatorOverview.courses.length >= 2);

  const adOv = await reqJson('/studio/overview', { token: adminToken });
  assert.equal(adOv.status, 200);
  assert.ok(adOv.data.educatorOverview);
  assert.ok(adOv.data.qualityOverview);
  assert.ok(adOv.data.adminOverview);
  assert.ok(adOv.data.adminOverview.users.total >= 5);

  // 2. Role enforcement on /batches and /studio/students
  const stBatchForbidden = await reqJson('/batches', { token: studentToken });
  assert.equal(stBatchForbidden.status, 403);
  const stRosterForbidden = await reqJson('/studio/students', { token: studentToken });
  assert.equal(stRosterForbidden.status, 403);

  // 3. Create a batch on Meera's free course, enrol student, assign batch, verify metrics
  const freeCourse = edOv.data.educatorOverview.courses.find(
    (c) => c.slug === 'reading-nse-candlesticks-free'
  );
  assert.ok(freeCourse, 'Expected Meera to own reading-nse-candlesticks-free');

  const enrolFree = await reqJson('/enrolments/free', {
    method: 'POST',
    token: studentToken,
    body: { courseId: freeCourse.id },
  });
  assert.ok([200, 201].includes(enrolFree.status));
  const enrolmentId = enrolFree.data.enrolment.id;

  const batchCode = `TEST-${Date.now().toString().slice(-6)}`;
  const createBatch = await reqJson('/batches', {
    method: 'POST',
    token: educatorToken,
    body: {
      courseId: freeCourse.id,
      name: 'Studio Analytics Test Batch',
      code: batchCode,
      startDate: new Date(Date.now() + 86400000).toISOString(),
      maxStudents: 25,
      scheduleNote: 'Wed 19:00 IST live review',
      status: 'ACTIVE',
    },
  });
  assert.equal(createBatch.status, 201);
  const createdBatchId = createBatch.data.batch.id;

  const assignRes = await reqJson(`/batches/${createdBatchId}/enrolments`, {
    method: 'POST',
    token: educatorToken,
    body: { enrolmentId },
  });
  assert.equal(assignRes.status, 200);
  assert.equal(assignRes.data.enrolment.batchId, createdBatchId);

  const listBatchesRes = await reqJson(`/batches?courseId=${freeCourse.id}`, {
    token: educatorToken,
  });
  assert.equal(listBatchesRes.status, 200);
  const matchedBatch = listBatchesRes.data.batches.find((b) => b.id === createdBatchId);
  assert.ok(matchedBatch);
  assert.ok(matchedBatch.enrolledCount >= 1);

  const rosterRes = await reqJson(`/studio/students?batchId=${createdBatchId}`, {
    token: educatorToken,
  });
  assert.equal(rosterRes.status, 200);
  assert.ok(rosterRes.data.students.some((s) => s.enrolmentId === enrolmentId));

  // Archive test batch so database stays tidy
  const patchRes = await reqJson(`/batches/${createdBatchId}`, {
    method: 'PATCH',
    token: educatorToken,
    body: { status: 'ARCHIVED' },
  });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.data.batch.status, 'ARCHIVED');
});
