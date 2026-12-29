import { prisma } from '../../config/db.js';

/**
 * Finds a user record by UUID including soft-deleted status for sync checks.
 * @param {string} id
 */
export function findUserByIdIncludingDeleted(id) {
  return prisma.user.findUnique({
    where: { id },
    include: {
      profile: true,
      userRoles: { include: { role: true } },
    },
  });
}

/**
 * Finds an active or suspended user by normalized email.
 * @param {string} email
 */
export function findUserByEmail(email) {
  return prisma.user.findFirst({
    where: { email: email.toLowerCase(), deletedAt: null },
    include: {
      profile: true,
      userRoles: { include: { role: true } },
    },
  });
}

/**
 * Creates a Prisma User linked to a Supabase Auth UUID with initial STUDENT role,
 * profile, notification preferences, and DPDP/risk consent records.
 */
export function createSupabaseLinkedUser({
  id,
  email,
  passwordHash,
  dateOfBirth,
  fullName,
  preferredLanguage,
  studentRoleId,
  ipAddress,
}) {
  return prisma.$transaction(async (tx) => {
    return tx.user.create({
      data: {
        id,
        email: email.toLowerCase(),
        passwordHash,
        emailVerifiedAt: new Date(),
        dateOfBirth,
        profile: {
          create: {
            fullName,
            preferredLanguage: preferredLanguage || 'English',
          },
        },
        userRoles: {
          create: { roleId: studentRoleId },
        },
        notificationPreference: {
          create: {},
        },
        consentRecords: {
          createMany: {
            data: [
              {
                purpose: 'DPDP_PRIVACY_POLICY',
                policyVersion: '2026-12',
                ipAddress,
              },
              {
                purpose: 'EDUCATIONAL_RISK_DISCLAIMER',
                policyVersion: '2026-12',
                ipAddress,
              },
            ],
          },
        },
      },
      include: {
        profile: true,
        userRoles: { include: { role: true } },
      },
    });
  });
}

/**
 * Finds the Role record matching a RoleCode.
 * @param {'STUDENT'|'EDUCATOR'|'QUALITY_MANAGER'|'ADMIN'} code
 */
export function findRoleByCode(code) {
  return prisma.role.findUnique({ where: { code } });
}

/**
 * Creates a new user, profile, initial STUDENT role, consent records,
 * notification preferences, and email verification token inside one transaction.
 */
export function createUserWithProfile({
  email,
  passwordHash,
  dateOfBirth,
  fullName,
  preferredLanguage,
  studentRoleId,
  verificationTokenHash = null,
  verificationExpiresAt = null,
  autoVerify = false,
  ipAddress,
}) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: email.toLowerCase(),
        passwordHash,
        dateOfBirth,
        ...(autoVerify ? { emailVerifiedAt: new Date() } : {}),
        profile: {
          create: {
            fullName,
            preferredLanguage: preferredLanguage || 'English',
          },
        },
        userRoles: {
          create: { roleId: studentRoleId },
        },
        notificationPreference: {
          create: {},
        },
        consentRecords: {
          createMany: {
            data: [
              {
                purpose: 'DPDP_PRIVACY_POLICY',
                policyVersion: '2026-12',
                ipAddress,
              },
              {
                purpose: 'EDUCATIONAL_RISK_DISCLAIMER',
                policyVersion: '2026-12',
                ipAddress,
              },
            ],
          },
        },
        ...(!autoVerify && verificationTokenHash && verificationExpiresAt
          ? {
              emailVerificationTokens: {
                create: {
                  tokenHash: verificationTokenHash,
                  expiresAt: verificationExpiresAt,
                },
              },
            }
          : {}),
      },
      include: {
        profile: true,
        userRoles: { include: { role: true } },
      },
    });

    return user;
  });
}

export function findEmailVerificationToken(tokenHash) {
  return prisma.emailVerificationToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
}

export function markEmailVerified(tokenId, userId) {
  return prisma.$transaction([
    prisma.emailVerificationToken.update({
      where: { id: tokenId },
      data: { usedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { emailVerifiedAt: new Date() },
    }),
  ]);
}

export function createRefreshTokenRecord({
  userId,
  tokenHash,
  familyId,
  expiresAt,
  userAgent,
  ipAddress,
}) {
  return prisma.refreshToken.create({
    data: {
      userId,
      tokenHash,
      familyId,
      expiresAt,
      userAgent,
      ipAddress,
    },
  });
}

export function findRefreshTokenByHash(tokenHash) {
  return prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          profile: true,
          userRoles: { include: { role: true } },
        },
      },
    },
  });
}

export function rotateRefreshTokenRecord({
  oldTokenId,
  userId,
  newTokenHash,
  familyId,
  expiresAt,
  userAgent,
  ipAddress,
}) {
  return prisma.$transaction(async (tx) => {
    const next = await tx.refreshToken.create({
      data: {
        userId,
        tokenHash: newTokenHash,
        familyId,
        expiresAt,
        userAgent,
        ipAddress,
      },
    });

    await tx.refreshToken.update({
      where: { id: oldTokenId },
      data: {
        revokedAt: new Date(),
        replacedByTokenId: next.id,
      },
    });

    return next;
  });
}

export function revokeRefreshFamily(familyId) {
  return prisma.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export function revokeAllUserRefreshTokens(userId) {
  return prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export function updateLastLogin(userId) {
  return prisma.user.update({
    where: { id: userId },
    data: { lastLoginAt: new Date() },
  });
}

export function createPasswordResetToken({ userId, tokenHash, expiresAt }) {
  return prisma.passwordResetToken.create({
    data: { userId, tokenHash, expiresAt },
  });
}

export function findPasswordResetToken(tokenHash) {
  return prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
}

export function applyPasswordReset({ tokenId, userId, passwordHash }) {
  return prisma.$transaction([
    prisma.passwordResetToken.update({
      where: { id: tokenId },
      data: { usedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
}
