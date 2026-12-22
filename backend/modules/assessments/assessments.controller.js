import * as assessService from './assessments.service.js';

export async function listAssignments(req, res) {
  const assignments = await assessService.getCourseAssignments(req.params.courseId, req.user);
  res.status(200).json({ assignments });
}

export async function postAssignment(req, res) {
  const assignment = await assessService.createCourseAssignment(
    req.params.courseId,
    req.user,
    req.body
  );
  res.status(201).json({ assignment });
}

export async function postSubmission(req, res) {
  const submission = await assessService.submitAssignmentWork(req.params.id, req.user, req.body);
  res.status(200).json({ submission });
}

export async function getGradingQueue(req, res) {
  const submissions = await assessService.getEducatorGradingQueue(req.user, req.query);
  res.status(200).json({ submissions });
}

export async function postEvaluation(req, res) {
  const result = await assessService.evaluateSubmission(req.params.id, req.user, req.body);
  res.status(201).json(result);
}

export async function listQuizzes(req, res) {
  const quizzes = await assessService.getCourseQuizzes(req.params.courseId, req.user);
  res.status(200).json({ quizzes });
}

export async function postQuiz(req, res) {
  const quiz = await assessService.createCourseQuiz(req.params.courseId, req.user, req.body);
  res.status(201).json({ quiz });
}

export async function postQuizAttemptStart(req, res) {
  const result = await assessService.startQuizAttempt(req.params.id, req.user);
  res.status(201).json(result);
}

export async function postQuizAttemptSubmit(req, res) {
  const attempt = await assessService.submitQuizAttempt(req.params.id, req.user, req.body);
  res.status(200).json({ attempt });
}

export async function getQuizGradingQueue(req, res) {
  const attempts = await assessService.getDescriptiveQuizQueue(req.user);
  res.status(200).json({ attempts });
}

export async function postQuizAttemptGrade(req, res) {
  const attempt = await assessService.gradeDescriptiveQuizAttempt(
    req.params.id,
    req.user,
    req.body
  );
  res.status(200).json({ attempt });
}
