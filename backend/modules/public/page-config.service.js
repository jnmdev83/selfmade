import { z } from 'zod';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';

export const PROGRAMMES_PAGE_KEY = 'page:programmes';

const stepItemSchema = z.object({
  tag: z.string().trim().min(1).max(60),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(4).max(400),
  ctaLabel: z.string().trim().min(1).max(60),
});

const quickTopicSchema = z.object({
  label: z.string().trim().min(2).max(60),
  meta: z.string().trim().min(1).max(80),
  filterType: z.enum(['category', 'style']),
  filterValue: z.string().trim().min(1).max(80),
});

const faqItemSchema = z.object({
  q: z.string().trim().min(4).max(240),
  a: z.string().trim().min(4).max(1000),
});

const selectOptionSchema = z.object({
  value: z.string().trim().max(60),
  label: z.string().trim().min(1).max(80),
});

export const programmesPageConfigSchema = z.object({
  heroBadge: z.string().trim().min(1).max(60),
  heroMeta: z.string().trim().max(140),
  heroTitle: z.string().trim().min(2).max(140),
  heroLead: z.string().trim().min(4).max(500),
  heroCtaLabel: z.string().trim().min(1).max(60),
  heroRefundNote: z.string().trim().max(120),
  featuredCourseSlug: z.string().trim().min(1).max(140),
  heroCardEyebrow: z.string().trim().max(80),
  heroCardTitle: z.string().trim().min(2).max(140),
  heroCardBody: z.string().trim().min(4).max(500),
  heroCardCtaLabel: z.string().trim().min(1).max(80),
  stepsHeading: z.string().trim().min(2).max(120),
  steps: z.array(stepItemSchema).min(0).max(6),
  topicsHeading: z.string().trim().min(2).max(120),
  quickTopics: z.array(quickTopicSchema).min(0).max(10),
  catalogHeading: z.string().trim().min(2).max(120),
  catalogSubheading: z.string().trim().max(300),
  cardViewSyllabusLabel: z.string().trim().min(1).max(60),
  cardOpenPlayerLabel: z.string().trim().min(1).max(60),
  cardAddToBagLabel: z.string().trim().min(1).max(60),
  cardInBagLabel: z.string().trim().min(1).max(60),
  cardEnrolledNote: z.string().trim().min(1).max(120),
  cardDefaultCategoryLabel: z.string().trim().min(1).max(40),
  cardTrackPrefix: z.string().trim().min(1).max(20),
  cardOfficialBadge: z.string().trim().min(1).max(30),
  cardEnrolledBadge: z.string().trim().min(1).max(30),
  cardFreeBadge: z.string().trim().min(1).max(40),
  cardFreePriceLabel: z.string().trim().min(1).max(30),
  cardModulesSuffix: z.string().trim().min(1).max(40),
  pathLabels: z.object({
    backAllPathsLabel: z.string().trim().min(1).max(60),
    backAllPathsShortLabel: z.string().trim().min(1).max(40),
    pathBadgePrefix: z.string().trim().min(1).max(20),
    switchPathHeading: z.string().trim().min(1).max(80),
    viewAllPathsPrefix: z.string().trim().min(1).max(40),
    freeStarterCtaLabel: z.string().trim().min(1).max(60),
    flagshipCtaLabel: z.string().trim().min(1).max(60),
    complianceBadgeText: z.string().trim().min(1).max(60),
    coursesInPathLabel: z.string().trim().min(1).max(40),
    hoursOfStudyLabel: z.string().trim().min(1).max(40),
  }),
  filters: z.object({
    heading: z.string().trim().min(1).max(60),
    searchLabel: z.string().trim().min(1).max(60),
    searchPlaceholder: z.string().trim().min(1).max(80),
    mobileSearchPlaceholder: z.string().trim().min(1).max(60),
    filtersButtonLabel: z.string().trim().min(1).max(30),
    resetLabel: z.string().trim().min(1).max(30),
    clearAllLabel: z.string().trim().min(1).max(40),
    allPathsLabel: z.string().trim().min(1).max(40),
    categoryLabel: z.string().trim().min(1).max(40),
    styleLabel: z.string().trim().min(1).max(40),
    levelLabel: z.string().trim().min(1).max(40),
    formatLabel: z.string().trim().min(1).max(40),
    priceLabel: z.string().trim().min(1).max(40),
    sortLabel: z.string().trim().min(1).max(40),
    styleOptions: z.array(selectOptionSchema).min(1).max(10),
    levelOptions: z.array(selectOptionSchema).min(1).max(10),
    formatOptions: z.array(selectOptionSchema).min(1).max(10),
    priceOptions: z.array(selectOptionSchema).min(1).max(10),
    sortOptions: z.array(selectOptionSchema).min(1).max(10),
    ownershipAllLabel: z.string().trim().min(1).max(30),
    ownershipEnrolledLabel: z.string().trim().min(1).max(30),
    ownershipExploreLabel: z.string().trim().min(1).max(30),
    emptyAllText: z.string().trim().min(4).max(200),
    emptyEnrolledText: z.string().trim().min(4).max(200),
    emptyExploreText: z.string().trim().min(4).max(200),
  }),
  certHeading: z.string().trim().min(2).max(120),
  certBody: z.string().trim().min(4).max(400),
  certCtaLabel: z.string().trim().min(1).max(60),
  certCardBrand: z.string().trim().min(1).max(60),
  certCardBadge: z.string().trim().min(1).max(60),
  certCardTitle: z.string().trim().min(2).max(120),
  certCardMeta: z.string().trim().min(2).max(200),
  certCardDisclaimer: z.string().trim().min(2).max(200),
  faqHeading: z.string().trim().min(2).max(120),
  faqs: z.array(faqItemSchema).min(0).max(20),
});

/**
 * Strictly reads `page:programmes` from PostgreSQL `settings` with NO hardcoded runtime fallback.
 */
export async function getProgrammesPagePayload() {
  const row = await prisma.platformSetting.findUnique({
    where: { key: PROGRAMMES_PAGE_KEY },
  });

  if (!row) {
    throw new AppError(
      404,
      'PROGRAMMES_PAGE_NOT_CONFIGURED',
      'Programmes page content is not configured in PostgreSQL (page:programmes).'
    );
  }

  const parsed = programmesPageConfigSchema.safeParse(row.valueJson);
  if (!parsed.success) {
    throw new AppError(
      500,
      'PROGRAMMES_PAGE_INVALID',
      `Stored page:programmes config failed validation: ${parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`
    );
  }

  const config = parsed.data;

  const [featuredCourse, aggregate] = await Promise.all([
    prisma.course.findFirst({
      where: {
        slug: config.featuredCourseSlug,
        status: 'PUBLISHED',
        deletedAt: null,
      },
      select: {
        slug: true,
        title: true,
        ratingAvg: true,
        ratingCount: true,
        modules: {
          where: { deletedAt: null },
          select: { id: true },
        },
      },
    }),
    prisma.course.aggregate({
      where: { status: 'PUBLISHED', deletedAt: null },
      _count: { id: true },
      _sum: { estimatedHours: true },
    }),
  ]);

  return {
    config,
    updatedAt: row.updatedAt,
    metrics: {
      ratingAvg: featuredCourse ? Number(featuredCourse.ratingAvg) : 0,
      ratingCount: featuredCourse?.ratingCount || 0,
      flagshipModuleCount: featuredCourse?.modules?.length || 0,
      featuredCourseTitle: featuredCourse?.title || config.featuredCourseSlug,
      featuredCourseSlug: featuredCourse?.slug || config.featuredCourseSlug,
      totalPublishedCourses: aggregate._count.id || 0,
      totalStudyHours: Number(aggregate._sum.estimatedHours || 0),
    },
  };
}

/**
 * Returns admin editor state for `page:programmes` without auto-seeding or silent fallbacks.
 */
export async function getAdminProgrammesPageConfig() {
  const row = await prisma.platformSetting.findUnique({
    where: { key: PROGRAMMES_PAGE_KEY },
  });
  if (!row) {
    return { exists: false, config: null, updatedAt: null };
  }
  const parsed = programmesPageConfigSchema.safeParse(row.valueJson);
  if (!parsed.success) {
    return {
      exists: true,
      config: null,
      updatedAt: row.updatedAt,
      validationError: parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; '),
    };
  }
  return {
    exists: true,
    config: parsed.data,
    updatedAt: row.updatedAt,
  };
}

/**
 * Validates and saves the `/programmes` CMS page config to PostgreSQL `settings`.
 */
export async function saveProgrammesPageConfig(actorId, rawPayload) {
  const config = programmesPageConfigSchema.parse(rawPayload);

  const row = await prisma.platformSetting.upsert({
    where: { key: PROGRAMMES_PAGE_KEY },
    update: {
      valueJson: config,
      updatedBy: actorId,
    },
    create: {
      key: PROGRAMMES_PAGE_KEY,
      valueJson: config,
      description: 'CMS-managed copy, filters, path labels, card labels, certificate specimen, and FAQs for /programmes.',
      updatedBy: actorId,
    },
  });

  await recordAuditLog({
    actorId,
    action: 'PAGE_CONFIG_UPDATED',
    entityType: 'SETTING',
    metaJson: { key: PROGRAMMES_PAGE_KEY },
  });

  return {
    config,
    updatedAt: row.updatedAt,
  };
}
