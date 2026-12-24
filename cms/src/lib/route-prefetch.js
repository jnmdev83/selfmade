import { prefetchApiGet } from './api-client';

const ROUTE_PREFETCH_MAP = {
  '/': [
    { path: '/studio/overview' },
    { path: '/educators/me/profile' },
  ],
  '/courses': [
    { path: '/courses/mine' },
    { path: '/categories', options: { skipAuthRefresh: true } },
  ],
  '/batches': [
    { path: '/batches?' },
    { path: '/courses/mine' },
  ],
  '/webinars': [
    { path: '/webinars/manage/list' },
  ],
  '/students': [
    { path: '/studio/students?' },
    { path: '/journal/shared' },
  ],
  '/grading': [
    { path: '/assessments/grading-queue?status=SUBMITTED' },
    { path: '/assessments/quiz-attempts/queue' },
  ],
  '/mentorship': [
    { path: '/mentorship/my' },
  ],
  '/revenue': [
    { path: '/revenue/educator/overview' },
  ],
  '/mentor-profile': [
    { path: '/educators/me/profile' },
  ],
  '/quality': [
    { path: '/quality/educator-applications' },
    { path: '/quality/courses' },
  ],
  '/seo': [
    { path: '/admin/seo' },
  ],
  '/admin': [
    { path: '/admin/users?limit=30' },
    { path: '/categories', options: { skipAuthRefresh: true } },
    { path: '/courses?limit=30&sort=featured', options: { skipAuthRefresh: true } },
    { path: '/payments/admin/orders?limit=25' },
    { path: '/revenue/admin/summary' },
    { path: '/community/reports' },
  ],
};

/**
 * Warms API GET data in memory for a CMS route when hovering or focusing navigation links.
 */
export function prefetchCmsRouteData(href) {
  if (!href) return;
  const targets = ROUTE_PREFETCH_MAP[href];
  if (targets) {
    targets.forEach((entry) => {
      prefetchApiGet(entry.path, entry.options);
    });
    return;
  }

  if (href.startsWith('/courses/')) {
    const courseId = href.slice('/courses/'.length).split('?')[0];
    if (courseId) {
      prefetchCourseBuilderData(courseId);
    }
  }
}

/**
 * Warms all builder endpoints for a specific courseId before opening /courses/[id].
 */
export function prefetchCourseBuilderData(courseId) {
  if (!courseId) return;
  prefetchApiGet(`/courses/builder/${courseId}`);
  prefetchApiGet('/categories', { skipAuthRefresh: true });
  prefetchApiGet(`/live/courses/${courseId}/sessions`);
  prefetchApiGet(`/assessments/courses/${courseId}/assignments`);
  prefetchApiGet(`/assessments/courses/${courseId}/quizzes`);
  prefetchApiGet(`/practice/courses/${courseId}/manage`);
  prefetchApiGet(`/reviews/courses/${courseId}/manage`);
  prefetchApiGet('/courses/mine');
  prefetchApiGet('/courses?limit=30', { skipAuthRefresh: true });
}
