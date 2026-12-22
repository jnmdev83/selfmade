import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import { prisma } from '../config/db.js';
import { createApp } from '../app.js';
import { resolveSafeLocalPath } from '../services/storage.service.js';

let server;
let serverOrigin;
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

test('Backblaze B2 video upload, completion verification, access gating, and Range streaming', async (t) => {
  await prisma.$queryRaw`SELECT 1`;

  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  serverOrigin = `http://127.0.0.1:${port}`;
  baseUrl = `${serverOrigin}/api/v1`;

  let createdCourseId = null;
  let uploadedKey = null;

  t.after(async () => {
    if (uploadedKey) {
      await fs.rm(resolveSafeLocalPath(uploadedKey), { force: true }).catch(() => {});
    }
    if (createdCourseId) {
      await prisma.course.delete({ where: { id: createdCourseId } }).catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });

  const edLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'meera.kulkarni@practicedesk.in', password: 'DeskPass123!' },
  });
  assert.equal(edLogin.status, 200);
  const edToken = edLogin.data.accessToken;

  const studentLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'student@practicedesk.in', password: 'DeskPass123!' },
  });
  assert.equal(studentLogin.status, 200);
  const studentToken = studentLogin.data.accessToken;

  // 1. B2 status endpoint: requires EDUCATOR/ADMIN role
  const unauthStatus = await reqJson('/video/b2/status');
  assert.equal(unauthStatus.status, 401);

  const studentStatus = await reqJson('/video/b2/status', { token: studentToken });
  assert.equal(studentStatus.status, 403);

  const edStatus = await reqJson('/video/b2/status', { token: edToken });
  assert.equal(edStatus.status, 200);
  assert.equal(edStatus.data.provider, 'BACKBLAZE');
  assert.equal(typeof edStatus.data.configured, 'boolean');

  // 2. Educator creates a paid draft course with module and BACKBLAZE lesson
  const catRes = await reqJson('/categories');
  assert.equal(catRes.status, 200);
  const categoryId = catRes.data.categories[0].id;

  const courseRes = await reqJson('/courses', {
    method: 'POST',
    token: edToken,
    body: {
      title: `Backblaze Video Test ${Date.now()}`,
      subtitle: 'Integration test for Backblaze B2 video upload and signed playback',
      description:
        'Testing direct presigned Backblaze B2 video uploads, readiness verification, and enrolment-gated streaming.',
      categoryId,
      level: 'INTERMEDIATE',
      style: 'SWING',
      format: 'RECORDED',
      priceInr: 1999,
      objectives: ['Verify Backblaze B2 upload lifecycle and playback security'],
      outcomes: ['Signed playback only for enrolled learners and authors'],
      refundPolicyText: '7-day refund policy under 25% video completion.',
      language: 'English',
      estimatedHours: 2,
    },
  });
  assert.equal(courseRes.status, 201, JSON.stringify(courseRes.data));
  createdCourseId = courseRes.data.course.id;

  const modRes = await reqJson(`/courses/${createdCourseId}/modules`, {
    method: 'POST',
    token: edToken,
    body: { title: 'Module 1: Backblaze Video Delivery' },
  });
  assert.equal(modRes.status, 201);
  const modId = modRes.data.module.id;

  const lessonRes = await reqJson(`/courses/modules/${modId}/lessons`, {
    method: 'POST',
    token: edToken,
    body: {
      title: 'Lesson 1: Paid Backblaze B2 Stream',
      durationSec: 120,
      isFreePreview: false,
      video: { provider: 'BACKBLAZE' },
    },
  });
  assert.equal(lessonRes.status, 201);
  const lessonId = lessonRes.data.lesson.id;
  assert.equal(lessonRes.data.lesson.video.provider, 'BACKBLAZE');
  assert.equal(lessonRes.data.lesson.video.uploadStatus, 'PENDING_UPLOAD');

  // 3. Request upload URL & upload sample MP4 bytes
  const sampleBytes = Buffer.from('00000018ftypmp4200000000mp42isomBACKBLAZE_TEST_PAYLOAD');
  const initRes = await reqJson('/video/b2/upload-url', {
    method: 'POST',
    token: edToken,
    body: {
      lessonId,
      fileName: 'chart-walkthrough.mp4',
      mimeType: 'video/mp4',
      sizeBytes: sampleBytes.length,
    },
  });
  assert.equal(initRes.status, 200);
  uploadedKey = initRes.data.objectKey;
  assert.ok(uploadedKey.includes(`videos/${createdCourseId}/${lessonId}/`));

  const uploadTarget =
    initRes.data.mode === 'local'
      ? initRes.data.uploadUrl.replace(/^https?:\/\/[^/]+/, serverOrigin)
      : initRes.data.uploadUrl;

  const putRes = await fetch(uploadTarget, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/mp4' },
    body: sampleBytes,
  });
  assert.equal(putRes.ok, true);

  const completeRes = await reqJson('/video/b2/complete', {
    method: 'POST',
    token: edToken,
    body: {
      lessonId,
      objectKey: uploadedKey,
      durationSec: 345,
      isLocalFallback: initRes.data.mode === 'local',
    },
  });
  assert.equal(completeRes.status, 200);
  assert.equal(completeRes.data.video.provider, 'BACKBLAZE');
  assert.equal(completeRes.data.video.uploadStatus, 'READY');
  assert.equal(completeRes.data.video.durationSec, 345);

  // 4. Playback gating: unauthenticated & unpaid student must be blocked
  const anonPlay = await reqJson(`/lessons/${lessonId}/playback`);
  assert.equal(anonPlay.status, 401);

  const unpaidPlay = await reqJson(`/lessons/${lessonId}/playback`, { token: studentToken });
  assert.equal(unpaidPlay.status, 403);

  // Author gets signed playback payload & supports Range streaming
  const ownerPlay = await reqJson(`/lessons/${lessonId}/playback`, { token: edToken });
  assert.equal(ownerPlay.status, 200);
  assert.equal(ownerPlay.data.playback.provider, 'BACKBLAZE');
  assert.ok(ownerPlay.data.playback.streamUrl);

  const streamTarget =
    ownerPlay.data.playback.mode === 'local_signed'
      ? ownerPlay.data.playback.streamUrl.replace(/^https?:\/\/[^/]+/, serverOrigin)
      : ownerPlay.data.playback.streamUrl;

  const rangeRes = await fetch(streamTarget, {
    headers: { Range: 'bytes=0-15' },
  });
  assert.equal(rangeRes.status, 206);
  const chunk = Buffer.from(await rangeRes.arrayBuffer());
  assert.equal(chunk.toString('utf8'), sampleBytes.subarray(0, 16).toString('utf8'));
});
