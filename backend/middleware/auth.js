import jwt from 'jsonwebtoken';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

/**
 * Loads active user identity and assigned role codes from PostgreSQL.
 * @param {string} userId
 * @returns {Promise<{ id: string, email: string, roles: string[], status: string }|null>}
 */
async function loadActiveUser(userId) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: {
      id: true,
      email: true,
      status: true,
      emailVerifiedAt: true,
      userRoles: {
        select: {
          role: { select: { code: true } },
        },
      },
    },
  });

  if (!user || user.status !== 'ACTIVE') {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    roles: user.userRoles.map((ur) => ur.role.code),
  };
}

/**
 * Extracts Bearer token from Authorization header.
 * @param {import('express').Request} req
 * @returns {string|null}
 */
function extractBearerToken(req) {
  const header = req.get('authorization');
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  return header.slice(7).trim();
}

/**
 * Requires a valid JWT access token and an active, non-deleted user account.
 * Populates req.user = { id, email, roles, status, emailVerifiedAt }.
 */
export async function requireAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtAccessSecret);
    } catch {
      return next(new AppError(401, 'TOKEN_INVALID', 'Your session has expired. Please sign in again.'));
    }

    const activeUser = await loadActiveUser(payload.sub);
    if (!activeUser) {
      return next(new AppError(401, 'ACCOUNT_INACTIVE', 'Account is suspended or unavailable.'));
    }

    req.user = activeUser;
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Populates req.user if a valid Bearer token is present; otherwise continues unauthenticated.
 */
export async function optionalAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      req.user = null;
      return next();
    }
    const payload = jwt.verify(token, env.jwtAccessSecret);
    req.user = await loadActiveUser(payload.sub);
    return next();
  } catch {
    req.user = null;
    return next();
  }
}

/**
 * Server-side RBAC guard requiring at least one of the allowed role codes.
 * @param {...string} allowedRoles
 * @returns {Function}
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
    }

    const hasRole = req.user.roles.some((role) => allowedRoles.includes(role));
    if (!hasRole) {
      return next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.')
      );
    }

    return next();
  };
}
