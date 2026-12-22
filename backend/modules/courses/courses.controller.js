import * as coursesService from './courses.service.js';

export async function listCategories(_req, res) {
  const categories = await coursesService.getCategories();
  res.status(200).json({ categories });
}

export async function listCatalogue(req, res) {
  const result = await coursesService.getPublishedCatalogue(req.query);
  res.status(200).json(result);
}

export async function getProgrammeDetail(req, res) {
  const course = await coursesService.getPublishedProgrammeDetail(req.params.slug);
  res.status(200).json({ course });
}

export async function listMyCourses(req, res) {
  const courses = await coursesService.getMyCourses(req.user);
  res.status(200).json({ courses });
}

export async function getCourseBuilder(req, res) {
  const course = await coursesService.getCourseForBuilder(req.params.id, req.user);
  res.status(200).json({ course });
}

export async function createCourse(req, res) {
  const course = await coursesService.createCourse(req.user, req.body);
  res.status(201).json({ course });
}

export async function updateCourse(req, res) {
  const course = await coursesService.updateCourse(req.params.id, req.user, req.body);
  res.status(200).json({ course });
}

export async function putPrerequisites(req, res) {
  const prerequisites = await coursesService.setCoursePrerequisites(
    req.params.id,
    req.user,
    req.body.prerequisiteCourseIds
  );
  res.status(200).json({ prerequisites });
}

export async function submitCourse(req, res) {
  const course = await coursesService.submitCourseForReview(req.params.id, req.user);
  res.status(200).json({ course });
}

export async function addModule(req, res) {
  const module = await coursesService.addModule(req.params.id, req.user, req.body);
  res.status(201).json({ module });
}

export async function updateModule(req, res) {
  const module = await coursesService.updateModule(req.params.moduleId, req.user, req.body);
  res.status(200).json({ module });
}

export async function deleteModule(req, res) {
  const result = await coursesService.deleteModule(req.params.moduleId, req.user);
  res.status(200).json(result);
}

export async function reorderModules(req, res) {
  const result = await coursesService.reorderCourseModules(
    req.params.id,
    req.user,
    req.body.moduleIds
  );
  res.status(200).json(result);
}

export async function addLesson(req, res) {
  const lesson = await coursesService.addLesson(req.params.moduleId, req.user, req.body);
  res.status(201).json({ lesson });
}

export async function updateLesson(req, res) {
  const lesson = await coursesService.updateLesson(req.params.lessonId, req.user, req.body);
  res.status(200).json({ lesson });
}

export async function deleteLesson(req, res) {
  const result = await coursesService.deleteLesson(req.params.lessonId, req.user);
  res.status(200).json(result);
}

export async function reorderLessons(req, res) {
  const result = await coursesService.reorderModuleLessons(
    req.params.moduleId,
    req.user,
    req.body.lessonIds
  );
  res.status(200).json(result);
}

export async function addResource(req, res) {
  const resource = await coursesService.attachLessonResource(
    req.params.lessonId,
    req.user,
    req.body
  );
  res.status(201).json({ resource });
}
