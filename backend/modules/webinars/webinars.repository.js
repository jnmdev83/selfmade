import { prisma } from '../../config/db.js';

const HOST_SELECT = {
  id: true,
  email: true,
  profile: {
    select: {
      fullName: true,
      displayName: true,
      city: true,
      bio: true,
      avatarS3Key: true,
    },
  },
  educatorProfile: {
    select: {
      id: true,
      headline: true,
      biography: true,
      tradingExperienceYears: true,
      specialisations: true,
      certifications: true,
      sebiRegistered: true,
      sebiRegistrationNo: true,
      languages: true,
      websiteUrl: true,
      photoS3Key: true,
      verificationStatus: true,
      ratingAvg: true,
      ratingCount: true,
    },
  },
  _count: {
    select: {
      coursesAuthored: { where: { status: 'PUBLISHED', deletedAt: null } },
      webinarsHosted: { where: { deletedAt: null } },
    },
  },
};

export function listUpcomingActiveWebinars(now, limit = 10) {
  return prisma.webinar.findMany({
    where: {
      deletedAt: null,
      status: { in: ['SCHEDULED', 'LIVE'] },
      endsAt: { gt: now },
    },
    orderBy: [{ status: 'desc' }, { startsAt: 'asc' }],
    take: limit,
    include: {
      host: { select: HOST_SELECT },
      _count: {
        select: {
          registrations: {
            where: { status: { in: ['FREE_REGISTERED', 'PAID'] } },
          },
        },
      },
    },
  });
}

export function listManagedWebinars({ isAdmin, hostId }) {
  return prisma.webinar.findMany({
    where: {
      deletedAt: null,
      ...(isAdmin ? {} : { hostId }),
    },
    orderBy: [{ startsAt: 'desc' }],
    include: {
      host: { select: HOST_SELECT },
      _count: {
        select: {
          registrations: {
            where: { status: { in: ['FREE_REGISTERED', 'PAID'] } },
          },
        },
      },
    },
  });
}

export function findWebinarByIdOrSlug(idOrSlug) {
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
  return prisma.webinar.findFirst({
    where: {
      deletedAt: null,
      ...(isUuid ? { OR: [{ id: idOrSlug }, { slug: idOrSlug }] } : { slug: idOrSlug }),
    },
    include: {
      host: { select: HOST_SELECT },
      _count: {
        select: {
          registrations: {
            where: { status: { in: ['FREE_REGISTERED', 'PAID'] } },
          },
        },
      },
    },
  });
}

export function findRegistrationForUser(webinarId, userId) {
  if (!userId) return null;
  return prisma.webinarRegistration.findUnique({
    where: {
      webinarId_userId: { webinarId, userId },
    },
  });
}

export function createWebinarRecord(data) {
  return prisma.webinar.create({
    data,
    include: {
      host: { select: HOST_SELECT },
      _count: {
        select: {
          registrations: {
            where: { status: { in: ['FREE_REGISTERED', 'PAID'] } },
          },
        },
      },
    },
  });
}

export function updateWebinarRecord(id, data) {
  return prisma.webinar.update({
    where: { id },
    data,
    include: {
      host: { select: HOST_SELECT },
      _count: {
        select: {
          registrations: {
            where: { status: { in: ['FREE_REGISTERED', 'PAID'] } },
          },
        },
      },
    },
  });
}

export function softDeleteWebinar(id) {
  return prisma.webinar.update({
    where: { id },
    data: { deletedAt: new Date(), status: 'CANCELLED' },
  });
}

export function upsertUserRegistration({ webinarId, userId, data }) {
  return prisma.webinarRegistration.upsert({
    where: { webinarId_userId: { webinarId, userId } },
    update: data,
    create: { webinarId, userId, ...data },
  });
}

export function findRegistrationByOrderId(razorpayOrderId) {
  return prisma.webinarRegistration.findUnique({
    where: { razorpayOrderId },
  });
}

export function updateRegistrationById(id, data) {
  return prisma.webinarRegistration.update({
    where: { id },
    data,
  });
}

export function createGuestRegistration(data) {
  return prisma.webinarRegistration.create({ data });
}

export function findHostUserWithProfile(hostId) {
  return prisma.user.findFirst({
    where: { id: hostId, deletedAt: null },
    select: HOST_SELECT,
  });
}

export function findActiveUserAuthById(userId) {
  return prisma.user.findFirst({
    where: { id: userId, deletedAt: null, status: 'ACTIVE' },
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true, displayName: true } },
      userRoles: { select: { role: { select: { code: true } } } },
    },
  });
}

export async function upsertHostProfileInfo(hostId, { profileData, educatorData }) {
  return prisma.$transaction(async (tx) => {
    await tx.profile.upsert({
      where: { userId: hostId },
      update: profileData,
      create: {
        userId: hostId,
        fullName: profileData.fullName || 'Practice Desk Mentor',
        city: profileData.city ?? null,
        bio: profileData.bio ?? null,
        avatarS3Key: profileData.avatarS3Key ?? null,
      },
    });

    await tx.educatorProfile.upsert({
      where: { userId: hostId },
      update: educatorData,
      create: {
        userId: hostId,
        headline: educatorData.headline || 'Practice Desk Live Mentor',
        biography:
          educatorData.biography ||
          'Shares structured historical chart analysis and risk-first trading discipline.',
        tradingExperienceYears: educatorData.tradingExperienceYears ?? 1,
        specialisations: educatorData.specialisations || ['Equity'],
        methodSummary:
          educatorData.methodSummary ||
          'Structured, risk-first historical market education.',
        certifications: educatorData.certifications || [],
        sebiRegistered: Boolean(educatorData.sebiRegistered),
        sebiRegistrationNo: educatorData.sebiRegistered
          ? educatorData.sebiRegistrationNo || null
          : null,
        languages: educatorData.languages || ['English'],
        websiteUrl: educatorData.websiteUrl || null,
        photoS3Key: educatorData.photoS3Key || null,
        documentS3Keys: [],
      },
    });

    return tx.user.findFirst({
      where: { id: hostId },
      select: HOST_SELECT,
    });
  });
}
