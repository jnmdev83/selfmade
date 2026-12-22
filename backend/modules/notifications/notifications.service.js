import { AppError } from '../../utils/errors.js';
import * as notifRepo from './notifications.repository.js';

/**
 * Lists in-app notifications and unread count for the authenticated user.
 * @param {string} userId
 */
export async function getMyNotifications(userId) {
  const [unreadCount, notifications] = await notifRepo.listUserNotifications(userId);
  return { unreadCount, notifications };
}

/**
 * Marks a single notification read after checking ownership.
 * @param {string} id
 * @param {string} userId
 */
export async function readOneNotification(id, userId) {
  const notif = await notifRepo.findNotificationById(id);
  if (!notif || notif.userId !== userId) {
    throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
  }
  return notifRepo.markNotificationRead(id);
}

/**
 * Marks all unread notifications read for the authenticated user.
 * @param {string} userId
 */
export async function readAllNotifications(userId) {
  await notifRepo.markAllRead(userId);
  return { markedAllRead: true };
}

/**
 * Returns notification preferences for the authenticated user.
 * @param {string} userId
 */
export async function getNotificationPreferences(userId) {
  return notifRepo.findPreferences(userId);
}

/**
 * Updates notification preferences for the authenticated user.
 * @param {string} userId
 * @param {object} data
 */
export async function saveNotificationPreferences(userId, data) {
  return notifRepo.updatePreferences(userId, data);
}
