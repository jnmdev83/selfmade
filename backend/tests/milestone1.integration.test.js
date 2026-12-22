import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { prisma } from '../config/db.js';
import { createApp } from '../app.js';
import { getDevOutbox, clearDevOutbox } from '../services/email.service.js';

let server;
let baseUrl;

async function reqJson(path, { method = 'GET', body, token, cookie, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const data = await res.json().catch(() => null);
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, data, setCookie };
}

function extractRefreshCookie(setCookieHeader) {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(/sm_refresh=([^;]+)/);
  return match ? `sm_refresh=${match[1]}` : null;
}

test('Milestone 1 end-to-end flow against PostgreSQL', async (t) => {
  // Verify DB connectivity up front so failure message is explicit
  await prisma.$queryRaw`SELECT 1`;

  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api/v1`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });

  const uniqueSuffix = Date.now();
  const studentEmail = `e2e.student.${uniqueSuffix}@practicedesk.in`;

  // 1. Reject underage registration (< 18 years)
  const underage = await reqJson('/auth/register', {
    method: 'POST',
    body: {
      email: `minor.${uniqueSuffix}@practicedesk.in`,
      password: 'DeskPass123!',
      fullName: 'Minor User',
      dateOfBirth: '2012-01-01',
      dpdpConsent: true,
      riskDisclaimerAccepted: true,
    },
  });
  assert.equal(underage.status, 400);
  assert.equal(underage.data.error.code, 'AGE_RESTRICTION');

  // 2. Register valid 18+ student & verify email from outbox
  clearDevOutbox();
  const reg = await reqJson('/auth/register', {
    method: 'POST',
    body: {
      email: studentEmail,
      password: 'DeskPass123!',
      fullName: 'E2E Student',
      dateOfBirth: '1997-05-10',
      dpdpConsent: true,
      riskDisclaimerAccepted: true,
    },
  });
  assert.equal(reg.status, 201);

  // Unverified login must fail
  const unverifiedLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: studentEmail, password: 'DeskPass123!' },
  });
  assert.equal(unverifiedLogin.status, 403);
  assert.equal(unverifiedLogin.data.error.code, 'EMAIL_NOT_VERIFIED');

  const emailEntry = getDevOutbox().find((m) => m.to === studentEmail);
  assert.ok(emailEntry, 'Verification email should be in dev outbox');
  const tokenMatch = emailEntry.text.match(/token=([^\s]+)/);
  assert.ok(tokenMatch, 'Verification token should appear in email');
  const verifyToken = decodeURIComponent(tokenMatch[1]);

  const verified = await reqJson('/auth/verify-email', {
    method: 'POST',
    body: { token: verifyToken },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.data.verified, true);

  // 3. Login & refresh rotation + reuse detection
  const login = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: studentEmail, password: 'DeskPass123!' },
  });
  assert.equal(login.status, 200);
  const accessToken = login.data.accessToken;
  const cookie1 = extractRefreshCookie(login.setCookie);
  assert.ok(accessToken && cookie1);

  const refreshed = await reqJson('/auth/refresh', {
    method: 'POST',
    cookie: cookie1,
    headers: { 'X-Requested-With': 'PracticeDesk' },
  });
  assert.equal(refreshed.status, 200);
  const cookie2 = extractRefreshCookie(refreshed.setCookie);
  assert.ok(cookie2 && cookie2 !== cookie1);

  // Presenting stale cookie1 triggers reuse detection and revokes family
  const reuseAttempt = await reqJson('/auth/refresh', {
    method: 'POST',
    cookie: cookie1,
    headers: { 'X-Requested-With': 'PracticeDesk' },
  });
  assert.equal(reuseAttempt.status, 401);
  assert.equal(reuseAttempt.data.error.code, 'REFRESH_TOKEN_REUSED');

  // Re-login to continue
  const login2 = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: studentEmail, password: 'DeskPass123!' },
  });
  const studentToken = login2.data.accessToken;

  // 4. Student cannot reach Quality Manager or Admin endpoints
  const forbiddenQm = await reqJson('/quality/educator-applications', { token: studentToken });
  assert.equal(forbiddenQm.status, 403);
  const forbiddenAdmin = await reqJson('/admin/users', { token: studentToken });
  assert.equal(forbiddenAdmin.status, 403);

  // 5. File presign + local upload + educator application
  const presign = await reqJson('/files/presign-upload', {
    method: 'POST',
    token: studentToken,
    body: {
      folder: 'educator-docs',
      fileName: 'nism-cert.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 12,
    },
  });
  assert.equal(presign.status, 200);

  const putRes = await fetch(presign.data.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/pdf' },
    body: Buffer.from('%PDF-1.4\n%%'),
  });
  assert.equal(putRes.status, 200);

  const apply = await reqJson('/educators/apply', {
    method: 'POST',
    token: studentToken,
    body: {
      headline: 'Systematic NSE cash swing setups and risk planning',
      biography:
        'Ten years of Indian equity trading experience focusing on position sizing and rule-based checklists.',
      tradingExperienceYears: 10,
      specialisations: ['Swing', 'Risk management'],
      methodSummary:
        'Top-down sector scanning combined with 30-day+ historical chart drills and fixed 1% risk per trade.',
      languages: ['English', 'Hindi'],
      documentS3Keys: [presign.data.s3Key],
    },
  });
  assert.equal(apply.status, 201);
  const applicationId = apply.data.educatorProfile.id;

  // Before QM approval, applicant is NOT visible on public /educators
  const publicBefore = await reqJson(`/educators/${applicationId}`);
  assert.equal(publicBefore.status, 404);

  // 6. Seeded Quality Manager requests changes, student resubmits, QM verifies
  const qmLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: { email: 'quality@practicedesk.in', password: 'DeskPass123!' },
  });
  assert.equal(qmLogin.status, 200);
  const qmToken = qmLogin.data.accessToken;

  const reqChanges = await reqJson(`/quality/educator-applications/${applicationId}/decision`, {
    method: 'POST',
    token: qmToken,
    body: {
      decision: 'CHANGES_REQUESTED',
      notes: 'Please clarify your risk-management curriculum focus.',
    },
  });
  assert.equal(reqChanges.status, 200);
  assert.equal(reqChanges.data.educatorProfile.verificationStatus, 'CHANGES_REQUESTED');

  const resubmit = await reqJson('/educators/me/profile', {
    method: 'PATCH',
    token: studentToken,
    body: {
      methodSummary:
        'Top-down sector scanning, ATR invalidation stops, and fixed 1% capital risk per trade.',
      resubmit: true,
    },
  });
  assert.equal(resubmit.status, 200);
  assert.equal(resubmit.data.educatorProfile.verificationStatus, 'PENDING');

  const verify = await reqJson(`/quality/educator-applications/${applicationId}/decision`, {
    method: 'POST',
    token: qmToken,
    body: {
      decision: 'VERIFIED',
      notes: 'Credentials and methodology verified.',
    },
  });
  assert.equal(verify.status, 200);
  assert.equal(verify.data.educatorProfile.verificationStatus, 'VERIFIED');

  // Now visible on public /educators/:id with verifiedBadge === true
  const publicAfter = await reqJson(`/educators/${applicationId}`);
  assert.equal(publicAfter.status, 200);
  assert.equal(publicAfter.data.educator.verifiedBadge, true);

  // Clean up test user via DPDP deletion
  const del = await reqJson('/users/me', { method: 'DELETE', token: studentToken });
  assert.equal(del.status, 200);
  assert.equal(del.data.deleted, true);
});
