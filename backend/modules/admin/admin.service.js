import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import * as adminRepo from './admin.repository.js';

/**
 * Searches and paginates platform user accounts for Admin moderation.
 * @param {{ q?: string, role?: string, status?: string, page: number, limit: number }} query
 * @returns {Promise<{ users: Array<object>, pagination: object }>}
 */
export async function listUsers(query) {
  const { total, rows } = await adminRepo.searchUsers(query);
  return {
    users: rows.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.profile?.fullName || '',
      city: u.profile?.city || null,
      status: u.status,
      emailVerifiedAt: u.emailVerifiedAt,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      roles: u.userRoles.map((ur) => ur.role.code),
      educatorStatus: u.educatorProfile?.verificationStatus || null,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/**
 * Suspends or reinstates a user account (cannot self-suspend).
 * @param {string} targetUserId
 * @param {string} actorId
 * @param {'ACTIVE'|'SUSPENDED'} status
 * @param {string} [reason]
 * @returns {Promise<object>}
 */
export async function updateUserStatus(targetUserId, actorId, status, reason) {
  if (targetUserId === actorId && status === 'SUSPENDED') {
    throw new AppError(400, 'CANNOT_SELF_SUSPEND', 'You cannot suspend your own admin account.');
  }

  const target = await adminRepo.findUserById(targetUserId);
  if (!target) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
  }

  const updated = await adminRepo.setUserStatusAndRevokeTokens(targetUserId, status);

  await recordAuditLog({
    actorId,
    action: status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_REINSTATED',
    entityType: 'USER',
    entityId: targetUserId,
    metaJson: { reason: reason || null },
  });

  return updated;
}

/**
 * Assigns an explicit set of role codes to a user account.
 * @param {string} targetUserId
 * @param {string} actorId
 * @param {string[]} roleCodes
 * @returns {Promise<{ userId: string, roles: string[] }>}
 */
export async function updateUserRoles(targetUserId, actorId, roleCodes) {
  const target = await adminRepo.findUserById(targetUserId);
  if (!target) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
  }

  if (targetUserId === actorId && !roleCodes.includes('ADMIN')) {
    throw new AppError(400, 'CANNOT_REMOVE_OWN_ADMIN', 'You cannot remove your own ADMIN role.');
  }

  const roles = await prisma.role.findMany({
    where: { code: { in: roleCodes } },
  });

  if (roles.length !== roleCodes.length) {
    throw new AppError(400, 'INVALID_ROLE', 'One or more specified roles do not exist.');
  }

  const assigned = await adminRepo.replaceUserRoles(
    targetUserId,
    roles.map((r) => r.id),
    actorId
  );

  await recordAuditLog({
    actorId,
    action: 'USER_ROLES_UPDATED',
    entityType: 'USER',
    entityId: targetUserId,
    metaJson: { roles: roleCodes },
  });

  return {
    userId: targetUserId,
    roles: assigned.map((ur) => ur.role.code),
  };
}

/**
 * Creates a new course category.
 * @param {string} actorId
 * @param {{ name: string, slug: string, description?: string, sortOrder?: number }} input
 * @returns {Promise<object>}
 */
export async function createCategory(actorId, input) {
  const category = await adminRepo.createCategoryRecord({
    name: input.name,
    slug: input.slug.toLowerCase(),
    description: input.description ? input.description.trim() : null,
    imageUrl: input.imageUrl ? input.imageUrl.trim() : null,
    accentColor: input.accentColor ? input.accentColor.trim() : null,
    sortOrder: input.sortOrder ?? 0,
  });

  await recordAuditLog({
    actorId,
    action: 'CATEGORY_CREATED',
    entityType: 'CATEGORY',
    entityId: category.id,
  });

  return category;
}

/**
 * Updates an existing category's name, description, artwork, accent color, or sort order.
 * @param {string} categoryId
 * @param {string} actorId
 * @param {object} input
 * @returns {Promise<object>}
 */
export async function updateCategory(categoryId, actorId, input) {
  const patch = { ...input };
  if (patch.slug !== undefined) patch.slug = patch.slug.toLowerCase();
  if (patch.description !== undefined) patch.description = patch.description ? patch.description.trim() : null;
  if (patch.imageUrl !== undefined) patch.imageUrl = patch.imageUrl ? patch.imageUrl.trim() : null;
  if (patch.accentColor !== undefined) patch.accentColor = patch.accentColor ? patch.accentColor.trim() : null;

  const category = await adminRepo.updateCategoryRecord(categoryId, patch);
  await recordAuditLog({
    actorId,
    action: 'CATEGORY_UPDATED',
    entityType: 'CATEGORY',
    entityId: categoryId,
  });
  return category;
}

/**
 * Toggles whether a published course is featured on the catalogue & home page.
 * @param {string} courseId
 * @param {string} actorId
 * @param {boolean} isFeatured
 * @returns {Promise<object>}
 */
export async function toggleCourseFeatured(courseId, actorId, isFeatured) {
  const updated = await adminRepo.setCourseFeaturedFlag(courseId, isFeatured);
  await recordAuditLog({
    actorId,
    action: 'COURSE_FEATURED_UPDATED',
    entityType: 'COURSE',
    entityId: courseId,
    metaJson: { isFeatured },
  });
  return updated;
}

/**
 * Lists active users available for admin profile impersonation.
 * @param {{ q?: string, limit?: number }} query
 */
export async function listImpersonationCandidates(query) {
  const rows = await adminRepo.listActiveImpersonationCandidates({
    q: query.q || '',
    limit: query.limit || 50,
  });
  return {
    users: rows.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.profile?.fullName || '',
      city: u.profile?.city || null,
      roles: u.userRoles.map((ur) => ur.role.code),
      educatorStatus: u.educatorProfile?.verificationStatus || null,
    })),
  };
}

/**
 * Validates and audit-logs an admin starting profile impersonation.
 * @param {string} actorId
 * @param {string} targetUserId
 * @param {string|null} [ipAddress]
 */
export async function startImpersonation(actorId, targetUserId, ipAddress = null) {
  if (actorId === targetUserId) {
    throw new AppError(400, 'CANNOT_IMPERSONATE_SELF', 'You are already signed in as this account.');
  }

  const target = await adminRepo.findUserById(targetUserId);
  if (!target || target.status !== 'ACTIVE') {
    throw new AppError(
      404,
      'IMPERSONATION_TARGET_UNAVAILABLE',
      'Only active accounts can be impersonated.'
    );
  }

  const targetRoles = target.userRoles.map((ur) => ur.role.code);

  await recordAuditLog({
    actorId,
    action: 'ADMIN_IMPERSONATION_STARTED',
    entityType: 'USER',
    entityId: target.id,
    ipAddress,
    metaJson: { targetEmail: target.email, targetRoles },
  });

  return {
    target: {
      id: target.id,
      email: target.email,
      fullName: target.profile?.fullName || '',
      city: target.profile?.city || null,
      roles: targetRoles,
      educatorStatus: target.educatorProfile?.verificationStatus || null,
    },
  };
}

/**
 * Audit-logs an admin exiting profile impersonation.
 * @param {string} actorId
 * @param {string|null} [targetUserId]
 * @param {string|null} [ipAddress]
 */
export async function stopImpersonation(actorId, targetUserId = null, ipAddress = null) {
  await recordAuditLog({
    actorId,
    action: 'ADMIN_IMPERSONATION_STOPPED',
    entityType: 'USER',
    entityId: targetUserId || actorId,
    ipAddress,
    metaJson: targetUserId ? { targetUserId } : null,
  });
  return { stopped: true };
}
