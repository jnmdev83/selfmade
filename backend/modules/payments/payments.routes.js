import express, { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './payments.controller.js';

const router = Router();

const createOrderSchema = z.object({
  courseId: z.string().uuid('Valid course ID is required.'),
});

const verifySchema = z.object({
  razorpayOrderId: z.string().trim().min(5),
  razorpayPaymentId: z.string().trim().min(5),
  razorpaySignature: z.string().trim().min(10),
});

const sandboxSchema = z.object({
  orderId: z.string().uuid('Valid order ID is required.'),
});

const adminOrdersQuerySchema = z.object({
  status: z.enum(['CREATED', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});

const refundSchema = z.object({
  paymentId: z.string().uuid('Valid payment ID is required.'),
  amountPaise: z.number().int().positive().optional(),
  reason: z.string().trim().min(5, 'Provide a refund reason.').max(500),
});

router.post(
  '/webhooks/razorpay',
  express.raw({ type: 'application/json', limit: '1mb' }),
  asyncHandler(controller.postWebhook)
);

router.post('/orders', requireAuth, validate({ body: createOrderSchema }), asyncHandler(controller.postOrder));
router.post('/verify', requireAuth, validate({ body: verifySchema }), asyncHandler(controller.postVerify));
router.post(
  '/dev-simulate-webhook',
  requireAuth,
  validate({ body: sandboxSchema }),
  asyncHandler(controller.postSandboxSimulate)
);
router.get('/my-orders', requireAuth, asyncHandler(controller.getMyOrders));

router.get(
  '/admin/orders',
  requireAuth,
  requireRole('ADMIN'),
  validate({ query: adminOrdersQuerySchema }),
  asyncHandler(controller.getAdminOrders)
);
router.post(
  '/refunds',
  requireAuth,
  requireRole('ADMIN'),
  validate({ body: refundSchema }),
  asyncHandler(controller.postRefund)
);

export default router;
