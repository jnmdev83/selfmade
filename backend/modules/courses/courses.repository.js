import { prisma } from '../../config/db.js';

export function listCategories() {
  return prisma.category.findMany({
    where: { deletedAt: null },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      _count: {
        select: {
          courses: { where: { status: 'PUBLISHED', deletedAt: null } },
        },
      },
    },
  });
}

export async function listPublishedCourses(filters) {
  const where = {
    status: 'PUBLISHED',
    deletedAt: null,
    educator: { status: 'ACTIVE', deletedAt: null },
    ...(filters.category ? { category: { slug: filters.category, deletedAt: null } } : {}),
    ...(filters.level ? { level: filters.level } : {}),
    ...(filters.style ? { style: filters.style } : {}),
    ...(filters.format ? { format: filters.format } : {}),
    ...(filters.educatorId ? { educatorId: filters.educatorId } : {}),
    ...(filters.official !== undefined ? { isOfficial: filters.official } : {}),
    ...(filters.minRating !== undefined ? { ratingAvg: { gte: filters.minRating } } : {}),
    ...(filters.minPrice !== undefined || filters.maxPrice !== undefined
      ? {
          priceInr: {
            ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
            ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
          },
        }
      : {}),
    ...(filters.q
      ? {
          OR: [
            { title: { contains: filters.q, mode: 'insensitive' } },
            { subtitle: { contains: filters.q, mode: 'insensitive' } },
            { description: { contains: filters.q, mode: 'insensitive' } },
            { educator: { profile: { fullName: { contains: filters.q, mode: 'insensitive' } } } },
          ],
        }
      : {}),
  };

  const orderByMap = {
    featured: [{ isFeatured: 'desc' }, { isOfficial: 'desc' }, { publishedAt: 'desc' }],
    newest: [{ publishedAt: 'desc' }],
    price_asc: [{ priceInr: 'asc' }, { ratingAvg: 'desc' }],
    price_desc: [{ priceInr: 'desc' }, { ratingAvg: 'desc' }],
    rating: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }],
  };

  const orderBy = orderByMap[filters.sort] || orderByMap.featured;
  const skip = (filters.page - 1) * filters.limit;

  const [total, rows] = await prisma.$transaction([
    prisma.course.count({ where }),
    prisma.course.findMany({
      where,
      orderBy,
      skip,
      take: filters.limit,
      include: {
        category: { select: { id: true, slug: true, name: true, imageUrl: true, accentColor: true } },
        educator: {
          select: {
            id: true,
            profile: { select: { fullName: true, displayName: true } },
            educatorProfile: { select: { id: true, verificationStatus: true } },
          },
        },
        modules: {
          where: { deletedAt: null },
          select: {
            id: true,
            _count: { select: { lessons: { where: { deletedAt: null } } } },
          },
        },
        _count: {
          select: {
            assignments: { where: { deletedAt: null } },
            exercises: { where: { deletedAt: null } },
            quizzes: { where: { deletedAt: null } },
            enrolments: { where: { status: 'ACTIVE' } },
          },
        },
      },
    }),
  ]);

  return { total, rows };
}

export function findPublishedCourseBySlug(slug) {
  return prisma.course.findFirst({
    where: {
      slug,
      status: 'PUBLISHED',
      deletedAt: null,
      educator: { status: 'ACTIVE', deletedAt: null },
    },
    include: {
      category: { select: { id: true, slug: true, name: true, imageUrl: true, accentColor: true } },
      educator: {
        select: {
          id: true,
          profile: { select: { fullName: true, displayName: true, city: true } },
          educatorProfile: {
            select: {
              id: true,
              headline: true,
              biography: true,
              tradingExperienceYears: true,
              specialisations: true,
              languages: true,
              sebiRegistered: true,
              sebiRegistrationNo: true,
              verificationStatus: true,
              ratingAvg: true,
              ratingCount: true,
            },
          },
        },
      },
      prerequisites: {
        include: {
          prerequisiteCourse: {
            select: { id: true, slug: true, title: true, level: true },
          },
        },
      },
      modules: {
        where: { deletedAt: null },
        orderBy: { sortOrder: 'asc' },
        include: {
          lessons: {
            where: { deletedAt: null },
            orderBy: { sortOrder: 'asc' },
            select: {
              id: true,
              title: true,
              summary: true,
              sortOrder: true,
              durationSec: true,
              isFreePreview: true,
              video: {
                select: {
                  provider: true,
                  youtubeId: true,
                  durationSec: true,
                  isPublished: true,
                },
              },
              resources: {
                select: { id: true, title: true, mimeType: true, sizeBytes: true },
              },
            },
          },
        },
      },
      assignments: {
        where: { deletedAt: null },
        select: { id: true, title: true, format: true, maxMarks: true },
      },
      quizzes: {
        where: { deletedAt: null },
        select: { id: true, title: true, timeLimitSec: true, passMarkPct: true, isFinalExam: true },
      },
      exercises: {
        where: { deletedAt: null },
        select: { id: true, title: true, type: true, symbol: true },
      },
      reviews: {
        where: { isHidden: false, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          user: { select: { profile: { select: { fullName: true, displayName: true } } } },
        },
      },
    },
  });
}

export function listCoursesByEducator(educatorId, { includeAll = false } = {}) {
  return prisma.course.findMany({
    where: {
      ...(includeAll ? {} : { educatorId }),
      deletedAt: null,
    },
    orderBy: { updatedAt: 'desc' },
    include: {
      category: { select: { id: true, slug: true, name: true, imageUrl: true, accentColor: true } },
      educator: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
      modules: {
        where: { deletedAt: null },
        select: {
          id: true,
          _count: { select: { lessons: { where: { deletedAt: null } } } },
        },
      },
    },
  });
}

export function findCourseBuilderById(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    include: {
      category: true,
      prerequisites: {
        include: {
          prerequisiteCourse: { select: { id: true, slug: true, title: true } },
        },
      },
      modules: {
        where: { deletedAt: null },
        orderBy: { sortOrder: 'asc' },
        include: {
          lessons: {
            where: { deletedAt: null },
            orderBy: { sortOrder: 'asc' },
            include: {
              video: true,
              resources: true,
            },
          },
        },
      },
    },
  });
}

export function findCourseSimpleById(courseId) {
  return prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    include: {
      modules: {
        where: { deletedAt: null },
        include: { lessons: { where: { deletedAt: null } } },
      },
    },
  });
}

export function createCourseRecord(data) {
  return prisma.course.create({ data });
}

export function updateCourseRecord(courseId, data) {
  return prisma.course.update({
    where: { id: courseId },
    data,
  });
}

export function replaceCoursePrerequisites(courseId, prerequisiteIds) {
  return prisma.$transaction(async (tx) => {
    await tx.coursePrerequisite.deleteMany({ where: { courseId } });
    if (prerequisiteIds.length > 0) {
      await tx.coursePrerequisite.createMany({
        data: prerequisiteIds.map((prerequisiteCourseId) => ({
          courseId,
          prerequisiteCourseId,
        })),
      });
    }
    return tx.coursePrerequisite.findMany({
      where: { courseId },
      include: { prerequisiteCourse: { select: { id: true, slug: true, title: true } } },
    });
  });
}

export async function createModuleRecord(courseId, { title, summary }) {
  const maxOrder = await prisma.module.aggregate({
    where: { courseId, deletedAt: null },
    _max: { sortOrder: true },
  });
  return prisma.module.create({
    data: {
      courseId,
      title,
      summary: summary || null,
      sortOrder: (maxOrder._max.sortOrder || 0) + 1,
    },
  });
}

export function findModuleWithCourse(moduleId) {
  return prisma.module.findFirst({
    where: { id: moduleId, deletedAt: null },
    include: { course: true },
  });
}

export function updateModuleRecord(moduleId, data) {
  return prisma.module.update({ where: { id: moduleId }, data });
}

export function softDeleteModuleRecord(moduleId) {
  return prisma.$transaction([
    prisma.lesson.updateMany({
      where: { moduleId, deletedAt: null },
      data: { deletedAt: new Date() },
    }),
    prisma.module.update({
      where: { id: moduleId },
      data: { deletedAt: new Date() },
    }),
  ]);
}

export function reorderModules(courseId, orderedModuleIds) {
  return prisma.$transaction(
    orderedModuleIds.map((id, index) =>
      prisma.module.updateMany({
        where: { id, courseId, deletedAt: null },
        data: { sortOrder: index + 1 },
      })
    )
  );
}

export async function createLessonRecord(moduleId, data) {
  const maxOrder = await prisma.lesson.aggregate({
    where: { moduleId, deletedAt: null },
    _max: { sortOrder: true },
  });

  const { video, ...lessonFields } = data;
  return prisma.lesson.create({
    data: {
      moduleId,
      ...lessonFields,
      sortOrder: (maxOrder._max.sortOrder || 0) + 1,
      ...(video
        ? {
            video: {
              create: {
                provider: video.provider,
                youtubeId: video.provider === 'YOUTUBE' ? video.youtubeId : null,
                title: lessonFields.title,
                durationSec: lessonFields.durationSec || 0,
                uploadStatus: video.provider === 'YOUTUBE' ? 'READY' : 'PENDING_UPLOAD',
                isPublished: video.provider === 'YOUTUBE',
              },
            },
          }
        : {}),
    },
    include: { video: true, resources: true },
  });
}

export function findLessonWithCourse(lessonId) {
  return prisma.lesson.findFirst({
    where: { id: lessonId, deletedAt: null },
    include: {
      video: true,
      module: { include: { course: true } },
    },
  });
}

export function updateLessonRecord(lessonId, data) {
  const { video, ...lessonFields } = data;
  return prisma.$transaction(async (tx) => {
    const updated = await tx.lesson.update({
      where: { id: lessonId },
      data: lessonFields,
    });

    if (video) {
      const existingVideo = await tx.video.findUnique({ where: { lessonId } });
      const keepExistingMedia =
        existingVideo &&
        existingVideo.provider === video.provider &&
        video.provider !== 'YOUTUBE' &&
        Boolean(existingVideo.providerAssetId);

      await tx.video.upsert({
        where: { lessonId },
        update: {
          provider: video.provider,
          youtubeId: video.provider === 'YOUTUBE' ? video.youtubeId : null,
          title: lessonFields.title || updated.title,
          durationSec: lessonFields.durationSec ?? updated.durationSec,
          ...(keepExistingMedia
            ? {}
            : {
                uploadStatus: video.provider === 'YOUTUBE' ? 'READY' : 'PENDING_UPLOAD',
                isPublished: video.provider === 'YOUTUBE',
              }),
        },
        create: {
          lessonId,
          provider: video.provider,
          youtubeId: video.provider === 'YOUTUBE' ? video.youtubeId : null,
          title: lessonFields.title || updated.title,
          durationSec: lessonFields.durationSec ?? updated.durationSec,
          uploadStatus: video.provider === 'YOUTUBE' ? 'READY' : 'PENDING_UPLOAD',
          isPublished: video.provider === 'YOUTUBE',
        },
      });
    }

    return tx.lesson.findUnique({
      where: { id: lessonId },
      include: { video: true, resources: true },
    });
  });
}

export function softDeleteLessonRecord(lessonId) {
  return prisma.lesson.update({
    where: { id: lessonId },
    data: { deletedAt: new Date() },
  });
}

export function reorderLessons(moduleId, orderedLessonIds) {
  return prisma.$transaction(
    orderedLessonIds.map((id, index) =>
      prisma.lesson.updateMany({
        where: { id, moduleId, deletedAt: null },
        data: { sortOrder: index + 1 },
      })
    )
  );
}

export function addLessonResource(lessonId, resourceData) {
  return prisma.lessonResource.create({
    data: {
      lessonId,
      ...resourceData,
    },
  });
}
