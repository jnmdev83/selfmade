import { prisma } from '../../config/db.js';
import { DEFAULT_GRADING_RUBRIC } from '../../config/constants.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import * as coursesRepo from './courses.repository.js';

function normalizeRubricCriteria(criteria) {
  if (!Array.isArray(criteria) || criteria.length === 0) return null;
  return criteria.map((c, idx) => ({
    key: String(c.key || `criterion_${idx + 1}`).trim() || `criterion_${idx + 1}`,
    label: String(c.label || '').trim(),
    maxMarks: Number(c.maxMarks ?? c.max ?? 20),
  }));
}

function slugify(text) {
  const base = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || 'programme';
}

function assertCourseEditable(course, user) {
  const isAdmin = user.roles.includes('ADMIN');
  const isOwner = course.educatorId === user.id;
  if (!isAdmin && !isOwner) {
    throw new AppError(403, 'FORBIDDEN', 'You do not own this course.');
  }
  if (!isAdmin && !['DRAFT', 'CHANGES_REQUESTED', 'PUBLISHED'].includes(course.status)) {
    throw new AppError(
      400,
      'COURSE_LOCKED',
      'Courses under review, approved, or suspended cannot be edited by the author until unlocked.'
    );
  }
}

function assertVideoProviderCompliance({ video, isFreePreview, coursePriceInr }) {
  if (!video) return;
  if (video.provider === 'YOUTUBE') {
    if (!isFreePreview && coursePriceInr > 0) {
      throw new AppError(
        400,
        'YOUTUBE_ONLY_FOR_FREE',
        'YouTube embeds are allowed only for free lessons or free preview lessons. Use Backblaze B2 for paid lessons.'
      );
    }
    if (!video.youtubeId || video.youtubeId.trim().length < 5) {
      throw new AppError(400, 'YOUTUBE_ID_REQUIRED', 'Provide a valid YouTube video ID.');
    }
  }
}

function formatCatalogueEntry(course) {
  const lessonCount = course.modules.reduce((acc, m) => acc + m._count.lessons, 0);
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    subtitle: course.subtitle,
    description: course.description,
    thumbnailUrl: course.thumbnailUrl || null,
    isOfficial: course.isOfficial,
    isFeatured: course.isFeatured,
    level: course.level,
    style: course.style,
    format: course.format,
    language: course.language,
    priceInr: course.priceInr,
    estimatedHours: Number(course.estimatedHours),
    ratingAvg: Number(course.ratingAvg),
    ratingCount: course.ratingCount,
    category: course.category,
    educator: {
      id: course.educator.id,
      educatorProfileId: course.educator.educatorProfile?.id || null,
      fullName:
        course.educator.profile?.fullName ||
        course.educator.profile?.displayName ||
        'LearnNEarn',
      verified: course.educator.educatorProfile?.verificationStatus === 'VERIFIED',
    },
    syllabusShape: {
      moduleCount: course.modules.length,
      lessonCount,
      assignmentCount: course._count.assignments,
      exerciseCount: course._count.exercises,
      quizCount: course._count.quizzes,
    },
  };
}

/**
 * Lists all active course categories along with published course counts.
 * @returns {Promise<Array<object>>}
 */
export async function getCategories() {
  const categories = await coursesRepo.listCategories();
  return categories.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description,
    imageUrl: c.imageUrl || null,
    accentColor: c.accentColor || null,
    sortOrder: c.sortOrder ?? 0,
    courseCount: c._count.courses,
  }));
}

/**
 * Lists published programmes matching catalogue filters, sorting, and pagination.
 * @param {object} filters
 * @returns {Promise<{ courses: Array<object>, pagination: object }>}
 */
export async function getPublishedCatalogue(filters) {
  const { total, rows } = await coursesRepo.listPublishedCourses(filters);
  return {
    courses: rows.map(formatCatalogueEntry),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };
}

/**
 * Returns full public programme details (curriculum shape, educator, refund policy, reviews)
 * without leaking gated video playback IDs.
 * @param {string} slug
 * @returns {Promise<object>}
 */
export async function getPublishedProgrammeDetail(slug) {
  const course = await coursesRepo.findPublishedCourseBySlug(slug);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Programme not found.');
  }

  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    subtitle: course.subtitle,
    description: course.description,
    thumbnailUrl: course.thumbnailUrl || null,
    objectives: course.objectives,
    outcomes: course.outcomes,
    prerequisitesText: course.prerequisitesText,
    eligibilityText:
      course.eligibilityText ||
      'Open to learners 18 years and older under Indian DPDP age guidelines.',
    chartComplianceText: course.chartComplianceText || 'Historical NSE/BSE charts >= 30 days',
    certificateText: course.certificateText || 'Completion record (non-professional)',
    rubricCriteria:
      Array.isArray(course.rubricCriteriaJson) && course.rubricCriteriaJson.length
        ? course.rubricCriteriaJson
        : DEFAULT_GRADING_RUBRIC,
    prerequisites: course.prerequisites.map((p) => p.prerequisiteCourse),
    refundPolicyText: course.refundPolicyText,
    isOfficial: course.isOfficial,
    isFeatured: course.isFeatured,
    level: course.level,
    style: course.style,
    format: course.format,
    language: course.language,
    priceInr: course.priceInr,
    accessPeriodDays: course.accessPeriodDays,
    estimatedHours: Number(course.estimatedHours),
    ratingAvg: Number(course.ratingAvg),
    ratingCount: course.ratingCount,
    publishedAt: course.publishedAt,
    category: course.category,
    educator: {
      id: course.educator.id,
      educatorProfileId: course.educator.educatorProfile?.id || null,
      fullName:
        course.educator.profile?.fullName ||
        course.educator.profile?.displayName ||
        'LearnNEarn',
      city: course.educator.profile?.city || null,
      headline: course.educator.educatorProfile?.headline || null,
      biography: course.educator.educatorProfile?.biography || null,
      tradingExperienceYears: course.educator.educatorProfile?.tradingExperienceYears || 0,
      specialisations: course.educator.educatorProfile?.specialisations || [],
      languages: course.educator.educatorProfile?.languages || [],
      sebiRegistered: course.educator.educatorProfile?.sebiRegistered || false,
      sebiRegistrationNo: course.educator.educatorProfile?.sebiRegistrationNo || null,
      verified: course.educator.educatorProfile?.verificationStatus === 'VERIFIED',
    },
    modules: course.modules.map((mod) => ({
      id: mod.id,
      title: mod.title,
      summary: mod.summary,
      sortOrder: mod.sortOrder,
      lessons: mod.lessons.map((l) => {
        const allowYouTubePreview =
          l.video?.provider === 'YOUTUBE' && (l.isFreePreview || course.priceInr === 0);
        return {
          id: l.id,
          title: l.title,
          summary: l.summary,
          sortOrder: l.sortOrder,
          durationSec: l.durationSec,
          isFreePreview: l.isFreePreview || course.priceInr === 0,
          videoProvider: l.video?.provider || null,
          previewYoutubeId: allowYouTubePreview ? l.video.youtubeId : null,
          resourcesCount: l.resources.length,
        };
      }),
    })),
    assignments: course.assignments,
    quizzes: course.quizzes,
    exercises: course.exercises,
    reviews: course.reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      isVerified: r.isVerified,
      createdAt: r.createdAt,
      authorName: r.user.profile?.displayName || r.user.profile?.fullName || 'Learner',
    })),
  };
}

/**
 * Lists courses visible in CMS builder: all platform courses for ADMIN, or authored courses for Educator.
 * @param {{ id: string, roles?: string[] }} userOrId
 * @returns {Promise<Array<object>>}
 */
export async function getMyCourses(userOrId) {
  const userId = typeof userOrId === 'string' ? userOrId : userOrId?.id;
  const isAdmin = Array.isArray(userOrId?.roles) && userOrId.roles.includes('ADMIN');
  const rows = await coursesRepo.listCoursesByEducator(userId, { includeAll: isAdmin });
  return rows.map((c) => ({
    id: c.id,
    slug: c.slug,
    title: c.title,
    status: c.status,
    isOfficial: c.isOfficial,
    level: c.level,
    style: c.style,
    format: c.format,
    priceInr: c.priceInr,
    qualityNotes: c.qualityNotes,
    category: c.category,
    educatorName: c.educator?.profile?.fullName || null,
    educatorEmail: c.educator?.email || null,
    moduleCount: c.modules.length,
    lessonCount: c.modules.reduce((acc, m) => acc + m._count.lessons, 0),
    updatedAt: c.updatedAt,
  }));
}

/**
 * Fetches full course builder state for the author, Quality Manager, or Admin.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 * @returns {Promise<object>}
 */
export async function getCourseForBuilder(courseId, user) {
  const course = await coursesRepo.findCourseBuilderById(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  const canInspect =
    course.educatorId === user.id ||
    user.roles.includes('ADMIN') ||
    user.roles.includes('QUALITY_MANAGER');
  if (!canInspect) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to inspect this course.');
  }
  return course;
}

/**
 * Creates a new draft course for an educator or an official programme for an Admin.
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 * @returns {Promise<object>}
 */
export async function createCourse(user, input) {
  if (input.isOfficial && !user.roles.includes('ADMIN')) {
    throw new AppError(403, 'FORBIDDEN', 'Only admins can create official programmes.');
  }

  const category = await prisma.category.findFirst({
    where: { id: input.categoryId, deletedAt: null },
  });
  if (!category) {
    throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Selected category does not exist.');
  }

  const baseSlug = slugify(input.title);
  const existingSlug = await prisma.course.findUnique({ where: { slug: baseSlug } });
  const slug = existingSlug ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

  const created = await coursesRepo.createCourseRecord({
    slug,
    title: input.title,
    subtitle: input.subtitle || null,
    description: input.description,
    thumbnailUrl: input.thumbnailUrl ? input.thumbnailUrl.trim() : null,
    objectives: input.objectives,
    outcomes: input.outcomes,
    prerequisitesText: input.prerequisitesText || null,
    eligibilityText: input.eligibilityText || null,
    chartComplianceText: input.chartComplianceText || null,
    certificateText: input.certificateText || null,
    ...(input.rubricCriteria !== undefined
      ? { rubricCriteriaJson: normalizeRubricCriteria(input.rubricCriteria) }
      : {}),
    refundPolicyText: input.refundPolicyText,
    categoryId: input.categoryId,
    educatorId: user.id,
    isOfficial: Boolean(input.isOfficial),
    level: input.level,
    style: input.style,
    format: input.format,
    language: input.language || 'English',
    priceInr: input.priceInr,
    maxStudents: input.maxStudents || null,
    accessPeriodDays: input.accessPeriodDays || null,
    estimatedHours: input.estimatedHours || 1,
    status: 'DRAFT',
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'COURSE_CREATED',
    entityType: 'COURSE',
    entityId: created.id,
    metaJson: { isOfficial: created.isOfficial },
  });

  return created;
}

/**
 * Updates course metadata in DRAFT or CHANGES_REQUESTED state (or any state for Admin).
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 * @returns {Promise<object>}
 */
export async function updateCourse(courseId, user, input) {
  const course = await coursesRepo.findCourseSimpleById(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  assertCourseEditable(course, user);

  if (input.isOfficial !== undefined && !user.roles.includes('ADMIN')) {
    throw new AppError(403, 'FORBIDDEN', 'Only admins can toggle official programme status.');
  }

  const { rubricCriteria, ...restInput } = input;
  const nullableStringFields = [
    'subtitle',
    'thumbnailUrl',
    'prerequisitesText',
    'eligibilityText',
    'chartComplianceText',
    'certificateText',
  ];
  const normalizedStrings = {};
  for (const field of nullableStringFields) {
    if (restInput[field] !== undefined) {
      normalizedStrings[field] = restInput[field] ? String(restInput[field]).trim() : null;
    }
  }
  const data = {
    ...restInput,
    ...normalizedStrings,
    ...(rubricCriteria !== undefined
      ? { rubricCriteriaJson: normalizeRubricCriteria(rubricCriteria) }
      : {}),
  };

  const updated = await coursesRepo.updateCourseRecord(courseId, data);
  return updated;
}

/**
 * Replaces course prerequisites for a course.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 * @param {string[]} prerequisiteCourseIds
 * @returns {Promise<Array<object>>}
 */
export async function setCoursePrerequisites(courseId, user, prerequisiteCourseIds) {
  const course = await coursesRepo.findCourseSimpleById(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  assertCourseEditable(course, user);

  const filtered = prerequisiteCourseIds.filter((id) => id !== courseId);
  return coursesRepo.replaceCoursePrerequisites(courseId, filtered);
}

/**
 * Submits a course for Quality Manager review after checking curriculum completeness.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 * @returns {Promise<object>}
 */
export async function submitCourseForReview(courseId, user) {
  const course = await coursesRepo.findCourseSimpleById(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  assertCourseEditable(course, user);
  if (!['DRAFT', 'CHANGES_REQUESTED'].includes(course.status)) {
    throw new AppError(
      400,
      'COURSE_NOT_SUBMITTABLE',
      'Only draft or changes-requested courses can be submitted for Quality review.'
    );
  }

  const totalLessons = course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
  if (course.modules.length === 0 || totalLessons === 0) {
    throw new AppError(
      400,
      'CURRICULUM_INCOMPLETE',
      'Add at least one module and one lesson before submitting for review.'
    );
  }

  const updated = await coursesRepo.updateCourseRecord(courseId, {
    status: 'SUBMITTED',
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'COURSE_SUBMITTED',
    entityType: 'COURSE',
    entityId: courseId,
  });

  return updated;
}

/**
 * Adds a curriculum module to an editable course.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 * @param {{ title: string, summary?: string }} input
 * @returns {Promise<object>}
 */
export async function addModule(courseId, user, input) {
  const course = await coursesRepo.findCourseSimpleById(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  assertCourseEditable(course, user);
  return coursesRepo.createModuleRecord(courseId, input);
}

/**
 * Updates a curriculum module's title or summary.
 * @param {string} moduleId
 * @param {{ id: string, roles: string[] }} user
 * @param {{ title?: string, summary?: string|null }} input
 */
export async function updateModule(moduleId, user, input) {
  const mod = await coursesRepo.findModuleWithCourse(moduleId);
  if (!mod) {
    throw new AppError(404, 'MODULE_NOT_FOUND', 'Module not found.');
  }
  assertCourseEditable(mod.course, user);
  return coursesRepo.updateModuleRecord(moduleId, input);
}

/**
 * Soft-deletes a module and its lessons.
 * @param {string} moduleId
 * @param {{ id: string, roles: string[] }} user
 */
export async function deleteModule(moduleId, user) {
  const mod = await coursesRepo.findModuleWithCourse(moduleId);
  if (!mod) {
    throw new AppError(404, 'MODULE_NOT_FOUND', 'Module not found.');
  }
  assertCourseEditable(mod.course, user);
  await coursesRepo.softDeleteModuleRecord(moduleId);
  return { deleted: true };
}

/**
 * Reorders modules inside a course.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 * @param {string[]} moduleIds
 */
export async function reorderCourseModules(courseId, user, moduleIds) {
  const course = await coursesRepo.findCourseSimpleById(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  assertCourseEditable(course, user);
  await coursesRepo.reorderModules(courseId, moduleIds);
  return { reordered: true };
}

/**
 * Creates a lesson inside a module while enforcing the YouTube-only-for-free rule.
 * @param {string} moduleId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function addLesson(moduleId, user, input) {
  const mod = await coursesRepo.findModuleWithCourse(moduleId);
  if (!mod) {
    throw new AppError(404, 'MODULE_NOT_FOUND', 'Module not found.');
  }
  assertCourseEditable(mod.course, user);

  assertVideoProviderCompliance({
    video: input.video,
    isFreePreview: Boolean(input.isFreePreview),
    coursePriceInr: mod.course.priceInr,
  });

  return coursesRepo.createLessonRecord(moduleId, input);
}

/**
 * Updates a lesson and its video provider settings.
 * @param {string} lessonId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function updateLesson(lessonId, user, input) {
  const lesson = await coursesRepo.findLessonWithCourse(lessonId);
  if (!lesson) {
    throw new AppError(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
  }
  assertCourseEditable(lesson.module.course, user);

  const effectiveFreePreview =
    input.isFreePreview !== undefined ? input.isFreePreview : lesson.isFreePreview;

  assertVideoProviderCompliance({
    video: input.video,
    isFreePreview: effectiveFreePreview,
    coursePriceInr: lesson.module.course.priceInr,
  });

  return coursesRepo.updateLessonRecord(lessonId, input);
}

/**
 * Soft-deletes a lesson from a module.
 * @param {string} lessonId
 * @param {{ id: string, roles: string[] }} user
 */
export async function deleteLesson(lessonId, user) {
  const lesson = await coursesRepo.findLessonWithCourse(lessonId);
  if (!lesson) {
    throw new AppError(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
  }
  assertCourseEditable(lesson.module.course, user);
  await coursesRepo.softDeleteLessonRecord(lessonId);
  return { deleted: true };
}

/**
 * Reorders lessons inside a module.
 * @param {string} moduleId
 * @param {{ id: string, roles: string[] }} user
 * @param {string[]} lessonIds
 */
export async function reorderModuleLessons(moduleId, user, lessonIds) {
  const mod = await coursesRepo.findModuleWithCourse(moduleId);
  if (!mod) {
    throw new AppError(404, 'MODULE_NOT_FOUND', 'Module not found.');
  }
  assertCourseEditable(mod.course, user);
  await coursesRepo.reorderLessons(moduleId, lessonIds);
  return { reordered: true };
}

/**
 * Attaches a downloadable resource file to a lesson.
 * @param {string} lessonId
 * @param {{ id: string, roles: string[] }} user
 * @param {{ title: string, s3Key: string, mimeType: string, sizeBytes: number }} resource
 */
export async function attachLessonResource(lessonId, user, resource) {
  const lesson = await coursesRepo.findLessonWithCourse(lessonId);
  if (!lesson) {
    throw new AppError(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
  }
  assertCourseEditable(lesson.module.course, user);
  return coursesRepo.addLessonResource(lessonId, resource);
}
