import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import * as usersRepo from './users.repository.js';

/**
 * Returns the authenticated user's profile, roles, educator status, and preferences.
 * @param {string} userId
 * @returns {Promise<object>}
 */
export async function getMyAccount(userId) {
  const user = await usersRepo.findUserDetailById(userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Account not found.');
  }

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
 * Updates the authenticated user's profile fields.
 * @param {string} userId
 * @param {object} data
 * @returns {Promise<object>}
 */
export async function updateMyProfile(userId, data) {
  const updated = await usersRepo.updateProfileByUserId(userId, data);
  return updated;
}

/**
 * Exports all personal profile, role, and consent records for DPDP portability.
 * @param {string} userId
 * @returns {Promise<object>}
 */
export async function exportMyPersonalData(userId) {
  const data = await usersRepo.exportPersonalDataByUserId(userId);
  if (!data) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Account not found.');
  }

  await recordAuditLog({
    actorId: userId,
    action: 'DPDP_DATA_EXPORTED',
    entityType: 'USER',
    entityId: userId,
  });

  return {
    exportedAt: new Date().toISOString(),
    account: data,
  };
}

/**
 * Soft-deletes and anonymises the authenticated user's account under DPDP erasure rights.
 * @param {string} userId
 * @param {string} [ipAddress]
 * @returns {Promise<{ deleted: boolean }>}
 */
export async function deleteMyAccount(userId, ipAddress = null) {
  const anonymisedEmail = `deleted-${userId}@redacted.invalid`;
  await usersRepo.softDeleteAndAnonymiseUser(userId, anonymisedEmail);

  await recordAuditLog({
    actorId: null,
    action: 'DPDP_ACCOUNT_DELETED',
    entityType: 'USER',
    entityId: userId,
    ipAddress,
  });

  return { deleted: true };
}
