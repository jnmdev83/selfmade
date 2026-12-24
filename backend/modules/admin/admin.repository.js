import { prisma } from '../../config/db.js';

export async function searchUsers({ q, role, status, page, limit }) {
  const where = {
    deletedAt: null,
    ...(status ? { status } : {}),
    ...(role ? { userRoles: { some: { role: { code: role } } } } : {}),
    ...(q
      ? {
          OR: [
            { email: { contains: q, mode: 'insensitive' } },
            { profile: { fullName: { contains: q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const skip = (page - 1) * limit;
  const [total, rows] = await prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        status: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
        profile: { select: { fullName: true, city: true } },
        userRoles: { select: { role: { select: { code: true } } } },
        educatorProfile: { select: { id: true, verificationStatus: true } },
      },
    }),
  ]);

  return { total, rows };
}

export function findUserById(userId) {
  return prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    include: {
      profile: { select: { fullName: true, city: true } },
      userRoles: { include: { role: true } },
      educatorProfile: { select: { id: true, headline: true, verificationStatus: true } },
    },
  });
}

export function listActiveImpersonationCandidates({ q, limit = 50 }) {
  return prisma.user.findMany({
    where: {
      deletedAt: null,
      status: 'ACTIVE',
      ...(q
        ? {
            OR: [
              { email: { contains: q, mode: 'insensitive' } },
              { profile: { fullName: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
    take: limit,
    orderBy: [{ lastLoginAt: 'desc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      email: true,
      status: true,
      profile: { select: { fullName: true, city: true } },
      userRoles: { select: { role: { select: { code: true } } } },
      educatorProfile: { select: { verificationStatus: true } },
    },
  });
}

export function setUserStatusAndRevokeTokens(userId, status) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: { status },
      select: { id: true, email: true, status: true },
    });

    if (status === 'SUSPENDED') {
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    return updated;
  });
}

export function replaceUserRoles(userId, roleIds, assignedBy) {
  return prisma.$transaction(async (tx) => {
    await tx.userRole.deleteMany({ where: { userId } });
    await tx.userRole.createMany({
      data: roleIds.map((roleId) => ({
        userId,
        roleId,
        assignedBy,
      })),
    });

    return tx.userRole.findMany({
      where: { userId },
      include: { role: true },
    });
  });
}

export function createCategoryRecord(data) {
  return prisma.category.create({ data });
}

export function updateCategoryRecord(id, data) {
  return prisma.category.update({ where: { id }, data });
}

export function setCourseFeaturedFlag(courseId, isFeatured) {
  return prisma.course.update({
    where: { id: courseId },
    data: { isFeatured },
    select: { id: true, slug: true, title: true, isFeatured: true, status: true },
  });
}
