import test from 'node:test';
import assert from 'node:assert/strict';
import { isHistoricalDataCompliant } from '../config/constants.js';
import { hashPassword, verifyPassword, signHmac, verifyHmac } from '../utils/crypto.js';
import { isSupabaseIssuer, isSupabaseJwtConfigured } from '../utils/supabase-jwt.js';

test('scrypt password hashing verifies matching password and rejects wrong password', async () => {
  const hash = await hashPassword('DeskPass123!');
  assert.ok(hash.includes(':'));
  assert.equal(await verifyPassword('DeskPass123!', hash), true);
  assert.equal(await verifyPassword('WrongPass123!', hash), false);
});

test('HMAC signature helper validates exact payload and rejects tampered payload', () => {
  const sig = signHmac('put:avatars/u1/img.png:image/png:9999999999', 'secret-key');
  assert.equal(verifyHmac('put:avatars/u1/img.png:image/png:9999999999', sig, 'secret-key'), true);
  assert.equal(verifyHmac('put:avatars/u2/img.png:image/png:9999999999', sig, 'secret-key'), false);
});

test('isHistoricalDataCompliant enforces the 30-day securities data rule', () => {
  const ref = new Date('2026-12-14T00:00:00.000Z');
  assert.equal(isHistoricalDataCompliant('2026-11-13T00:00:00.000Z', ref), true);
  assert.equal(isHistoricalDataCompliant('2026-11-14T00:00:00.000Z', ref), true);
  assert.equal(isHistoricalDataCompliant('2026-11-15T00:00:00.000Z', ref), false);
  assert.equal(isHistoricalDataCompliant('2026-12-10T00:00:00.000Z', ref), false);
});

test('Supabase JWT helpers fail closed when unconfigured or given malformed tokens', () => {
  assert.equal(typeof isSupabaseJwtConfigured(), 'boolean');
  assert.equal(isSupabaseIssuer(''), false);
  assert.equal(isSupabaseIssuer('not-a-jwt'), false);
});
