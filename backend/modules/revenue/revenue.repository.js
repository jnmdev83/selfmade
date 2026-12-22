import { prisma } from '../../config/db.js';

export async function getEducatorEarningsData(educatorId) {
  const [earnings, payouts, refunds] = await Promise.all([
    prisma.educatorEarning.findMany({
      where: { educatorId },
      orderBy: [{ createdAt: 'desc' }],
      include: {
        commission: {
          include: {
            payment: {
              include: {
                order: {
                  select: {
                    id: true,
                    receiptNumber: true,
                    courseId: true,
                    course: { select: { id: true, title: true, slug: true } },
                    user: { select: { email: true, profile: { select: { fullName: true } } } },
                  },
                },
              },
            },
          },
        },
        payout: { select: { id: true, referenceNumber: true, status: true, paidAt: true } },
      },
    }),
    prisma.payout.findMany({
      where: { educatorId },
      orderBy: [{ createdAt: 'desc' }],
    }),
    prisma.refund.findMany({
      where: {
        status: 'PROCESSED',
        payment: { order: { course: { educatorId } } },
      },
      select: {
        amountPaise: true,
        payment: { select: { order: { select: { courseId: true } } } },
      },
    }),
  ]);

  return { earnings, payouts, refunds };
}

export async function getAdminFinanceOverview() {
  const [settingsRows, pendingEarnings, payouts] = await Promise.all([
    prisma.platformSetting.findMany({
      where: {
        key: { in: ['platform_fee_pct', 'gst_pct', 'tds_pct'] },
      },
    }),
    prisma.educatorEarning.findMany({
      where: { status: { in: ['PENDING_SETTLEMENT', 'AVAILABLE'] } },
      include: {
        educator: {
          select: { id: true, email: true, profile: { select: { fullName: true } } },
        },
      },
    }),
    prisma.payout.findMany({
      orderBy: [{ createdAt: 'desc' }],
      take: 30,
      include: {
        educator: {
          select: { id: true, email: true, profile: { select: { fullName: true } } },
        },
      },
    }),
  ]);

  return { settingsRows, pendingEarnings, payouts };
}

export function upsertPlatformRateSetting(key, valueJson, description, actorId) {
  return prisma.platformSetting.upsert({
    where: { key },
    update: { valueJson, updatedBy: actorId },
    create: { key, valueJson, description, updatedBy: actorId },
  });
}
