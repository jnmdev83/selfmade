import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

/**
 * General API rate limiter. Bypasses local dev/test traffic cleanly and leaves
 * generous headroom in production so normal browsing never triggers 429s.
 */
export const generalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isProduction ? 1500 : 10000,
  skip: (req) => !env.isProduction || req.path === '/api/v1/health',
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please wait a few minutes and try again.',
    },
  },
});

/**
 * Stricter rate limiter for login, registration, and password reset endpoints.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isProduction ? 60 : 500,
  skip: () => env.nodeEnv === 'test',
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'AUTH_RATE_LIMITED',
      message: 'Too many authentication attempts. Please try again later.',
    },
  },
});

/**
 * Verifies CSRF protection on cookie-authenticated endpoints by requiring
 * both a matching Origin/Referer (when present) and a custom X-Requested-With header.
 * @param {import('express').Request} req
 * @param {import('express').Response} _res
 * @param {Function} next
 */
export function requireCsrfProtection(req, _res, next) {
  const origin = req.get('origin');
  if (origin && !env.allowedOrigins.includes(origin)) {
    return next(new AppError(403, 'CSRF_ORIGIN_MISMATCH', 'Request origin is not permitted.'));
  }

  const requestedWith = req.get('x-requested-with');
  if (requestedWith !== 'PracticeDesk') {
    return next(new AppError(403, 'CSRF_HEADER_MISSING', 'Missing required security header.'));
  }

  return next();
}
