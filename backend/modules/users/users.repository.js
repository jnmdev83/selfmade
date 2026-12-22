import { prisma } from '../../config/db.js';

export function findUserDetailById(userId) {
  return prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: {
      id: true,
      email: true,
      status: true,
      dateOfBirth: true,
      emailVerifiedAt: true,
      lastLoginAt: true,
      createdAt: true,
      profile: true,
      userRoles: {
        select: { role: { select: { code: true, name: true } } },
      },
      educatorProfile: {
        select: {
          id: true,
          headline: true,
          verificationStatus: true,
          verifiedAt: true,
        },
      },
      notificationPreference: true,
    },
  });
}

export function updateProfileByUserId(userId, data) {
  return prisma.profile.update({
    where: { userId },
    data,
  });
}

export function exportPersonalDataByUserId(userId) {
  return prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: {
      id: true,
      email: true,
      dateOfBirth: true,
      emailVerifiedAt: true,
      createdAt: true,
      profile: true,
      userRoles: { select: { assignedAt: true, role: { select: { code: true } } } },
      consentRecords: true,
      educatorProfile: true,
      notificationPreference: true,
    },
  });
}

export function softDeleteAndAnonymiseUser(userId, anonymisedEmail) {
  return prisma.$transaction(async (tx) => {
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await tx.profile.updateMany({
      where: { userId },
      data: {
        fullName: 'Deleted User',
        displayName: null,
        phone: null,
        city: null,
        state: null,
        bio: null,
        avatarS3Key: null,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: {
        email: anonymisedEmail,
        status: 'DELETED',
        deletedAt: new Date(),
      },
    });
  });
}
