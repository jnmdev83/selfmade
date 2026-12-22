import { z } from 'zod';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';

export const EDUCATORS_PAGE_KEY = 'page:educators';
export const MENTORSHIP_PAGE_KEY = 'page:mentorship';
export const PRACTICE_PAGE_KEY = 'page:practice';

const optionSchema = z.object({
  value: z.string().trim().max(60),
  label: z.string().trim().min(1).max(80),
});

export const educatorsPageConfigSchema = z.object({
  heroKicker: z.string().trim().min(1).max(80),
  heroTitle: z.string().trim().min(2).max(140),
  heroLead: z.string().trim().min(4).max(500),
  searchLabel: z.string().trim().min(1).max(60),
  searchPlaceholder: z.string().trim().min(1).max(80),
  specialisationLabel: z.string().trim().min(1).max(60),
  specialisationOptions: z.array(optionSchema).min(1).max(20),
  languageLabel: z.string().trim().min(1).max(60),
  languageOptions: z.array(optionSchema).min(1).max(20),
  resetLabel: z.string().trim().min(1).max(40),
  emptyText: z.string().trim().min(4).max(200),
  emptyCtaLabel: z.string().trim().min(1).max(60),
  verifiedBadge: z.string().trim().min(1).max(40),
  sebiBadge: z.string().trim().min(1).max(40),
  educatorOnlyBadge: z.string().trim().min(1).max(40),
  experienceSuffix: z.string().trim().min(1).max(40),
  viewProfileLabel: z.string().trim().min(1).max(40),
  flagshipCourseLabel: z.string().trim().min(1).max(50),
  itemLabel: z.string().trim().min(1).max(30),
});

export const mentorshipPageConfigSchema = z.object({
  title: z.string().trim().min(2).max(140),
  subtitle: z.string().trim().min(4).max(400),
  formatAriaLabel: z.string().trim().min(1).max(80),
  formatOptions: z.array(optionSchema).min(1).max(10),
  bookedSectionHeading: z.string().trim().min(2).max(120),
  availableSectionHeading: z.string().trim().min(2).max(120),
  emptySlotsText: z.string().trim().min(4).max(200),
  oneToOneLabel: z.string().trim().min(1).max(40),
  groupLabel: z.string().trim().min(1).max(40),
  freeLabel: z.string().trim().min(1).max(30),
  mentorPrefix: z.string().trim().min(1).max(30),
  goalLabel: z.string().trim().min(1).max(40),
  learningPlanLabel: z.string().trim().min(1).max(60),
  joinSessionLabel: z.string().trim().min(1).max(40),
  cancelLabel: z.string().trim().min(1).max(30),
  bookedBadge: z.string().trim().min(1).max(30),
  signInToBookLabel: z.string().trim().min(1).max(50),
  goalPlaceholder: z.string().trim().min(1).max(100),
  defaultGoalNote: z.string().trim().min(4).max(240),
  bookButtonLabel: z.string().trim().min(1).max(50),
  bookingBusyLabel: z.string().trim().min(1).max(40),
  fullLabel: z.string().trim().min(1).max(30),
  bookSuccessNotice: z.string().trim().min(4).max(200),
  cancelSuccessNotice: z.string().trim().min(4).max(120),
  bookingsItemLabel: z.string().trim().min(1).max(30),
  slotsItemLabel: z.string().trim().min(1).max(30),
});

export const practicePageConfigSchema = z.object({
  title: z.string().trim().min(2).max(140),
  subtitle: z.string().trim().min(4).max(400),
  filterAriaLabel: z.string().trim().min(1).max(80),
  typeOptions: z.array(optionSchema).min(1).max(12),
  emptyText: z.string().trim().min(4).max(200),
  historicalBadgeSuffix: z.string().trim().min(1).max(40),
  signInPrompt: z.string().trim().min(4).max(260),
  signInLabel: z.string().trim().min(1).max(40),
  supportLabel: z.string().trim().min(1).max(60),
  supportPlaceholder: z.string().trim().min(1).max(40),
  resistanceLabel: z.string().trim().min(1).max(60),
  resistancePlaceholder: z.string().trim().min(1).max(40),
  directionLabel: z.string().trim().min(1).max(40),
  quantityLabel: z.string().trim().min(1).max(50),
  entryLabel: z.string().trim().min(1).max(50),
  entryPlaceholder: z.string().trim().min(1).max(40),
  stopLabel: z.string().trim().min(1).max(50),
  stopPlaceholder: z.string().trim().min(1).max(40),
  targetLabel: z.string().trim().min(1).max(50),
  targetPlaceholder: z.string().trim().min(1).max(40),
  reasoningLabel: z.string().trim().min(1).max(80),
  reasoningPlaceholder: z.string().trim().min(1).max(200),
  submitLabel: z.string().trim().min(1).max(50),
  submittingLabel: z.string().trim().min(1).max(40),
  pastAttemptsHeading: z.string().trim().min(1).max(60),
  lastScorePrefix: z.string().trim().min(1).max(40),
  itemLabel: z.string().trim().min(1).max(30),
});

const REGISTRY = {
  educators: { key: EDUCATORS_PAGE_KEY, schema: educatorsPageConfigSchema, label: 'Educators directory page' },
  mentorship: { key: MENTORSHIP_PAGE_KEY, schema: mentorshipPageConfigSchema, label: 'Mentorship listing page' },
  practice: { key: PRACTICE_PAGE_KEY, schema: practicePageConfigSchema, label: 'Practice Lab listing page' },
};

function resolveEntry(name) {
  const entry = REGISTRY[name];
  if (!entry) {
    throw new AppError(404, 'PAGE_NOT_FOUND', `Unknown listing page config: ${name}`);
  }
  return entry;
}

/**
 * Strictly reads a listing page config from PostgreSQL `settings` with NO hardcoded runtime fallback.
 */
export async function getListingPageConfig(name) {
  const { key, schema, label } = resolveEntry(name);
  const row = await prisma.platformSetting.findUnique({ where: { key } });
  if (!row) {
    throw new AppError(
      404,
      'PAGE_NOT_CONFIGURED',
      `${label} is not configured in PostgreSQL (${key}).`
    );
  }
  const parsed = schema.safeParse(row.valueJson);
  if (!parsed.success) {
    throw new AppError(
      500,
      'PAGE_CONFIG_INVALID',
      `Stored ${key} config failed validation: ${parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`
    );
  }
  return { config: parsed.data, updatedAt: row.updatedAt };
}

/**
 * Admin state getter without injecting fake defaults.
 */
export async function getAdminListingPageConfig(name) {
  const { key, schema } = resolveEntry(name);
  const row = await prisma.platformSetting.findUnique({ where: { key } });
  if (!row) {
    return { exists: false, config: null, updatedAt: null };
  }
  const parsed = schema.safeParse(row.valueJson);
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
  return { exists: true, config: parsed.data, updatedAt: row.updatedAt };
}

export async function saveListingPageConfig(name, actorId, rawPayload) {
  const { key, schema, label } = resolveEntry(name);
  const config = schema.parse(rawPayload);
  const row = await prisma.platformSetting.upsert({
    where: { key },
    update: { valueJson: config, updatedBy: actorId },
    create: {
      key,
      valueJson: config,
      description: `CMS-managed copy, filters, and labels for ${label} (${key}).`,
      updatedBy: actorId,
    },
  });

  await recordAuditLog({
    actorId,
    action: 'PAGE_CONFIG_UPDATED',
    entityType: 'SETTING',
    metaJson: { key },
  });

  return { config, updatedAt: row.updatedAt };
}
