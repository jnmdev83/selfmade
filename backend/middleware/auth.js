import jwt from 'jsonwebtoken';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import {
  isSupabaseIssuer,
  isSupabaseJwtConfigured,
  verifySupabaseAccessToken,
} from '../utils/supabase-jwt.js';

const ACTIVE_USER_SELECT = {
  id: true,
  email: true,
  status: true,
  emailVerifiedAt: true,
  userRoles: {
    select: {
      role: { select: { code: true } },
    },
  },
};

function mapActiveUser(user) {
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
 * Loads active user identity and assigned role codes from PostgreSQL by ID.
 * @param {string} userId
 */
async function loadActiveUser(userId) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: ACTIVE_USER_SELECT,
  });
  return mapActiveUser(user);
}

/**
 * Maps a verified Supabase identity onto an existing Prisma User record by UUID first,
 * then by normalized email (preserving existing seeded records and foreign keys).
 * Returns { exists, activeUser }. Roles always come strictly from PostgreSQL.
 * @param {{ id: string, email: string }} supabaseUser
 */
async function loadPrismaUserForSupabase(supabaseUser) {
  let user = await prisma.user.findUnique({
    where: { id: supabaseUser.id },
    select: { ...ACTIVE_USER_SELECT, deletedAt: true },
  });

  if (!user && supabaseUser.email) {
    user = await prisma.user.findFirst({
      where: { email: supabaseUser.email.toLowerCase(), deletedAt: null },
      select: { ...ACTIVE_USER_SELECT, deletedAt: true },
    });
  }

  if (!user) {
    return { exists: false, activeUser: null };
  }
  if (user.deletedAt || user.status !== 'ACTIVE') {
    return { exists: true, activeUser: null };
  }

  return { exists: true, activeUser: mapActiveUser(user) };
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
 * Requires a valid JWT access token (Supabase Auth JWKS/HS256 or legacy Express JWT
 * when SUPABASE_AUTH_REQUIRED is false) and an active, non-deleted Prisma user account.
 * Populates req.user = { id, email, roles, status, emailVerifiedAt }.
 */
export async function requireAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
    }

    if (isSupabaseJwtConfigured() && isSupabaseIssuer(token)) {
      let supaUser;
      try {
        supaUser = await verifySupabaseAccessToken(token);
      } catch {
        return next(
          new AppError(401, 'TOKEN_INVALID', 'Your session has expired. Please sign in again.')
        );
      }

      const { exists, activeUser } = await loadPrismaUserForSupabase(supaUser);
      if (!exists) {
        return next(
          new AppError(
            403,
            'PROFILE_NOT_SYNCED',
            'Complete your 18+ profile and DPDP consent to continue.'
          )
        );
      }
      if (!activeUser) {
        return next(new AppError(401, 'ACCOUNT_INACTIVE', 'Account is suspended or unavailable.'));
      }

      req.user = activeUser;
      req.authProvider = 'supabase';
      return next();
    }

    if (env.supabaseAuthRequired) {
      return next(
        new AppError(401, 'TOKEN_INVALID', 'Please sign in with Supabase Auth to continue.')
      );
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtAccessSecret);
    } catch {
      return next(
        new AppError(401, 'TOKEN_INVALID', 'Your session has expired. Please sign in again.')
      );
    }

    const activeUser = await loadActiveUser(payload.sub);
    if (!activeUser) {
      return next(new AppError(401, 'ACCOUNT_INACTIVE', 'Account is suspended or unavailable.'));
    }

    req.user = activeUser;
    req.authProvider = 'legacy';
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Requires strictly a cryptographically verified Supabase Auth access token.
 * Used by POST /api/v1/auth/supabase/sync to provision a linked Prisma User row.
 */
export async function requireSupabaseToken(req, _res, next) {
  try {
    if (!isSupabaseJwtConfigured()) {
      return next(
        new AppError(
          503,
          'SUPABASE_NOT_CONFIGURED',
          'Supabase Auth is not configured on this server.'
        )
      );
    }

    const token = extractBearerToken(req);
    if (!token || !isSupabaseIssuer(token)) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Valid Supabase access token is required.'));
    }

    let supaUser;
    try {
      supaUser = await verifySupabaseAccessToken(token);
    } catch {
      return next(
        new AppError(401, 'TOKEN_INVALID', 'Your Supabase session is invalid or expired.')
      );
    }

    if (!supaUser.email) {
      return next(
        new AppError(400, 'EMAIL_REQUIRED', 'Supabase account must have a verified email address.')
      );
    }

    req.supabaseUser = supaUser;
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

    if (isSupabaseJwtConfigured() && isSupabaseIssuer(token)) {
      const supaUser = await verifySupabaseAccessToken(token);
      const { activeUser } = await loadPrismaUserForSupabase(supaUser);
      req.user = activeUser;
      return next();
    }

    if (env.supabaseAuthRequired) {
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
