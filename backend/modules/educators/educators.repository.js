import { prisma } from '../../config/db.js';

export function listVerifiedEducators({ specialisation, language, search }) {
  const where = {
    verificationStatus: 'VERIFIED',
    deletedAt: null,
    user: {
      status: 'ACTIVE',
      deletedAt: null,
    },
    ...(specialisation ? { specialisations: { has: specialisation } } : {}),
    ...(language ? { languages: { has: language } } : {}),
    ...(search
      ? {
          OR: [
            { headline: { contains: search, mode: 'insensitive' } },
            { biography: { contains: search, mode: 'insensitive' } },
            { user: { profile: { fullName: { contains: search, mode: 'insensitive' } } } },
          ],
        }
      : {}),
  };

  return prisma.educatorProfile.findMany({
    where,
    orderBy: [{ ratingAvg: 'desc' }, { verifiedAt: 'desc' }],
    include: {
      user: {
        select: {
          id: true,
          profile: {
            select: {
              fullName: true,
              displayName: true,
              city: true,
            },
          },
          coursesAuthored: {
            where: { status: 'PUBLISHED', deletedAt: null },
            select: {
              id: true,
              slug: true,
              title: true,
              format: true,
              level: true,
              style: true,
              priceInr: true,
            },
          },
        },
      },
    },
  });
}

export function findVerifiedEducatorById(id) {
  return prisma.educatorProfile.findFirst({
    where: {
      id,
      verificationStatus: 'VERIFIED',
      deletedAt: null,
      user: { status: 'ACTIVE', deletedAt: null },
    },
    include: {
      user: {
        select: {
          id: true,
          profile: {
            select: {
              fullName: true,
              displayName: true,
              city: true,
              state: true,
            },
          },
          coursesAuthored: {
            where: { status: 'PUBLISHED', deletedAt: null },
            select: {
              id: true,
              slug: true,
              title: true,
              subtitle: true,
              format: true,
              level: true,
              style: true,
              priceInr: true,
              ratingAvg: true,
              ratingCount: true,
            },
          },
        },
      },
    },
  });
}

export function findEducatorProfileByUserId(userId) {
  return prisma.educatorProfile.findFirst({
    where: { userId, deletedAt: null },
    include: {
      verifications: {
        orderBy: { reviewedAt: 'desc' },
        include: {
          reviewer: {
            select: {
              id: true,
              profile: { select: { fullName: true } },
            },
          },
        },
      },
    },
  });
}

export function createEducatorApplication({ userId, data }) {
  return prisma.$transaction(async (tx) => {
    const profile = await tx.educatorProfile.create({
      data: {
        userId,
        ...data,
        verificationStatus: 'PENDING',
      },
    });

    await tx.educatorVerification.create({
      data: {
        educatorProfileId: profile.id,
        fromStatus: 'PENDING',
        toStatus: 'PENDING',
        notes: 'Initial educator application submitted.',
      },
    });

    return profile;
  });
}

export function updateEducatorProfileAndResubmit({ profileId, currentStatus, data, resubmit }) {
  return prisma.$transaction(async (tx) => {
    const nextStatus = resubmit && currentStatus === 'CHANGES_REQUESTED' ? 'PENDING' : currentStatus;

    const updated = await tx.educatorProfile.update({
      where: { id: profileId },
      data: {
        ...data,
        verificationStatus: nextStatus,
      },
    });

    if (nextStatus !== currentStatus) {
      await tx.educatorVerification.create({
        data: {
          educatorProfileId: profileId,
          fromStatus: currentStatus,
          toStatus: nextStatus,
          notes: 'Applicant updated details and resubmitted for review.',
        },
      });
    }

    return updated;
  });
}
