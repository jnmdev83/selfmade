import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { MIN_USER_AGE_YEARS } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { hashPassword, verifyPassword, randomToken, sha256 } from '../../utils/crypto.js';
import { sendEmail } from '../../services/email.service.js';
import { recordAuditLog } from '../../services/audit.service.js';
import * as authRepo from './auth.repository.js';

export const REFRESH_COOKIE_NAME = 'sm_refresh';

/**
 * Checks whether a date of birth is at least 18 full years before today.
 * @param {Date} dob
 * @returns {boolean}
 */
function isAdult(dob) {
  const today = new Date();
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = today.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= MIN_USER_AGE_YEARS;
}

/**
 * Signs a short-lived JWT access token containing user ID and role codes.
 * @param {{ id: string, email: string, roles: string[] }} user
 * @returns {string}
 */
function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      roles: user.roles,
    },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessTtl }
  );
}

/**
 * Formats safe user DTO returned by auth endpoints.
 * @param {object} user
 */
function formatAuthUser(user) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.profile?.fullName || '',
    displayName: user.profile?.displayName || null,
    roles: user.userRoles.map((ur) => ur.role.code),
    emailVerifiedAt: user.emailVerifiedAt,
    dateOfBirth: user.dateOfBirth || null,
    createdAt: user.createdAt || null,
    profile: user.profile || null,
  };
}

/**
 * Registers a new 18+ student account, stores DPDP/risk consent, and sends a verification email.
 * @param {object} input
 * @param {string} [ipAddress]
 * @returns {Promise<{ user: object, verificationRequired: boolean }>}
 */
export async function registerUser(input, ipAddress = null) {
  const dob = new Date(`${input.dateOfBirth}T00:00:00.000Z`);
  if (Number.isNaN(dob.getTime()) || !isAdult(dob)) {
    throw new AppError(
      400,
      'AGE_RESTRICTION',
      'You must be 18 years or older to create an account.'
    );
  }

  const existing = await authRepo.findUserByEmail(input.email);
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
  }

  const studentRole = await authRepo.findRoleByCode('STUDENT');
  if (!studentRole) {
    throw new AppError(500, 'ROLE_NOT_SEEDED', 'Default STUDENT role is missing.');
  }

  const passwordHash = await hashPassword(input.password);
  const plainVerificationToken = randomToken(32);
  const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const created = await authRepo.createUserWithProfile({
    email: input.email,
    passwordHash,
    dateOfBirth: dob,
    fullName: input.fullName,
    preferredLanguage: input.preferredLanguage,
    studentRoleId: studentRole.id,
    verificationTokenHash: sha256(plainVerificationToken),
    verificationExpiresAt,
    ipAddress,
  });

  await recordAuditLog({
    actorId: created.id,
    action: 'USER_REGISTERED',
    entityType: 'USER',
    entityId: created.id,
    ipAddress,
  });

  const verifyPath = `/verify-email?token=${encodeURIComponent(plainVerificationToken)}`;
  const verifyUrl = `${env.webOrigin}${verifyPath}`;
  await sendEmail({
    to: created.email,
    subject: 'Verify your Practice Desk email address',
    text: `Welcome to Practice Desk.\n\nVerify your email by opening:\n${verifyUrl}\n\nThis link expires in 24 hours.`,
  });

  return {
    user: formatAuthUser(created),
    verificationRequired: true,
    ...(!env.isProduction && !env.smtpHost ? { devVerifyPath: verifyPath } : {}),
  };
}

/**
 * Verifies a user's email address using a single-use verification token.
 * @param {string} plainToken
 * @returns {Promise<{ verified: boolean }>}
 */
export async function verifyEmail(plainToken) {
  const tokenHash = sha256(plainToken);
  const record = await authRepo.findEmailVerificationToken(tokenHash);

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(
      400,
      'INVALID_VERIFICATION_TOKEN',
      'Verification link is invalid or has expired.'
    );
  }

  await authRepo.markEmailVerified(record.id, record.userId);
  await recordAuditLog({
    actorId: record.userId,
    action: 'EMAIL_VERIFIED',
    entityType: 'USER',
    entityId: record.userId,
  });

  return { verified: true };
}

/**
 * Authenticates an active, email-verified user and issues an access token + refresh cookie payload.
 * @param {{ email: string, password: string }} credentials
 * @param {{ userAgent?: string, ipAddress?: string }} meta
 * @returns {Promise<{ accessToken: string, refreshToken: string, refreshExpiresAt: Date, user: object }>}
 */
export async function loginUser(credentials, meta = {}) {
  const user = await authRepo.findUserByEmail(credentials.email);
  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }

  const passwordValid = await verifyPassword(credentials.password, user.passwordHash);
  if (!passwordValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError(
      403,
      'ACCOUNT_SUSPENDED',
      'Your account is currently suspended. Contact support for assistance.'
    );
  }

  if (!user.emailVerifiedAt) {
    throw new AppError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Please verify your email address before signing in.'
    );
  }

  const roles = user.userRoles.map((ur) => ur.role.code);
  const accessToken = signAccessToken({ id: user.id, email: user.email, roles });

  const refreshToken = randomToken(48);
  const refreshExpiresAt = new Date(Date.now() + env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000);

  await authRepo.createRefreshTokenRecord({
    userId: user.id,
    tokenHash: sha256(refreshToken),
    familyId: crypto.randomUUID(),
    expiresAt: refreshExpiresAt,
    userAgent: meta.userAgent || null,
    ipAddress: meta.ipAddress || null,
  });

  await authRepo.updateLastLogin(user.id);

  return {
    accessToken,
    refreshToken,
    refreshExpiresAt,
    user: formatAuthUser(user),
  };
}

/**
 * Rotates an HttpOnly refresh token cookie, revoking the token family if reuse is detected.
 * @param {string|undefined} plainRefreshToken
 * @param {{ userAgent?: string, ipAddress?: string }} meta
 * @returns {Promise<{ accessToken: string, refreshToken: string, refreshExpiresAt: Date, user: object }>}
 */
export async function refreshSession(plainRefreshToken, meta = {}) {
  if (!plainRefreshToken) {
    throw new AppError(401, 'NO_REFRESH_TOKEN', 'Session refresh token is missing.');
  }

  const record = await authRepo.findRefreshTokenByHash(sha256(plainRefreshToken));
  if (!record) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Session is invalid.');
  }

  if (record.revokedAt) {
    // Reuse detected — revoke the entire session family immediately.
    await authRepo.revokeRefreshFamily(record.familyId);
    await recordAuditLog({
      actorId: record.userId,
      action: 'REFRESH_TOKEN_REUSE_DETECTED',
      entityType: 'USER',
      entityId: record.userId,
      ipAddress: meta.ipAddress || null,
    });
    throw new AppError(401, 'REFRESH_TOKEN_REUSED', 'Session expired for security. Please sign in again.');
  }

  if (record.expiresAt < new Date()) {
    throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Session has expired. Please sign in again.');
  }

  if (!record.user || record.user.deletedAt || record.user.status !== 'ACTIVE') {
    await authRepo.revokeRefreshFamily(record.familyId);
    throw new AppError(401, 'ACCOUNT_INACTIVE', 'Account is no longer active.');
  }

  const newRefreshToken = randomToken(48);
  const newExpiresAt = new Date(Date.now() + env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000);

  await authRepo.rotateRefreshTokenRecord({
    oldTokenId: record.id,
    userId: record.userId,
    newTokenHash: sha256(newRefreshToken),
    familyId: record.familyId,
    expiresAt: newExpiresAt,
    userAgent: meta.userAgent || null,
    ipAddress: meta.ipAddress || null,
  });

  const roles = record.user.userRoles.map((ur) => ur.role.code);
  const accessToken = signAccessToken({
    id: record.user.id,
    email: record.user.email,
    roles,
  });

  return {
    accessToken,
    refreshToken: newRefreshToken,
    refreshExpiresAt: newExpiresAt,
    user: formatAuthUser(record.user),
  };
}

/**
 * Revokes the active refresh token family on logout.
 * @param {string|undefined} plainRefreshToken
 */
export async function logoutSession(plainRefreshToken) {
  if (!plainRefreshToken) {
    return;
  }
  const record = await authRepo.findRefreshTokenByHash(sha256(plainRefreshToken));
  if (record) {
    await authRepo.revokeRefreshFamily(record.familyId);
  }
}

/**
 * Initiates a password reset flow without revealing whether the email exists.
 * @param {string} email
 */
export async function requestPasswordReset(email) {
  const user = await authRepo.findUserByEmail(email);
  if (!user || user.status !== 'ACTIVE') {
    return { sent: true };
  }

  const plainToken = randomToken(32);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await authRepo.createPasswordResetToken({
    userId: user.id,
    tokenHash: sha256(plainToken),
    expiresAt,
  });

  const resetUrl = `${env.webOrigin}/reset-password?token=${encodeURIComponent(plainToken)}`;
  await sendEmail({
    to: user.email,
    subject: 'Reset your Practice Desk password',
    text: `You requested a password reset.\n\nSet a new password at:\n${resetUrl}\n\nThis link expires in 1 hour.`,
  });

  return { sent: true };
}

/**
 * Completes a password reset and revokes all active refresh token families.
 * @param {string} plainToken
 * @param {string} newPassword
 */
export async function resetPassword(plainToken, newPassword) {
  const record = await authRepo.findPasswordResetToken(sha256(plainToken));
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(
      400,
      'INVALID_RESET_TOKEN',
      'Password reset link is invalid or has expired.'
    );
  }

  const passwordHash = await hashPassword(newPassword);
  await authRepo.applyPasswordReset({
    tokenId: record.id,
    userId: record.userId,
    passwordHash,
  });

  await recordAuditLog({
    actorId: record.userId,
    action: 'PASSWORD_RESET',
    entityType: 'USER',
    entityId: record.userId,
  });

  return { reset: true };
}

/**
 * Links or provisions a Prisma User record for a verified Supabase Auth identity,
 * enforcing 18+ DOB validation and DPDP/risk consent strictly on the server.
 * Always assigns only the default STUDENT role for newly created accounts.
 * @param {{ id: string, email: string }} supabaseUser
 * @param {object} input
 * @param {string|null} [ipAddress]
 */
export async function syncSupabaseUser(supabaseUser, input, ipAddress = null) {
  const existingById = await authRepo.findUserByIdIncludingDeleted(supabaseUser.id);
  const existing = existingById || (await authRepo.findUserByEmail(supabaseUser.email));

  if (existing) {
    if (existing.deletedAt || existing.status !== 'ACTIVE') {
      throw new AppError(
        403,
        'ACCOUNT_SUSPENDED',
        'Your account is currently suspended or closed. Contact support for assistance.'
      );
    }
    await authRepo.updateLastLogin(existing.id);
    return {
      user: formatAuthUser(existing),
      synced: true,
      alreadyExists: true,
    };
  }

  const dob = new Date(`${input.dateOfBirth}T00:00:00.000Z`);
  if (Number.isNaN(dob.getTime()) || !isAdult(dob)) {
    throw new AppError(
      400,
      'AGE_RESTRICTION',
      'You must be 18 years or older to create an account.'
    );
  }

  const studentRole = await authRepo.findRoleByCode('STUDENT');
  if (!studentRole) {
    throw new AppError(500, 'ROLE_NOT_SEEDED', 'Default STUDENT role is missing.');
  }

  // Random unusable local password hash since authentication is delegated to Supabase Auth.
  const unusableHash = await hashPassword(randomToken(48));

  const created = await authRepo.createSupabaseLinkedUser({
    id: supabaseUser.id,
    email: supabaseUser.email,
    passwordHash: unusableHash,
    dateOfBirth: dob,
    fullName: input.fullName,
    preferredLanguage: input.preferredLanguage,
    studentRoleId: studentRole.id,
    ipAddress,
  });

  await recordAuditLog({
    actorId: created.id,
    action: 'USER_REGISTERED',
    entityType: 'USER',
    entityId: created.id,
    ipAddress,
    metaJson: { provider: 'supabase' },
  });

  return {
    user: formatAuthUser(created),
    synced: true,
    alreadyExists: false,
  };
}
