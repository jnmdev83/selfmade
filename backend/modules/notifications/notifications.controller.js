import * as notifService from './notifications.service.js';

export async function listMine(req, res) {
  const result = await notifService.getMyNotifications(req.user.id);
  res.status(200).json(result);
}

export async function markRead(req, res) {
  const notification = await notifService.readOneNotification(req.params.id, req.user.id);
  res.status(200).json({ notification });
}

export async function markAllRead(req, res) {
  const result = await notifService.readAllNotifications(req.user.id);
  res.status(200).json(result);
}

export async function getPreferences(req, res) {
  const preferences = await notifService.getNotificationPreferences(req.user.id);
  res.status(200).json({ preferences });
}

export async function putPreferences(req, res) {
  const preferences = await notifService.saveNotificationPreferences(req.user.id, req.body);
  res.status(200).json({ preferences });
}
