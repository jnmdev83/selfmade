import * as learningService from './learning.service.js';
import * as videoService from '../video/video.service.js';

export async function postFreeEnrolment(req, res) {
  const result = await learningService.enrolFreeCourse(req.user.id, req.body.courseId);
  res.status(result.alreadyEnrolled ? 200 : 201).json(result);
}

export async function getMyLearningCourses(req, res) {
  const courses = await learningService.getStudentLearningCourses(req.user.id);
  res.status(200).json({ courses });
}

export async function getMyLearningHome(req, res) {
  const agenda = await learningService.getStudentLearningHome(req.user.id);
  res.status(200).json(agenda);
}

export async function getClassroom(req, res) {
  const classroom = await learningService.getCourseClassroom(req.params.slug, req.user);
  res.status(200).json(classroom);
}

export async function getLessonPlayback(req, res) {
  const playback = await videoService.getLessonPlayback(req.params.id, req.user);
  res.status(200).json({ playback });
}

export async function putLessonProgress(req, res) {
  const progress = await learningService.updateLessonProgress(req.params.id, req.user.id, req.body);
  res.status(200).json({ progress });
}

export async function getLessonNote(req, res) {
  const note = await learningService.getPrivateLessonNote(req.params.id, req.user);
  res.status(200).json({ note });
}

export async function putLessonNote(req, res) {
  const note = await learningService.savePrivateLessonNote(
    req.params.id,
    req.user,
    req.body.content
  );
  res.status(200).json({ note });
}
