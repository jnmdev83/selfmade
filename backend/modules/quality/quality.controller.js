import * as qualityService from './quality.service.js';

export async function listApplications(req, res) {
  const applications = await qualityService.getEducatorApplicationsQueue(req.query);
  res.status(200).json({ applications });
}

export async function getApplication(req, res) {
  const application = await qualityService.getEducatorApplicationDetail(req.params.id);
  res.status(200).json({ application });
}

export async function decideApplication(req, res) {
  const educatorProfile = await qualityService.reviewEducatorApplication(
    req.params.id,
    req.user.id,
    req.body
  );
  res.status(200).json({ educatorProfile });
}

export async function listCourses(req, res) {
  const courses = await qualityService.getCourseReviewQueue(req.query);
  res.status(200).json({ courses });
}

export async function getCourse(req, res) {
  const course = await qualityService.getCourseReviewDetail(req.params.id);
  res.status(200).json({ course });
}

export async function decideCourse(req, res) {
  const course = await qualityService.reviewCourse(req.params.id, req.user.id, req.body);
  res.status(200).json({ course });
}
