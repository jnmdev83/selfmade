import { prisma } from '../../config/db.js';

export function findPublishedCourseForOrder(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, status: 'PUBLISHED', deletedAt: null },
    select: {
      id: true,
      slug: true,
      title: true,
      priceInr: true,
      educatorId: true,
      accessPeriodDays: true,
    },
  });
}

export function findActiveEnrolment(userId, courseId) {
  return prisma.enrolment.findFirst({
    where: {
      userId,
      courseId,
      status: 'ACTIVE',
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
  });
}

export async function getPlatformRates() {
  const rows = await prisma.platformSetting.findMany({
    where: { key: { in: ['platform_fee_pct', 'gst_pct', 'tds_pct'] } },
  });
  const map = new Map(rows.map((r) => [r.key, Number(r.valueJson?.value ?? 0)]));
  return {
    platformFeePct: map.get('platform_fee_pct') ?? 20,
    gstPct: map.get('gst_pct') ?? 18,
    tdsPct: map.get('tds_pct') ?? 10,
  };
}

export function createOrderRecord(data) {
  return prisma.order.create({ data });
}

export function findOrderByRazorpayId(razorpayOrderId) {
  return prisma.order.findUnique({
    where: { razorpayOrderId },
    include: {
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          educatorId: true,
          accessPeriodDays: true,
        },
      },
      user: { select: { id: true, email: true } },
    },
  });
}

export function findOrderById(id) {
  return prisma.order.findUnique({
    where: { id },
    include: {
      course: { select: { id: true, slug: true, title: true } },
      payments: true,
      enrolment: true,
    },
  });
}

export function upsertAuthorizedPayment({ orderId, razorpayPaymentId, razorpaySignature, amountPaise }) {
  return prisma.payment.upsert({
    where: { razorpayPaymentId },
    update: { razorpaySignature },
    create: {
      orderId,
      razorpayPaymentId,
      razorpaySignature,
      amountPaise,
      status: 'AUTHORIZED',
    },
  });
}

export function listOrdersByUser(userId) {
  return prisma.order.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }],
    include: {
      course: { select: { id: true, slug: true, title: true } },
      payments: {
        include: { refunds: true },
      },
      enrolment: { select: { id: true, status: true, enrolledAt: true } },
    },
  });
}

export function listAllOrdersAdmin({ status, page = 1, limit = 25 }) {
  const where = status ? { status } : {};
  const skip = (page - 1) * limit;
  return prisma.$transaction([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      skip,
      take: limit,
      include: {
        user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        course: { select: { id: true, slug: true, title: true } },
        payments: {
          include: { refunds: true },
        },
        enrolment: { select: { id: true, status: true } },
      },
    }),
  ]);
}
