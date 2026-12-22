import * as mentorService from './mentorship.service.js';

export async function getSlots(req, res) {
  const slots = await mentorService.listAvailableSlots(req.query, req.user || null);
  res.status(200).json({ slots });
}

export async function getMyOverview(req, res) {
  const data = await mentorService.getMyMentorshipOverview(req.user);
  res.status(200).json(data);
}

export async function postSlot(req, res) {
  const slot = await mentorService.createMentorshipSlot(req.user, req.body);
  res.status(201).json({ slot });
}

export async function postBooking(req, res) {
  const booking = await mentorService.bookMentorshipSlot(req.params.id, req.user, req.body);
  res.status(201).json({ booking });
}

export async function patchBooking(req, res) {
  const booking = await mentorService.updateMentorshipBooking(req.params.id, req.user, req.body);
  res.status(200).json({ booking });
}
