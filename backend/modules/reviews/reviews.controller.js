import * as reviewsService from './reviews.service.js';

export async function listReviews(req, res) {
  const data = await reviewsService.getCourseReviews(req.params.courseId, req.user || null);
  res.status(200).json(data);
}

export async function postReview(req, res) {
  const review = await reviewsService.upsertCourseReview(req.params.courseId, req.user, req.body);
  res.status(201).json({ review });
}

export async function deleteReview(req, res) {
  const result = await reviewsService.deleteOrHideReview(req.params.id, req.user);
  res.status(200).json(result);
}

export async function listCourseReviewsForStaff(req, res) {
  const data = await reviewsService.getCourseReviewsForStaff(req.params.courseId, req.user);
  res.status(200).json(data);
}

export async function patchReviewVisibility(req, res) {
  const result = await reviewsService.setReviewVisibility(
    req.params.id,
    req.user,
    req.body.isHidden
  );
  res.status(200).json(result);
}
