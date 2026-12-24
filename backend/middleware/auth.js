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

const ACCOUNT_USER_SELECT = {
  ...ACTIVE_USER_SELECT,
  dateOfBirth: true,
  lastLoginAt: true,
  createdAt: true,
  profile: true,
  educatorProfile: {
    select: {
      id: true,
      headline: true,
      verificationStatus: true,
      verifiedAt: true,
    },
  },
  notificationPreference: true,
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUsersMeGetRequest(req) {
  return Boolean(
    req &&
      req.method === 'GET' &&
      /^\/api\/v1\/users\/me(?:\?.*)?$/.test(req.originalUrl || '')
  );
}

function isImpersonationControlRequest(req) {
  return Boolean(
    req && /^\/api\/v1\/admin\/impersonate(?:\/|$|\?)/.test(req.originalUrl || '')
  );
}

/**
 * Resolves an optional `X-Impersonate-User-Id` header strictly for real ADMIN callers.
 * Control routes under `/api/v1/admin/impersonate/*` always operate as the real admin.
 */
async function resolveImpersonation(req, realUser, realAccount, includeAccount) {
  req.realUser = realUser;
  const rawTargetId = req.get('x-impersonate-user-id')?.trim();

  if (!rawTargetId || isImpersonationControlRequest(req)) {
    req.user = realUser;
    if (realAccount) {
      req.authAccount = realAccount;
    }
    return null;
  }

  if (!realUser.roles.includes('ADMIN')) {
    return new AppError(
      403,
      'IMPERSONATION_FORBIDDEN',
      'Only platform administrators can impersonate other users.'
    );
  }

  if (!UUID_REGEX.test(rawTargetId)) {
    return new AppError(400, 'INVALID_IMPERSONATION_TARGET', 'Invalid user ID for impersonation.');
  }

  if (rawTargetId === realUser.id) {
    req.user = realUser;
    if (realAccount) {
      req.authAccount = realAccount;
    }
    return null;
  }

  const { activeUser: targetUser, account: targetAccount } = await loadActiveUser(
    rawTargetId,
    includeAccount
  );
  if (!targetUser) {
    return new AppError(
      404,
      'IMPERSONATION_TARGET_UNAVAILABLE',
      'The selected profile is suspended, deleted, or does not exist.'
    );
  }

  req.user = targetUser;
  if (targetAccount) {
    req.authAccount = targetAccount;
  }
  req.impersonation = {
    active: true,
    actorId: realUser.id,
    actorEmail: realUser.email,
    targetUserId: targetUser.id,
  };
  return null;
}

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

function mapAccountDto(user) {
  return {
    id: user.id,
    email: user.email,
    status: user.status,
    dateOfBirth: user.dateOfBirth,
    emailVerifiedAt: user.emailVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    roles: user.userRoles.map((ur) => ur.role.code),
    profile: user.profile,
    educatorProfile: user.educatorProfile,
    notificationPreference: user.notificationPreference,
  };
}

/**
 * Loads active user identity and assigned role codes from PostgreSQL by ID.
 * When `includeAccount` is true, also returns the full `/users/me` DTO from the same query.
 * @param {string} userId
 * @param {boolean} [includeAccount=false]
 */
async function loadActiveUser(userId, includeAccount = false) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: includeAccount ? ACCOUNT_USER_SELECT : ACTIVE_USER_SELECT,
  });
  const activeUser = mapActiveUser(user);
  return {
    activeUser,
    account: activeUser && includeAccount ? mapAccountDto(user) : null,
  };
}

/**
 * Maps a verified Supabase identity onto an existing Prisma User record in ONE query
 * (`OR: [{ id }, { email }]`), preferring exact UUID match first, then non-deleted email match.
 * When `includeAccount` is true, reuses that same query to populate the `/users/me` DTO.
 * Roles always come strictly from PostgreSQL.
 * @param {{ id: string, email: string }} supabaseUser
 * @param {boolean} [includeAccount=false]
 */
async function loadPrismaUserForSupabase(supabaseUser, includeAccount = false) {
  const normalizedEmail = supabaseUser.email ? supabaseUser.email.toLowerCase() : '';
  const where = normalizedEmail
    ? {
        OR: [
          { id: supabaseUser.id },
          { email: normalizedEmail, deletedAt: null },
        ],
      }
    : { id: supabaseUser.id };

  const matches = await prisma.user.findMany({
    where,
    take: 2,
    select: {
      ...(includeAccount ? ACCOUNT_USER_SELECT : ACTIVE_USER_SELECT),
      deletedAt: true,
    },
  });

  const user =
    matches.find((row) => row.id === supabaseUser.id) ||
    matches.find((row) => !row.deletedAt) ||
    null;

  if (!user) {
    return { exists: false, activeUser: null, account: null };
  }
  if (user.deletedAt || user.status !== 'ACTIVE') {
    return { exists: true, activeUser: null, account: null };
  }

  return {
    exists: true,
    activeUser: mapActiveUser(user),
    account: includeAccount ? mapAccountDto(user) : null,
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

    const includeAccount = isUsersMeGetRequest(req);

    if (isSupabaseJwtConfigured() && isSupabaseIssuer(token)) {
      let supaUser;
      try {
        supaUser = await verifySupabaseAccessToken(token);
      } catch {
        return next(
          new AppError(401, 'TOKEN_INVALID', 'Your session has expired. Please sign in again.')
        );
      }

      const { exists, activeUser, account } = await loadPrismaUserForSupabase(
        supaUser,
        includeAccount
      );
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

      const impError = await resolveImpersonation(req, activeUser, account, includeAccount);
      if (impError) {
        return next(impError);
      }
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

    const { activeUser, account } = await loadActiveUser(payload.sub, includeAccount);
    if (!activeUser) {
      return next(new AppError(401, 'ACCOUNT_INACTIVE', 'Account is suspended or unavailable.'));
    }

    const impError = await resolveImpersonation(req, activeUser, account, includeAccount);
    if (impError) {
      return next(impError);
    }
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
    const { activeUser } = await loadActiveUser(payload.sub);
    req.user = activeUser;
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
