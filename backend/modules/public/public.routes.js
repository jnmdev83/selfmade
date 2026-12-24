import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/db.js';
import { isHistoricalDataCompliant } from '../../config/constants.js';
import { asyncHandler, AppError } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { getProgrammesPagePayload } from './page-config.service.js';
import { getHomePageConfig, getSiteConfig } from './home-site-config.service.js';
import { getSeoConfig, getSitemapPayload } from './seo-config.service.js';
import { getListingPageConfig } from './listing-pages-config.service.js';
import { getDetailPageConfig } from './detail-pages-config.service.js';

const router = Router();

/**
 * Returns the public 30-day+ historical chart exercise for the homepage hero,
 * plus featured published courses and verified educators count.
 */
router.get(
  '/home-exercise',
  asyncHandler(async (_req, res) => {
    const exercise = await prisma.exercise.findFirst({
      where: { isPublicDemo: true, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!exercise || !isHistoricalDataCompliant(exercise.candleEndAt)) {
      throw new AppError(
        404,
        'DEMO_EXERCISE_UNAVAILABLE',
        'No compliant 30-day+ historical exercise is currently published.'
      );
    }

    const featuredCourses = await prisma.course.findMany({
      where: { status: 'PUBLISHED', deletedAt: null },
      orderBy: [{ isOfficial: 'desc' }, { isFeatured: 'desc' }, { publishedAt: 'desc' }],
      take: 3,
      include: {
        category: { select: { slug: true, name: true } },
        educator: {
          select: {
            profile: { select: { fullName: true, displayName: true } },
            educatorProfile: { select: { verificationStatus: true } },
          },
        },
        modules: {
          where: { deletedAt: null },
          select: { _count: { select: { lessons: { where: { deletedAt: null } } } } },
        },
      },
    });

    const verifiedEducators = await prisma.educatorProfile.findMany({
      where: { verificationStatus: 'VERIFIED', deletedAt: null },
      orderBy: { ratingAvg: 'desc' },
      take: 3,
      include: {
        user: { select: { profile: { select: { fullName: true, displayName: true, city: true } } } },
      },
    });

    res.status(200).json({
      exercise: {
        id: exercise.id,
        slug: exercise.slug,
        title: exercise.title,
        prompt: exercise.prompt,
        symbol: exercise.symbol,
        exchange: exercise.exchange,
        timeframe: exercise.timeframe,
        candleEndAt: exercise.candleEndAt,
        candles: exercise.candlesJson,
        options: exercise.solutionJson?.options || [],
      },
      featuredCourses: featuredCourses.map((c) => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        subtitle: c.subtitle,
        isOfficial: c.isOfficial,
        level: c.level,
        style: c.style,
        format: c.format,
        priceInr: c.priceInr,
        estimatedHours: Number(c.estimatedHours),
        ratingAvg: Number(c.ratingAvg),
        ratingCount: c.ratingCount,
        category: c.category,
        educatorName:
          c.educator.profile?.displayName || c.educator.profile?.fullName || 'Practice Desk',
        moduleCount: c.modules.length,
        lessonCount: c.modules.reduce((acc, m) => acc + m._count.lessons, 0),
      })),
      verifiedEducators: verifiedEducators.map((e) => ({
        id: e.id,
        fullName: e.user.profile?.displayName || e.user.profile?.fullName || 'Educator',
        city: e.user.profile?.city || null,
        headline: e.headline,
        tradingExperienceYears: e.tradingExperienceYears,
        specialisations: e.specialisations,
        languages: e.languages,
      })),
    });
  })
);

const checkExerciseSchema = z.object({
  exerciseId: z.string().uuid(),
  selectedOption: z.string().trim().min(1),
});

router.post(
  '/home-exercise/check',
  validate({ body: checkExerciseSchema }),
  asyncHandler(async (req, res) => {
    const exercise = await prisma.exercise.findFirst({
      where: { id: req.body.exerciseId, isPublicDemo: true, deletedAt: null },
    });
    if (!exercise) {
      throw new AppError(404, 'EXERCISE_NOT_FOUND', 'Practice exercise not found.');
    }

    const correctOption = exercise.solutionJson?.correctOption;
    const isCorrect = req.body.selectedOption === correctOption;

    res.status(200).json({
      isCorrect,
      correctOption,
      explanation: exercise.solutionJson?.explanation || '',
    });
  })
);

const searchQuerySchema = z.object({
  q: z.string().trim().min(2).max(100),
});

/**
 * PostgreSQL search across published courses, verified educators, categories, and lessons.
 */
router.get(
  '/search',
  validate({ query: searchQuerySchema }),
  asyncHandler(async (req, res) => {
    const term = req.query.q;

    const [courses, educators, categories, lessons] = await prisma.$transaction([
      prisma.course.findMany({
        where: {
          status: 'PUBLISHED',
          deletedAt: null,
          OR: [
            { title: { contains: term, mode: 'insensitive' } },
            { subtitle: { contains: term, mode: 'insensitive' } },
          ],
        },
        take: 8,
        select: { id: true, slug: true, title: true, level: true, priceInr: true },
      }),
      prisma.educatorProfile.findMany({
        where: {
          verificationStatus: 'VERIFIED',
          deletedAt: null,
          OR: [
            { headline: { contains: term, mode: 'insensitive' } },
            { user: { profile: { fullName: { contains: term, mode: 'insensitive' } } } },
          ],
        },
        take: 6,
        select: {
          id: true,
          headline: true,
          user: { select: { profile: { select: { fullName: true } } } },
        },
      }),
      prisma.category.findMany({
        where: {
          deletedAt: null,
          name: { contains: term, mode: 'insensitive' },
        },
        take: 5,
        select: { id: true, slug: true, name: true },
      }),
      prisma.lesson.findMany({
        where: {
          deletedAt: null,
          title: { contains: term, mode: 'insensitive' },
          module: { deletedAt: null, course: { status: 'PUBLISHED', deletedAt: null } },
        },
        take: 8,
        select: {
          id: true,
          title: true,
          module: { select: { course: { select: { slug: true, title: true } } } },
        },
      }),
    ]);

    res.status(200).json({
      courses,
      educators: educators.map((e) => ({
        id: e.id,
        fullName: e.user.profile?.fullName || 'Educator',
        headline: e.headline,
      })),
      categories,
      lessons: lessons.map((l) => ({
        id: l.id,
        title: l.title,
        courseSlug: l.module.course.slug,
        courseTitle: l.module.course.title,
      })),
    });
  })
);

/**
 * Public verified learner testimonials (no profit claims) fetched from PostgreSQL reviews.
 */
router.get(
  '/testimonials',
  asyncHandler(async (_req, res) => {
    const reviews = await prisma.review.findMany({
      where: {
        isVerified: true,
        isHidden: false,
        deletedAt: null,
        rating: { gte: 4 },
        course: { status: 'PUBLISHED', deletedAt: null },
        NOT: {
          user: {
            email: { startsWith: 'phase' },
          },
        },
      },
      orderBy: [{ rating: 'desc' }, { createdAt: 'desc' }],
      take: 4,
      include: {
        user: {
          select: {
            profile: { select: { fullName: true, displayName: true, city: true } },
          },
        },
        course: {
          select: {
            slug: true,
            title: true,
            category: { select: { name: true } },
          },
        },
      },
    });

    res.status(200).json({
      testimonials: reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        learnerName:
          r.user?.profile?.displayName || r.user?.profile?.fullName || 'Verified Learner',
        city: r.user?.profile?.city || 'India',
        courseSlug: r.course.slug,
        courseTitle: r.course.title,
        categoryName: r.course.category?.name || 'Equity Education',
      })),
    });
  })
);

/**
 * Returns the CMS-managed content and live database metrics for `/programmes`.
 */
router.get(
  '/pages/programmes',
  asyncHandler(async (_req, res) => {
    const payload = await getProgrammesPagePayload();
    res.status(200).json(payload);
  })
);

/**
 * Strictly returns the CMS-managed `page:home` record from PostgreSQL (no fallback).
 */
router.get(
  '/pages/home',
  asyncHandler(async (_req, res) => {
    const payload = await getHomePageConfig();
    res.status(200).json(payload);
  })
);

/**
 * Strictly returns the CMS-managed `site:global` record from PostgreSQL (no fallback).
 */
router.get(
  '/site',
  asyncHandler(async (_req, res) => {
    const payload = await getSiteConfig();
    res.status(200).json(payload);
  })
);

/**
 * Strictly returns the CMS-managed `seo:global` record from PostgreSQL (no fallback).
 */
router.get(
  '/seo',
  asyncHandler(async (_req, res) => {
    const payload = await getSeoConfig();
    res.status(200).json(payload);
  })
);

/**
 * Returns live sitemap URLs derived strictly from `seo:global` and active database records.
 */
router.get(
  '/seo/sitemap',
  asyncHandler(async (_req, res) => {
    const payload = await getSitemapPayload();
    res.status(200).json(payload);
  })
);

/**
 * Strictly returns CMS-managed listing page configs (`educators`, `mentorship`, `practice`).
 */
router.get(
  '/pages/:pageName(educators|mentorship|practice)',
  asyncHandler(async (req, res) => {
    const payload = await getListingPageConfig(req.params.pageName);
    res.status(200).json(payload);
  })
);

/**
 * Strictly returns CMS-managed detail page configs (`programme-detail`, `educator-detail`, `certificate-detail`).
 */
router.get(
  '/pages/:pageName(programme-detail|educator-detail|certificate-detail)',
  asyncHandler(async (req, res) => {
    const payload = await getDetailPageConfig(req.params.pageName);
    res.status(200).json(payload);
  })
);

export default router;
