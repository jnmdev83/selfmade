import * as paymentsService from './payments.service.js';

export async function postOrder(req, res) {
  const result = await paymentsService.createCheckoutOrder(req.user.id, req.body.courseId);
  res.status(201).json(result);
}

export async function postVerify(req, res) {
  const result = await paymentsService.verifyClientPaymentSignature(req.user.id, req.body);
  res.status(200).json(result);
}

export async function postWebhook(req, res) {
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body || {});
  const result = await paymentsService.handleRazorpayWebhook({
    rawBody,
    signatureHeader: req.get('x-razorpay-signature'),
    eventIdHeader: req.get('x-razorpay-event-id'),
  });
  res.status(200).json(result);
}

export async function postSandboxSimulate(req, res) {
  const result = await paymentsService.simulateSandboxPaymentAndWebhook(
    req.user.id,
    req.body.orderId
  );
  res.status(200).json(result);
}

export async function getMyOrders(req, res) {
  const orders = await paymentsService.getMyOrders(req.user.id);
  res.status(200).json({ orders });
}

export async function getAdminOrders(req, res) {
  const result = await paymentsService.getAdminOrders(req.query);
  res.status(200).json(result);
}

export async function postRefund(req, res) {
  const refund = await paymentsService.processAdminRefund(req.user.id, req.body);
  res.status(201).json({ refund });
}
