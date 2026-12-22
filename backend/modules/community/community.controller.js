import * as commService from './community.service.js';

export async function listDiscussions(req, res) {
  const discussions = await commService.getCourseDiscussions(req.params.courseId, req.user);
  res.status(200).json({ discussions });
}

export async function postDiscussion(req, res) {
  const discussion = await commService.createDiscussionThread(
    req.params.courseId,
    req.user,
    req.body
  );
  res.status(201).json({ discussion });
}

export async function postReply(req, res) {
  const reply = await commService.createDiscussionReply(req.params.id, req.user, req.body);
  res.status(201).json({ reply });
}

export async function postLike(req, res) {
  const result = await commService.toggleDiscussionLike(req.params.id, req.user);
  res.status(200).json(result);
}

export async function patchModerate(req, res) {
  const discussion = await commService.moderateDiscussion(req.params.id, req.user, req.body);
  res.status(200).json({ discussion });
}

export async function postReport(req, res) {
  const report = await commService.submitReport(req.user.id, req.body);
  res.status(201).json({ report });
}

export async function getReports(req, res) {
  const reports = await commService.listReports(req.query.status);
  res.status(200).json({ reports });
}

export async function patchReport(req, res) {
  const report = await commService.resolveModerationReport(req.params.id, req.user.id, req.body);
  res.status(200).json({ report });
}
