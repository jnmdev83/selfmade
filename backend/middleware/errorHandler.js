import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

/**
 * Handles unmatched API routes with a uniform 404 payload.
 */
export function notFoundHandler(_req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'The requested endpoint does not exist.',
    },
  });
}

/**
 * Express global error handler translating AppError and unexpected errors into JSON.
 */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.fields ? { fields: err.fields } : {}),
      },
    });
  }

  if (err?.code === 'P2002') {
    return res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'A record with those unique details already exists.',
      },
    });
  }

  if (!env.isProduction) {
    console.error('[api-error]', err);
  }

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on the server. Please try again.',
    },
  });
}
