import { z } from 'zod';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';

export const SEO_CONFIG_KEY = 'seo:global';

const safeOptionalAssetUrl = z
  .string()
  .trim()
  .max(600)
  .refine(
    (val) => val === '' || val.startsWith('/') || /^https?:\/\//i.test(val),
    'URL must start with https://, http://, or /'
  )
  .default('');

const safeOptionalCanonicalUrl = z
  .string()
  .trim()
  .max(600)
  .refine(
    (val) => val === '' || val.startsWith('/') || /^https?:\/\//i.test(val),
    'Canonical URL must start with https://, http://, or /'
  )
  .default('');

const safeSiteOriginUrl = z
  .string()
  .trim()
  .min(1, 'Site URL is required.')
  .max(300)
  .refine((val) => /^https?:\/\//i.test(val), 'Site URL must start with https:// or http://')
  .transform((val) => val.replace(/\/+$/, ''));

const safeRoutePath = z
  .string()
  .trim()
  .min(1, 'Page path is required.')
  .max(200)
  .refine((val) => val.startsWith('/'), 'Page path must start with /')
  .transform((val) => (val.length > 1 ? val.replace(/\/+$/, '') : val));

const seoPageEntrySchema = z.object({
  path: safeRoutePath,
  title: z.string().trim().min(1, 'Title is required.').max(140),
  description: z.string().trim().min(1, 'Description is required.').max(320),
  keywords: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  ogImageUrl: safeOptionalAssetUrl,
  canonicalUrl: safeOptionalCanonicalUrl,
  noIndex: z.boolean().default(false),
  includeInSitemap: z.boolean().default(true),
  changeFrequency: z
    .enum(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'])
    .default('weekly'),
  priority: z.coerce.number().min(0).max(1).default(0.7),
});

export const seoConfigSchema = z.object({
  siteUrl: safeSiteOriginUrl,
  siteName: z.string().trim().min(1, 'Site name is required.').max(80),
  titleTemplate: z
    .string()
    .trim()
    .max(100)
    .refine(
      (val) => val === '' || val.includes('%s'),
      'Title template must include %s (for example: %s | Practice Desk) or be left empty.'
    )
    .default('%s'),
  defaultTitle: z.string().trim().min(2, 'Default title is required.').max(140),
  defaultDescription: z.string().trim().min(4, 'Default description is required.').max(320),
  defaultKeywords: z.array(z.string().trim().min(1).max(60)).max(25).default([]),
  defaultOgImageUrl: safeOptionalAssetUrl,
  ogType: z.enum(['website', 'article']).default('website'),
  locale: z.string().trim().min(2).max(20).default('en_IN'),
  twitterCard: z.enum(['summary_large_image', 'summary']).default('summary_large_image'),
  twitterHandle: z.string().trim().max(40).default(''),
  googleSiteVerification: z.string().trim().max(120).default(''),
  robotsIndex: z.boolean().default(true),
  robotsFollow: z.boolean().default(true),
  sitemapEnabled: z.boolean().default(true),
  robotsDisallowPaths: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(120)
        .refine((val) => val.startsWith('/'), 'Disallow path must start with /')
    )
    .max(40)
    .default([]),
  enableStructuredData: z.boolean().default(true),
  organizationLogoUrl: safeOptionalAssetUrl,
  pages: z
    .array(seoPageEntrySchema)
    .max(60)
    .refine(
      (pages) => {
        const seen = new Set();
        for (const p of pages) {
          if (seen.has(p.path)) return false;
          seen.add(p.path);
        }
        return true;
      },
      'Each page path must be unique.'
    )
    .default([]),
});

/**
 * Strictly reads `seo:global` from PostgreSQL `settings` with NO hardcoded runtime fallback.
 */
export async function getSeoConfig() {
  const row = await prisma.platformSetting.findUnique({
    where: { key: SEO_CONFIG_KEY },
  });
  if (!row) {
    throw new AppError(
      404,
      'SEO_CONFIG_NOT_CONFIGURED',
      'SEO configuration is not configured in PostgreSQL (`seo:global`).'
    );
  }
  const parsed = seoConfigSchema.safeParse(row.valueJson);
  if (!parsed.success) {
    throw new AppError(
      500,
      'SEO_CONFIG_INVALID',
      'Stored SEO configuration failed schema validation.'
    );
  }
  return {
    config: parsed.data,
    updatedAt: row.updatedAt,
  };
}

/**
 * Returns admin editor state for `seo:global` without injecting fake defaults.
 */
export async function getAdminSeoConfig() {
  const row = await prisma.platformSetting.findUnique({
    where: { key: SEO_CONFIG_KEY },
  });
  if (!row) {
    return { exists: false, config: null, updatedAt: null };
  }
  const parsed = seoConfigSchema.safeParse(row.valueJson);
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

/**
 * Validates and persists `seo:global` into PostgreSQL `settings` and logs an audit entry.
 */
export async function saveSeoConfig(actorId, rawPayload) {
  const config = seoConfigSchema.parse(rawPayload);
  const row = await prisma.platformSetting.upsert({
    where: { key: SEO_CONFIG_KEY },
    update: {
      valueJson: config,
      updatedBy: actorId,
    },
    create: {
      key: SEO_CONFIG_KEY,
      valueJson: config,
      description:
        'CMS-managed SEO defaults, Open Graph, Twitter cards, robots.txt, sitemap.xml, JSON-LD, and per-page meta overrides (`seo:global`).',
      updatedBy: actorId,
    },
  });

  await recordAuditLog({
    actorId,
    action: 'SEO_CONFIG_UPDATED',
    entityType: 'SETTING',
    metaJson: { key: SEO_CONFIG_KEY, pageCount: config.pages.length },
  });

  return { config, updatedAt: row.updatedAt };
}

/**
 * Builds dynamic sitemap entries from strict `seo:global` + live published courses,
 * verified educators, and upcoming/live public webinars.
 */
export async function getSitemapPayload() {
  const { config, updatedAt } = await getSeoConfig();
  if (!config.sitemapEnabled || !config.robotsIndex) {
    return {
      enabled: false,
      siteUrl: config.siteUrl,
      entries: [],
      updatedAt,
    };
  }

  const now = new Date();
  const [courses, educators, webinars] = await prisma.$transaction([
    prisma.course.findMany({
      where: { status: 'PUBLISHED', deletedAt: null },
      orderBy: { updatedAt: 'desc' },
      select: { slug: true, updatedAt: true },
    }),
    prisma.educatorProfile.findMany({
      where: { verificationStatus: 'VERIFIED', deletedAt: null },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, updatedAt: true },
    }),
    prisma.webinar.findMany({
      where: {
        deletedAt: null,
        status: { in: ['SCHEDULED', 'LIVE'] },
        endsAt: { gt: now },
      },
      orderBy: { startsAt: 'asc' },
      select: { slug: true, updatedAt: true },
    }),
  ]);

  const staticEntries = config.pages
    .filter((p) => p.includeInSitemap && !p.noIndex)
    .map((p) => ({
      url: `${config.siteUrl}${p.path === '/' ? '' : p.path}`,
      lastModified: updatedAt,
      changeFrequency: p.changeFrequency,
      priority: p.priority,
    }));

  const courseEntries = courses.map((c) => ({
    url: `${config.siteUrl}/programmes/${c.slug}`,
    lastModified: c.updatedAt,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  const educatorEntries = educators.map((e) => ({
    url: `${config.siteUrl}/educators/${e.id}`,
    lastModified: e.updatedAt,
    changeFrequency: 'monthly',
    priority: 0.65,
  }));

  const webinarEntries = webinars.map((w) => ({
    url: `${config.siteUrl}/webinars/${w.slug}`,
    lastModified: w.updatedAt,
    changeFrequency: 'daily',
    priority: 0.75,
  }));

  return {
    enabled: true,
    siteUrl: config.siteUrl,
    entries: [...staticEntries, ...courseEntries, ...educatorEntries, ...webinarEntries],
    updatedAt,
  };
}

