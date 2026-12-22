import { prisma } from '../config/db.js';

/**
 * Writes an immutable audit log entry for security- and compliance-sensitive actions.
 * @param {object} params
 * @param {string|null} [params.actorId]
 * @param {string} params.action
 * @param {string} params.entityType
 * @param {string|null} [params.entityId]
 * @param {object|null} [params.metaJson]
 * @param {string|null} [params.ipAddress]
 * @param {import('@prisma/client').Prisma.TransactionClient} [params.tx]
 * @returns {Promise<object>}
 */
export async function recordAuditLog({
  actorId = null,
  action,
  entityType,
  entityId = null,
  metaJson = null,
  ipAddress = null,
  tx = prisma,
}) {
  return tx.auditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId,
      metaJson,
      ipAddress,
    },
  });
}
