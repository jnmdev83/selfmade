import { prisma } from '../../config/db.js';

export function listUserEntries(userId, { style = null, direction = null, q = null } = {}) {
  return prisma.journalEntry.findMany({
    where: {
      userId,
      deletedAt: null,
      ...(style ? { style } : {}),
      ...(direction ? { direction } : {}),
      ...(q
        ? {
            OR: [
              { symbol: { contains: q, mode: 'insensitive' } },
              { setupName: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: [{ tradeDate: 'desc' }, { createdAt: 'desc' }],
    include: {
      attachments: true,
    },
  });
}

export function findEntryById(id) {
  return prisma.journalEntry.findFirst({
    where: { id, deletedAt: null },
    include: { attachments: true },
  });
}

export function createEntryRecord(data, attachments = []) {
  return prisma.journalEntry.create({
    data: {
      ...data,
      ...(attachments.length
        ? {
            attachments: {
              create: attachments.map((a) => ({
                s3Key: a.s3Key,
                mimeType: a.mimeType,
                sizeBytes: a.sizeBytes,
              })),
            },
          }
        : {}),
    },
    include: { attachments: true },
  });
}

export function updateEntryRecord(id, data, newAttachments = []) {
  return prisma.journalEntry.update({
    where: { id },
    data: {
      ...data,
      ...(newAttachments.length
        ? {
            attachments: {
              create: newAttachments.map((a) => ({
                s3Key: a.s3Key,
                mimeType: a.mimeType,
                sizeBytes: a.sizeBytes,
              })),
            },
          }
        : {}),
    },
    include: { attachments: true },
  });
}

export function softDeleteEntry(id) {
  return prisma.journalEntry.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}

export async function listSharedEntriesForEducator(educatorId, { isAdmin = false, studentId = null }) {
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const enrolments = await prisma.enrolment.findMany({
    where: {
      status: 'ACTIVE',
      ...(studentId ? { userId: studentId } : {}),
      course: { deletedAt: null, ...(isAdmin ? {} : { educatorId }) },
    },
    select: { userId: true },
  });
  const studentIds = [...new Set(enrolments.map((e) => e.userId))];
  if (studentIds.length === 0) return [];

  return prisma.journalEntry.findMany({
    where: {
      deletedAt: null,
      isSharedWithEducator: true,
      tradeDate: { lte: cutoff },
      userId: { in: studentIds },
    },
    orderBy: [{ tradeDate: 'desc' }],
    include: {
      user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
      attachments: true,
    },
  });
}
