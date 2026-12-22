import * as practiceService from './practice.service.js';

export async function listExercises(req, res) {
  const exercises = await practiceService.listPracticeExercises(req.query, req.user || null);
  res.status(200).json({ exercises });
}

export async function getExercise(req, res) {
  const exercise = await practiceService.getPracticeExercise(req.params.slug, req.user || null);
  res.status(200).json({ exercise });
}

export async function postAttempt(req, res) {
  const result = await practiceService.submitPracticeAttempt(
    req.params.slug,
    req.user.id,
    req.body
  );
  res.status(201).json(result);
}

export async function postExercise(req, res) {
  const exercise = await practiceService.createPracticeExercise(req.user, req.body);
  res.status(201).json({ exercise });
}

export async function listAllExercisesForAdmin(_req, res) {
  const exercises = await practiceService.getAllExercisesForAdmin();
  res.status(200).json({ exercises });
}

export async function listCourseExercisesForBuilder(req, res) {
  const exercises = await practiceService.getCourseExercisesForBuilder(
    req.params.courseId,
    req.user
  );
  res.status(200).json({ exercises });
}

export async function patchExercise(req, res) {
  const exercise = await practiceService.updatePracticeExercise(req.params.id, req.user, req.body);
  res.status(200).json({ exercise });
}

export async function removeExercise(req, res) {
  const result = await practiceService.deletePracticeExercise(req.params.id, req.user);
  res.status(200).json(result);
}
