import { z } from 'zod';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';

export const HOME_PAGE_KEY = 'page:home';
export const SITE_CONFIG_KEY = 'site:global';

const safeUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(600)
  .refine(
    (val) => val.startsWith('/') || val.startsWith('#') || /^https?:\/\//i.test(val),
    'URL must start with https://, http://, /, or #'
  );

const safeAssetUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(600)
  .refine(
    (val) => val.startsWith('/') || /^https?:\/\//i.test(val),
    'Image URL must start with https://, http://, or /'
  );

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code like #a83b54.');

const whoCardSchema = z.object({
  id: z.string().trim().min(1).max(40),
  imageUrl: safeAssetUrlSchema,
  imageAlt: z.string().trim().min(2).max(240),
  objectPositionMobile: z.string().trim().min(3).max(40),
  iconKey: z.enum(['graduation', 'briefcase', 'trending', 'users']),
  iconColor: hexColorSchema,
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().min(4).max(240),
});

const stepCardSchema = z.object({
  number: z.string().trim().min(1).max(12),
  iconKey: z.enum(['book', 'chart', 'journal', 'repeat']),
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().min(4).max(280),
});

const faqItemSchema = z.object({
  q: z.string().trim().min(4).max(240),
  a: z.string().trim().min(4).max(1000),
});

const testimonialItemSchema = z.object({
  id: z.string().trim().min(1).max(60),
  rating: z.coerce.number().int().min(1).max(5),
  quote: z.string().trim().min(8).max(480),
  authorName: z.string().trim().min(2).max(80),
  authorMeta: z.string().trim().min(2).max(100),
  tone: z.enum(['sand', 'blush', 'ivory', 'sage']).optional(),
});

const marqueePillSchema = z.object({
  label: z.string().trim().min(2).max(48),
  iconKey: z
    .enum([
      'shield',
      'chart',
      'journal',
      'check',
      'clock',
      'users',
      'target',
      'book',
      'sparkles',
      'layers',
    ])
    .optional(),
  href: safeUrlSchema.optional(),
});

const tradeNoteSideSchema = z.object({
  tabLabel: z.string().trim().min(2).max(40),
  badgeLabel: z.string().trim().min(2).max(40),
  score: z.coerce.number().int().min(0).max(100),
  verdict: z.string().trim().min(2).max(40),
  rows: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(48),
        value: z.string().trim().min(2).max(240),
      })
    )
    .min(2)
    .max(6),
  takeaway: z.string().trim().min(4).max(280),
});

export const homePageConfigSchema = z.object({
  hero: z.object({
    backgroundImageUrl: safeAssetUrlSchema,
    backgroundImageAlt: z.string().trim().min(2).max(240),
    headline: z.string().trim().min(2).max(160),
    primaryCtaLabel: z.string().trim().min(1).max(60),
    primaryCtaHref: safeUrlSchema,
    secondaryCtaLabel: z.union([z.string().trim().max(60), z.literal('')]).optional(),
    secondaryCtaHref: z.union([safeUrlSchema, z.literal('')]).optional(),
  }),
  heroChart: z.object({
    ariaLabel: z.string().trim().min(2).max(160),
    symbol: z.string().trim().min(1).max(40),
    timeframeLabel: z.string().trim().min(1).max(30),
    replayBadgePrefix: z.string().trim().min(1).max(40),
    replayDaysAgo: z.coerce.number().int().min(30).max(3650),
    startPrice: z.coerce.number().positive().max(1000000),
    seed: z.coerce.number().int().min(1).max(999999),
    barStepSec: z.coerce.number().int().min(60).max(86400),
    sessionBars: z.coerce.number().int().min(10).max(240),
  }),
  whoSection: z
    .object({
      eyebrow: z.string().trim().min(1).max(60),
      heading: z.string().trim().min(2).max(140),
      subheading: z.string().trim().min(4).max(400),
      carouselLabel: z.string().trim().min(1).max(60),
      cards: z.array(whoCardSchema).min(1).max(8),
    })
    .optional(),
  tracksSection: z.object({
    eyebrow: z.string().trim().min(1).max(60),
    heading: z.string().trim().min(2).max(140),
    subheading: z.string().trim().min(4).max(400),
    browseAllLabel: z.string().trim().min(1).max(80),
    browseAllHref: safeUrlSchema,
    carouselLabel: z.string().trim().min(1).max(60),
    pathBadgePrefix: z.string().trim().min(1).max(20),
    comingSoonLabel: z.string().trim().min(1).max(60),
    explorePathLabel: z.string().trim().min(1).max(60),
    enrolledPillSuffix: z.string().trim().min(1).max(40),
    emptySearchPrefix: z.string().trim().min(1).max(120),
    emptySearchCtaPrefix: z.string().trim().min(1).max(120),
    loadingAriaLabel: z.string().trim().min(1).max(80),
  }),
  howSection: z
    .object({
      eyebrow: z.string().trim().min(1).max(60),
      heading: z.string().trim().min(2).max(140),
      carouselLabel: z.string().trim().min(1).max(60),
      steps: z.array(stepCardSchema).min(1).max(8),
    })
    .optional(),
  journalSection: z.object({
    imageUrl: safeAssetUrlSchema,
    imageAlt: z.string().trim().min(2).max(240),
    eyebrow: z.string().trim().min(1).max(60),
    heading: z.string().trim().min(2).max(180),
    subheading: z.string().trim().min(4).max(450),
    checklist: z.array(z.string().trim().min(2).max(200)).min(1).max(10),
  }),
  testimonialsSection: z.object({
    eyebrow: z.string().trim().min(1).max(60),
    headingPrimary: z.string().trim().min(2).max(120),
    headingMuted: z.string().trim().min(1).max(120),
    carouselLabel: z.string().trim().min(1).max(80),
    items: z.array(testimonialItemSchema).min(1).max(12),
  }),
  marqueeSection: z.object({
    eyebrow: z.string().trim().min(1).max(60),
    highlights: z.array(marqueePillSchema).min(3).max(16),
    topics: z.array(marqueePillSchema).min(3).max(18),
  }),
  journalCompareSection: z
    .object({
      eyebrow: z.string().trim().min(1).max(60),
      heading: z.string().trim().min(2).max(160),
      subheading: z.string().trim().min(4).max(320),
      sampleTag: z.string().trim().min(2).max(80),
      footnote: z.string().trim().min(4).max(200),
      impulse: tradeNoteSideSchema,
      reviewed: tradeNoteSideSchema,
    })
    .optional(),
  standardSection: z.object({
    eyebrow: z.string().trim().min(1).max(60),
    headingPrimary: z.string().trim().min(2).max(100),
    headingMuted: z.string().trim().min(1).max(100),
    leftTitle: z.string().trim().min(2).max(60),
    rightTitle: z.string().trim().min(2).max(60),
    footerNote: z.string().trim().min(4).max(320),
    pairs: z
      .array(
        z.object({
          before: z.string().trim().min(4).max(160),
          after: z.string().trim().min(4).max(160),
        })
      )
      .min(2)
      .max(10),
  }),
  faqSection: z.object({
    eyebrow: z.string().trim().min(1).max(60),
    heading: z.string().trim().min(2).max(140),
    subheadingPrefix: z.string().trim().min(1).max(120),
    contactLinkLabel: z.string().trim().min(1).max(80),
    contactLinkHref: safeUrlSchema,
    items: z.array(faqItemSchema).min(1).max(20),
  }),
  riskSection: z.object({
    title: z.string().trim().min(2).max(180),
    paragraphs: z.array(z.string().trim().min(4).max(600)).min(1).max(6),
  }),
  ctaSection: z.object({
    heading: z.string().trim().min(2).max(160),
    subheading: z.string().trim().min(4).max(320),
    buttonLabel: z.string().trim().min(1).max(60),
    buttonHref: safeUrlSchema,
  }),
});

const navLinkSchema = z.object({
  label: z.string().trim().min(1).max(40),
  href: safeUrlSchema,
  sectionId: z.string().trim().max(40).optional(),
  matchPrefix: z.string().trim().max(60).optional(),
  requiresAuth: z.boolean().optional(),
});

const footerColumnSchema = z.object({
  heading: z.string().trim().min(1).max(40),
  links: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        href: safeUrlSchema,
        authVisibility: z.enum(['all', 'guest', 'auth']).optional(),
      })
    )
    .min(1)
    .max(10),
});

const mobileTabSchema = z.object({
  label: z.string().trim().min(1).max(24),
  href: safeUrlSchema,
  iconKey: z.enum(['home', 'courses', 'practice', 'mentors', 'learning', 'login']),
  exact: z.boolean().optional(),
  authMode: z.enum(['always', 'auth-slot', 'guest-slot']).optional(),
});

const loopStepSchema = z.object({
  key: z.enum(['learn', 'practise', 'review', 'improve']),
  num: z.string().trim().min(1).max(6),
  label: z.string().trim().min(1).max(30),
  meta: z.string().trim().min(1).max(50),
  href: safeUrlSchema,
});

export const siteConfigSchema = z.object({
  brandName: z.string().trim().min(1).max(60),
  siteTitle: z.string().trim().min(2).max(120).optional(),
  siteDescription: z.string().trim().min(4).max(320).optional(),
  header: z.object({
    searchPlaceholder: z.string().trim().min(1).max(60),
    loginLabel: z.string().trim().min(1).max(30),
    signupLabel: z.string().trim().min(1).max(40),
    startCtaLabel: z.string().trim().min(1).max(40),
    startCtaHref: safeUrlSchema,
    signOutLabel: z.string().trim().min(1).max(30),
    navLinks: z.array(navLinkSchema).min(1).max(8),
    drawerExtraLinks: z.array(navLinkSchema).min(0).max(8),
  }),
  footer: z.object({
    description: z.string().trim().min(4).max(320),
    columns: z.array(footerColumnSchema).min(1).max(4),
    legalText: z.string().trim().min(4).max(500),
    copyrightText: z.string().trim().min(1).max(120),
  }),
  mobileNav: z.object({
    ariaLabel: z.string().trim().min(1).max(80),
    tabs: z.array(mobileTabSchema).min(3).max(6),
  }),
  loopBar: z.object({
    ariaLabel: z.string().trim().min(1).max(80),
    steps: z.array(loopStepSchema).min(4).max(4),
  }),
});

/**
 * Strictly reads `page:home` from PostgreSQL `settings` with NO hardcoded runtime fallback.
 */
export async function getHomePageConfig() {
  const row = await prisma.platformSetting.findUnique({
    where: { key: HOME_PAGE_KEY },
  });
  if (!row) {
    throw new AppError(
      404,
      'HOME_PAGE_NOT_CONFIGURED',
      'Homepage content is not configured in PostgreSQL (`page:home`).'
    );
  }
  const parsed = homePageConfigSchema.safeParse(row.valueJson);
  if (!parsed.success) {
    throw new AppError(
      500,
      'HOME_PAGE_INVALID',
      'Stored homepage configuration failed schema validation.'
    );
  }
  return {
    config: parsed.data,
    updatedAt: row.updatedAt,
  };
}

/**
 * Returns admin editor state for `page:home` without injecting fake defaults.
 */
export async function getAdminHomePageConfig() {
  const row = await prisma.platformSetting.findUnique({
    where: { key: HOME_PAGE_KEY },
  });
  if (!row) {
    return { exists: false, config: null, updatedAt: null };
  }
  const parsed = homePageConfigSchema.safeParse(row.valueJson);
  if (!parsed.success) {
    return {
      exists: true,
      config: null,
      updatedAt: row.updatedAt,
      validationError: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }
  return {
    exists: true,
    config: parsed.data,
    updatedAt: row.updatedAt,
  };
}

export async function saveHomePageConfig(actorId, rawPayload) {
  const config = homePageConfigSchema.parse(rawPayload);
  const row = await prisma.platformSetting.upsert({
    where: { key: HOME_PAGE_KEY },
    update: {
      valueJson: config,
      updatedBy: actorId,
    },
    create: {
      key: HOME_PAGE_KEY,
      valueJson: config,
      description: 'CMS-managed sections, copy, images, chart parameters, and FAQs for `/`.',
      updatedBy: actorId,
    },
  });

  await recordAuditLog({
    actorId,
    action: 'PAGE_CONFIG_UPDATED',
    entityType: 'SETTING',
    metaJson: { key: HOME_PAGE_KEY },
  });

  return { config, updatedAt: row.updatedAt };
}

/**
 * Strictly reads `site:global` from PostgreSQL `settings` with NO hardcoded runtime fallback.
 */
export async function getSiteConfig() {
  const row = await prisma.platformSetting.findUnique({
    where: { key: SITE_CONFIG_KEY },
  });
  if (!row) {
    throw new AppError(
      404,
      'SITE_CONFIG_NOT_CONFIGURED',
      'Global site configuration is not configured in PostgreSQL (`site:global`).'
    );
  }
  const parsed = siteConfigSchema.safeParse(row.valueJson);
  if (!parsed.success) {
    throw new AppError(
      500,
      'SITE_CONFIG_INVALID',
      'Stored site configuration failed schema validation.'
    );
  }
  return {
    config: parsed.data,
    updatedAt: row.updatedAt,
  };
}

/**
 * Returns admin editor state for `site:global` without injecting fake defaults.
 */
export async function getAdminSiteConfig() {
  const row = await prisma.platformSetting.findUnique({
    where: { key: SITE_CONFIG_KEY },
  });
  if (!row) {
    return { exists: false, config: null, updatedAt: null };
  }
  const parsed = siteConfigSchema.safeParse(row.valueJson);
  if (!parsed.success) {
    return {
      exists: true,
      config: null,
      updatedAt: row.updatedAt,
      validationError: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }
  return {
    exists: true,
    config: parsed.data,
    updatedAt: row.updatedAt,
  };
}

export async function saveSiteConfig(actorId, rawPayload) {
  const config = siteConfigSchema.parse(rawPayload);
  const row = await prisma.platformSetting.upsert({
    where: { key: SITE_CONFIG_KEY },
    update: {
      valueJson: config,
      updatedBy: actorId,
    },
    create: {
      key: SITE_CONFIG_KEY,
      valueJson: config,
      description: 'CMS-managed global brand, navigation links, footer copy, and mobile tab bar (`site:global`).',
      updatedBy: actorId,
    },
  });

  await recordAuditLog({
    actorId,
    action: 'SITE_CONFIG_UPDATED',
    entityType: 'SETTING',
    metaJson: { key: SITE_CONFIG_KEY },
  });

  return { config, updatedAt: row.updatedAt };
}
