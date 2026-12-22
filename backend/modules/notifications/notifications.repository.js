import { prisma } from '../../config/db.js';
import { sendEmail } from '../../services/email.service.js';

export function listUserNotifications(userId, limit = 30) {
  return prisma.$transaction([
    prisma.notification.count({ where: { userId, readAt: null } }),
    prisma.notification.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }],
      take: limit,
    }),
  ]);
}

export function findNotificationById(id) {
  return prisma.notification.findUnique({ where: { id } });
}

export function markNotificationRead(id) {
  return prisma.notification.update({
    where: { id },
    data: { readAt: new Date() },
  });
}

export function markAllRead(userId) {
  return prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
}

export function findPreferences(userId) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

export function updatePreferences(userId, data) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    update: data,
    create: { userId, ...data },
  });
}

/**
 * Helper used by live sessions, grading, and certificates to dispatch an in-app
 * notification and (when preference permits) an informational email.
 */
export async function dispatchNotification({ userId, type, title, body, linkPath = null, emailChannel = null }) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, notificationPreference: true },
  });
  if (!user) return null;

  const prefs = user.notificationPreference;
  let created = null;
  if (!prefs || prefs.inAppEnabled) {
    created = await prisma.notification.create({
      data: { userId, type, title, body, linkPath },
    });
  }

  const shouldEmail = emailChannel && (!prefs || Boolean(prefs[emailChannel]));
  if (shouldEmail && user.email) {
    await sendEmail({
      to: user.email,
      subject: `Practice Desk: ${title}`,
      text: `${body}${linkPath ? `\n\nOpen: ${linkPath}` : ''}`,
    }).catch(() => {});
  }

  return created;
}
