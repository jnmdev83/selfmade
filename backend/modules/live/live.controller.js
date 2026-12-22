import * as liveService from './live.service.js';

export async function listSessions(req, res) {
  const sessions = await liveService.getCourseLiveSessions(req.params.courseId, req.user);
  res.status(200).json({ sessions });
}

export async function createSession(req, res) {
  const session = await liveService.scheduleLiveSession(req.params.courseId, req.user, req.body);
  res.status(201).json({ session });
}

export async function patchSession(req, res) {
  const session = await liveService.updateLiveSession(req.params.id, req.user, req.body);
  res.status(200).json({ session });
}

export async function postAttendance(req, res) {
  const result = await liveService.recordAttendanceOrReminder(req.params.id, req.user, req.body);
  res.status(200).json(result);
}
