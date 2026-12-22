import crypto from 'node:crypto';
import { prisma } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { signHmac, verifyHmac } from '../../utils/crypto.js';
import { recordAuditLog } from '../../services/audit.service.js';
import * as paymentsRepo from './payments.repository.js';

function isRazorpayConfigured() {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

function getSignatureSecret() {
  return env.razorpayKeySecret || env.jwtAccessSecret;
}

function getWebhookSecret() {
  return env.razorpayWebhookSecret || env.jwtRefreshSecret;
}

/**
 * Creates a server-side Razorpay order (or dev sandbox order when Razorpay keys are unset).
 * @param {string} userId
 * @param {string} courseId
 * @returns {Promise<object>}
 */
export async function createCheckoutOrder(userId, courseId) {
  const course = await paymentsRepo.findPublishedCourseForOrder(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Published programme not found.');
  }
  if (course.priceInr <= 0) {
    throw new AppError(400, 'FREE_COURSE', 'Use free enrolment for zero-cost programmes.');
  }

  const activeEnrolment = await paymentsRepo.findActiveEnrolment(userId, courseId);
  if (activeEnrolment) {
    throw new AppError(409, 'ALREADY_ENROLLED', 'You are already enrolled in this programme.');
  }

  const rates = await paymentsRepo.getPlatformRates();
  const amountPaise = course.priceInr * 100;
  // GST included inside listed INR price (taxable base = amount / (1 + gst/100))
  const gstAmountPaise = Math.round(amountPaise - amountPaise / (1 + rates.gstPct / 100));
  const receiptNumber = `PD-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  let razorpayOrderId;
  let mode = 'sandbox';

  if (isRazorpayConfigured()) {
    const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: receiptNumber,
        notes: { courseId, userId, slug: course.slug },
      }),
    });
    const rzpJson = await rzpRes.json().catch(() => null);
    if (!rzpRes.ok || !rzpJson?.id) {
      throw new AppError(502, 'RAZORPAY_ORDER_FAILED', 'Could not initialize Razorpay order.');
    }
    razorpayOrderId = rzpJson.id;
    mode = 'live';
  } else {
    razorpayOrderId = `order_dev_${crypto.randomBytes(7).toString('hex')}`;
  }

  const order = await paymentsRepo.createOrderRecord({
    userId,
    courseId,
    razorpayOrderId,
    amountPaise,
    currency: 'INR',
    gstAmountPaise,
    status: 'CREATED',
    receiptNumber,
  });

  await recordAuditLog({
    actorId: userId,
    action: 'ORDER_CREATED',
    entityType: 'ORDER',
    entityId: order.id,
    metaJson: { courseId, amountPaise, mode },
  });

  return {
    order: {
      id: order.id,
      razorpayOrderId: order.razorpayOrderId,
      amountPaise: order.amountPaise,
      currency: order.currency,
      gstAmountPaise: order.gstAmountPaise,
      receiptNumber: order.receiptNumber,
      status: order.status,
      courseTitle: course.title,
      courseSlug: course.slug,
    },
    checkout: {
      mode,
      keyId: env.razorpayKeyId || null,
    },
  };
}

/**
 * Verifies the client Razorpay payment signature and records AUTHORIZED payment state
 * before webhook confirmation grants enrolment.
 * @param {string} userId
 * @param {{ razorpayOrderId: string, razorpayPaymentId: string, razorpaySignature: string }} input
 */
export async function verifyClientPaymentSignature(userId, input) {
  const order = await paymentsRepo.findOrderByRazorpayId(input.razorpayOrderId);
  if (!order || order.userId !== userId) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Matching checkout order not found.');
  }

  const payload = `${input.razorpayOrderId}|${input.razorpayPaymentId}`;
  const valid = verifyHmac(payload, input.razorpaySignature, getSignatureSecret());
  if (!valid) {
    throw new AppError(400, 'INVALID_PAYMENT_SIGNATURE', 'Payment signature verification failed.');
  }

  const payment = await paymentsRepo.upsertAuthorizedPayment({
    orderId: order.id,
    razorpayPaymentId: input.razorpayPaymentId,
    razorpaySignature: input.razorpaySignature,
    amountPaise: order.amountPaise,
  });

  return {
    verified: true,
    orderStatus: order.status,
    paymentId: payment.id,
  };
}

/**
 * Verifies Razorpay webhook HMAC signature and processes payment.captured idempotently
 * inside a database transaction (creating Payment, Commission, EducatorEarning, and Enrolment).
 * @param {{ rawBody: string, signatureHeader?: string, eventIdHeader?: string }} params
 * @returns {Promise<{ received: boolean, duplicate?: boolean, status?: string }>}
 */
export async function handleRazorpayWebhook({ rawBody, signatureHeader, eventIdHeader }) {
  if (!signatureHeader || !verifyHmac(rawBody, signatureHeader, getWebhookSecret())) {
    throw new AppError(401, 'WEBHOOK_SIGNATURE_INVALID', 'Invalid Razorpay webhook signature.');
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    throw new AppError(400, 'INVALID_JSON', 'Malformed webhook JSON.');
  }

  const eventType = event?.event || 'unknown';
  const eventId =
    eventIdHeader ||
    event?.payload?.payment?.entity?.id ||
    crypto.createHash('sha256').update(rawBody).digest('hex');

  const existingEvent = await prisma.webhookEvent.findUnique({ where: { eventId } });
  if (existingEvent?.processedAt) {
    return { received: true, duplicate: true };
  }

  if (eventType !== 'payment.captured') {
    await prisma.webhookEvent.upsert({
      where: { eventId },
      update: { processedAt: new Date() },
      create: {
        provider: 'RAZORPAY',
        eventId,
        eventType,
        payloadJson: event,
        processedAt: new Date(),
      },
    });
    return { received: true, status: 'ignored_event' };
  }

  const paymentEntity = event?.payload?.payment?.entity;
  const rzpOrderId = paymentEntity?.order_id;
  const rzpPaymentId = paymentEntity?.id;
  const method = paymentEntity?.method || 'upi';

  if (!rzpOrderId || !rzpPaymentId) {
    throw new AppError(400, 'WEBHOOK_MISSING_ENTITY', 'Webhook missing payment or order ID.');
  }

  const rates = await paymentsRepo.getPlatformRates();

  const result = await prisma.$transaction(async (tx) => {
    const seen = await tx.webhookEvent.findUnique({ where: { eventId } });
    if (seen?.processedAt) {
      return { received: true, duplicate: true };
    }

    const order = await tx.order.findUnique({
      where: { razorpayOrderId: rzpOrderId },
      include: { course: true },
    });
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order referenced by webhook was not found.');
    }

    await tx.webhookEvent.upsert({
      where: { eventId },
      update: { processedAt: new Date(), payloadJson: event },
      create: {
        provider: 'RAZORPAY',
        eventId,
        eventType,
        payloadJson: event,
        processedAt: new Date(),
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: { status: 'PAID' },
    });

    const payment = await tx.payment.upsert({
      where: { razorpayPaymentId: rzpPaymentId },
      update: {
        status: 'CAPTURED',
        method,
        capturedAt: new Date(),
      },
      create: {
        orderId: order.id,
        razorpayPaymentId: rzpPaymentId,
        amountPaise: paymentEntity.amount || order.amountPaise,
        method,
        status: 'CAPTURED',
        capturedAt: new Date(),
      },
    });

    // Ensure commission & educator earnings are recorded only once per payment
    const existingCommission = await tx.commission.findFirst({
      where: { paymentId: payment.id },
    });

    if (!existingCommission) {
      const grossPaise = payment.amountPaise;
      const platformFeePaise = Math.round((grossPaise * rates.platformFeePct) / 100);
      const afterFee = grossPaise - platformFeePaise;
      const tdsPaise = Math.round((afterFee * rates.tdsPct) / 100);
      const educatorNetPaise = Math.max(0, afterFee - tdsPaise);

      const commission = await tx.commission.create({
        data: {
          paymentId: payment.id,
          grossPaise,
          platformFeePct: rates.platformFeePct,
          platformFeePaise,
          tdsPct: rates.tdsPct,
          tdsPaise,
          educatorNetPaise,
        },
      });

      await tx.educatorEarning.create({
        data: {
          educatorId: order.course.educatorId,
          commissionId: commission.id,
          amountPaise: educatorNetPaise,
          status: 'PENDING_SETTLEMENT',
        },
      });
    }

    const expiresAt = order.course.accessPeriodDays
      ? new Date(Date.now() + order.course.accessPeriodDays * 24 * 60 * 60 * 1000)
      : null;

    const existingEnrolment = await tx.enrolment.findUnique({
      where: {
        userId_courseId: { userId: order.userId, courseId: order.courseId },
      },
    });

    const enrolment = existingEnrolment
      ? await tx.enrolment.update({
          where: { id: existingEnrolment.id },
          data: {
            status: 'ACTIVE',
            orderId: order.id,
            enrolledAt: new Date(),
            expiresAt,
          },
        })
      : await tx.enrolment.create({
          data: {
            userId: order.userId,
            courseId: order.courseId,
            orderId: order.id,
            status: 'ACTIVE',
            expiresAt,
          },
        });

    await tx.notification.create({
      data: {
        userId: order.userId,
        type: 'ENROLMENT_CONFIRMED',
        title: `Enrolled in ${order.course.title}`,
        body: `Your payment (${order.receiptNumber}) is confirmed. Start lesson 1 on your Practice Desk.`,
        linkPath: `/learn/${order.course.slug}`,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: order.userId,
        action: 'PAYMENT_CAPTURED_AND_ENROLLED',
        entityType: 'ENROLMENT',
        entityId: enrolment.id,
        metaJson: { orderId: order.id, paymentId: payment.id },
      },
    });

    return { received: true, status: 'enrolled', enrolmentId: enrolment.id };
  });

  return result;
}

/**
 * Local dev/sandbox convenience endpoint that executes signature verification AND dispatches
 * a signed payment.captured webhook payload cleanly when Razorpay live keys are unconfigured.
 * @param {string} userId
 * @param {string} orderId
 */
export async function simulateSandboxPaymentAndWebhook(userId, orderId) {
  if (isRazorpayConfigured() || env.isProduction) {
    throw new AppError(
      403,
      'SANDBOX_DISABLED',
      'Sandbox payment simulation is disabled when live Razorpay keys or production mode are active.'
    );
  }

  const order = await paymentsRepo.findOrderById(orderId);
  if (!order || order.userId !== userId) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
  }

  const razorpayPaymentId = `pay_dev_${crypto.randomBytes(7).toString('hex')}`;
  const razorpaySignature = signHmac(
    `${order.razorpayOrderId}|${razorpayPaymentId}`,
    getSignatureSecret()
  );

  await verifyClientPaymentSignature(userId, {
    razorpayOrderId: order.razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });

  const webhookBody = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: razorpayPaymentId,
          order_id: order.razorpayOrderId,
          amount: order.amountPaise,
          currency: 'INR',
          method: 'upi_sandbox',
        },
      },
    },
  });

  const webhookSig = signHmac(webhookBody, getWebhookSecret());
  return handleRazorpayWebhook({
    rawBody: webhookBody,
    signatureHeader: webhookSig,
    eventIdHeader: `evt_dev_${razorpayPaymentId}`,
  });
}

/**
 * Returns orders and receipts for the authenticated user.
 * @param {string} userId
 */
export async function getMyOrders(userId) {
  return paymentsRepo.listOrdersByUser(userId);
}

/**
 * Lists platform orders and payments for Admin refund & audit management.
 * @param {object} query
 */
export async function getAdminOrders(query) {
  const [total, orders] = await paymentsRepo.listAllOrdersAdmin(query);
  return {
    orders,
    pagination: {
      page: query.page || 1,
      limit: query.limit || 25,
      total,
      totalPages: Math.max(1, Math.ceil(total / (query.limit || 25))),
    },
  };
}

/**
 * Processes an Admin refund via Razorpay (or dev sandbox), revokes active enrolment,
 * reverses pending educator earnings, and writes an immutable audit log inside one DB transaction.
 * @param {string} adminId
 * @param {{ paymentId: string, amountPaise?: number, reason: string }} input
 * @returns {Promise<object>}
 */
export async function processAdminRefund(adminId, input) {
  const payment = await prisma.payment.findUnique({
    where: { id: input.paymentId },
    include: {
      order: { include: { course: true, enrolment: true } },
      commissions: { include: { earnings: true } },
    },
  });

  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found.');
  }
  if (payment.status !== 'CAPTURED') {
    throw new AppError(400, 'PAYMENT_NOT_REFUNDABLE', 'Only captured payments can be refunded.');
  }

  const refundAmountPaise = input.amountPaise || payment.amountPaise;
  if (refundAmountPaise <= 0 || refundAmountPaise > payment.amountPaise) {
    throw new AppError(400, 'INVALID_REFUND_AMOUNT', 'Refund amount exceeds captured payment.');
  }

  let razorpayRefundId;
  if (isRazorpayConfigured() && !payment.razorpayPaymentId.startsWith('pay_dev_')) {
    const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
    const res = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(payment.razorpayPaymentId)}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: refundAmountPaise,
          notes: { reason: input.reason, initiatedBy: adminId },
        }),
      }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.id) {
      throw new AppError(502, 'RAZORPAY_REFUND_FAILED', 'Razorpay refund API call failed.');
    }
    razorpayRefundId = json.id;
  } else {
    razorpayRefundId = `rfnd_dev_${crypto.randomBytes(6).toString('hex')}`;
  }

  const isPartial = refundAmountPaise < payment.amountPaise;

  const refund = await prisma.$transaction(async (tx) => {
    const createdRefund = await tx.refund.create({
      data: {
        paymentId: payment.id,
        razorpayRefundId,
        amountPaise: refundAmountPaise,
        reason: input.reason,
        initiatedBy: adminId,
        status: 'PROCESSED',
        processedAt: new Date(),
      },
    });

    await tx.payment.update({
      where: { id: payment.id },
      data: { status: 'REFUNDED' },
    });

    await tx.order.update({
      where: { id: payment.orderId },
      data: { status: isPartial ? 'PARTIALLY_REFUNDED' : 'REFUNDED' },
    });

    if (payment.order.enrolment) {
      await tx.enrolment.update({
        where: { id: payment.order.enrolment.id },
        data: { status: 'REFUNDED' },
      });
    }

    const commissionIds = payment.commissions.map((c) => c.id);
    if (commissionIds.length > 0) {
      await tx.educatorEarning.updateMany({
        where: { commissionId: { in: commissionIds } },
        data: { status: 'REVERSED' },
      });
    }

    await tx.notification.create({
      data: {
        userId: payment.order.userId,
        type: 'REFUND_PROCESSED',
        title: `Refund processed for ${payment.order.course.title}`,
        body: `INR ${(refundAmountPaise / 100).toFixed(2)} refunded (${razorpayRefundId}). Reason: ${input.reason}`,
        linkPath: '/account',
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'PAYMENT_REFUNDED',
        entityType: 'REFUND',
        entityId: createdRefund.id,
        metaJson: {
          orderId: payment.orderId,
          paymentId: payment.id,
          amountPaise: refundAmountPaise,
          reason: input.reason,
        },
      },
    });

    return createdRefund;
  });

  return refund;
}
