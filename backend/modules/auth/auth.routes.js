import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { authRateLimiter, requireCsrfProtection } from '../../middleware/security.js';
import { requireSupabaseToken } from '../../middleware/auth.js';
import * as controller from './auth.controller.js';

const router = Router();

const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters.')
  .max(128)
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must include at least one number.');

const registerSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: passwordSchema,
  fullName: z.string().trim().min(2, 'Enter your full name.').max(120),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter date of birth as YYYY-MM-DD.'),
  preferredLanguage: z.string().trim().min(2).max(40).optional(),
  dpdpConsent: z.literal(true, {
    errorMap: () => ({ message: 'DPDP privacy consent is required.' }),
  }),
  riskDisclaimerAccepted: z.literal(true, {
    errorMap: () => ({ message: 'You must acknowledge the educational risk disclaimer.' }),
  }),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

const tokenOnlySchema = z.object({
  token: z.string().min(16, 'Invalid token.'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Invalid reset token.'),
  newPassword: passwordSchema,
});

router.post(
  '/register',
  authRateLimiter,
  validate({ body: registerSchema }),
  asyncHandler(controller.register)
);

router.post(
  '/verify-email',
  authRateLimiter,
  validate({ body: tokenOnlySchema }),
  asyncHandler(controller.verifyEmail)
);

router.post(
  '/login',
  authRateLimiter,
  validate({ body: loginSchema }),
  asyncHandler(controller.login)
);

router.post('/refresh', requireCsrfProtection, asyncHandler(controller.refresh));

router.post('/logout', requireCsrfProtection, asyncHandler(controller.logout));

router.post(
  '/forgot-password',
  authRateLimiter,
  validate({ body: forgotPasswordSchema }),
  asyncHandler(controller.forgotPassword)
);

const supabaseSyncSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(120),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter date of birth as YYYY-MM-DD.'),
  preferredLanguage: z.string().trim().min(2).max(40).optional(),
  dpdpConsent: z.literal(true, {
    errorMap: () => ({ message: 'DPDP privacy consent is required.' }),
  }),
  riskDisclaimerAccepted: z.literal(true, {
    errorMap: () => ({ message: 'You must acknowledge the educational risk disclaimer.' }),
  }),
});

router.post(
  '/reset-password',
  authRateLimiter,
  validate({ body: resetPasswordSchema }),
  asyncHandler(controller.resetPassword)
);

router.post(
  '/supabase/sync',
  authRateLimiter,
  requireSupabaseToken,
  validate({ body: supabaseSyncSchema }),
  asyncHandler(controller.syncSupabase)
);

export default router;
