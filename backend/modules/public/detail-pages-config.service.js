import { z } from 'zod';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';

export const PROGRAMME_DETAIL_KEY = 'page:programme-detail';
export const EDUCATOR_DETAIL_KEY = 'page:educator-detail';
export const CERTIFICATE_DETAIL_KEY = 'page:certificate-detail';

const optionSchema = z.object({
  value: z.string().trim().min(1).max(20),
  label: z.string().trim().min(1).max(80),
});

export const programmeDetailConfigSchema = z.object({
  programmesBreadcrumbLabel: z.string().trim().min(1).max(40),
  officialBadge: z.string().trim().min(1).max(40),
  enrolledBadge: z.string().trim().min(1).max(30),
  freeStarterBadge: z.string().trim().min(1).max(40),
  freePriceLabel: z.string().trim().min(1).max(30),
  newRatingLabel: z.string().trim().min(1).max(20),
  educatorPrefix: z.string().trim().min(1).max(30),
  verifiedTag: z.string().trim().min(1).max(40),
  unverifiedTag: z.string().trim().min(1).max(40),
  verifiedMentorLabel: z.string().trim().min(1).max(40),
  defaultChartCompliance: z.string().trim().min(4).max(160),
  defaultPrerequisitesText: z.string().trim().min(4).max(200),
  defaultEligibilityText: z.string().trim().min(4).max(240),
  defaultCertificateText: z.string().trim().min(4).max(160),
  previewBadgeLabel: z.string().trim().min(1).max(40),
  jumpTabOverview: z.string().trim().min(1).max(24),
  jumpTabSyllabus: z.string().trim().min(1).max(24),
  jumpTabRubric: z.string().trim().min(1).max(24),
  jumpTabMentor: z.string().trim().min(1).max(24),
  jumpTabReviews: z.string().trim().min(1).max(24),
  highlightsAriaLabel: z.string().trim().min(1).max(60),
  certificateTileTitle: z.string().trim().min(1).max(30),
  certificateTileSub: z.string().trim().min(1).max(40),
  chartsTileSub: z.string().trim().min(1).max(40),
  objectivesHeading: z.string().trim().min(1).max(60),
  outcomesHeading: z.string().trim().min(1).max(60),
  topicsHeading: z.string().trim().min(1).max(60),
  curriculumHeading: z.string().trim().min(1).max(60),
  expandAllLabel: z.string().trim().min(1).max(40),
  collapseAllLabel: z.string().trim().min(1).max(40),
  freePreviewLabel: z.string().trim().min(1).max(30),
  playLessonLabel: z.string().trim().min(1).max(30),
  lockedLabel: z.string().trim().min(1).max(30),
  checkingLabel: z.string().trim().min(1).max(30),
  prerequisitesHeading: z.string().trim().min(1).max(60),
  recommendedPrereqsLabel: z.string().trim().min(1).max(60),
  descriptionHeading: z.string().trim().min(1).max(40),
  rubricHeadingFiveByTwenty: z.string().trim().min(1).max(60),
  rubricHeadingCustom: z.string().trim().min(1).max(60),
  rubricTabFiveByTwenty: z.string().trim().min(1).max(30),
  rubricTabCustom: z.string().trim().min(1).max(30),
  rubricIntroPrefix: z.string().trim().min(4).max(160),
  educatorHeading: z.string().trim().min(1).max(60),
  viewEducatorProfileLabel: z.string().trim().min(1).max(50),
  enrolmentTabLabel: z.string().trim().min(1).max(40),
  watchPreviewCta: z.string().trim().min(1).max(60),
  inspectSyllabusCta: z.string().trim().min(1).max(60),
  alreadyEnrolledNotice: z.string().trim().min(4).max(120),
  openPlayerCta: z.string().trim().min(1).max(50),
  openPlayerShortCta: z.string().trim().min(1).max(30),
  enrolFreeCta: z.string().trim().min(1).max(60),
  enrolFreeShortCta: z.string().trim().min(1).max(30),
  enrollingBusyLabel: z.string().trim().min(1).max(30),
  addToBagCta: z.string().trim().min(1).max(40),
  viewInBagCta: z.string().trim().min(1).max(40),
  goToBagShortCta: z.string().trim().min(1).max(30),
  proceedEnrolCta: z.string().trim().min(1).max(40),
  includedHeading: z.string().trim().min(1).max(60),
  reviewFormHeading: z.string().trim().min(1).max(80),
  reviewRatingLabel: z.string().trim().min(1).max(40),
  reviewRatingOptions: z.array(optionSchema).min(1).max(10),
  reviewCommentLabel: z.string().trim().min(1).max(100),
  reviewCommentPlaceholder: z.string().trim().min(1).max(160),
  publishReviewCta: z.string().trim().min(1).max(40),
  publishingReviewLabel: z.string().trim().min(1).max(40),
  reviewPublishedNotice: z.string().trim().min(4).max(120),
  emptyReviewsText: z.string().trim().min(4).max(200),
  lockedModalHeading: z.string().trim().min(1).max(80),
  lockedBuyNowCta: z.string().trim().min(1).max(60),
  lockedGoToBagCta: z.string().trim().min(1).max(60),
  lockedEnrolFreeCta: z.string().trim().min(1).max(60),
  cancelLabel: z.string().trim().min(1).max(30),
  closePreviewLabel: z.string().trim().min(1).max(30),
  stickyEnrolledNote: z.string().trim().min(1).max(50),
  stickyFreeNote: z.string().trim().min(1).max(50),
  stickyInBagNote: z.string().trim().min(1).max(50),
  stickyPaidNote: z.string().trim().min(1).max(50),
  notFoundText: z.string().trim().min(4).max(120),
  backToProgrammesLabel: z.string().trim().min(1).max(50),
});

export const educatorDetailConfigSchema = z.object({
  homeBreadcrumbLabel: z.string().trim().min(1).max(30),
  mentorsBreadcrumbLabel: z.string().trim().min(1).max(40),
  unavailableHeading: z.string().trim().min(1).max(80),
  unavailableFallbackText: z.string().trim().min(4).max(200),
  browseMentorsCta: z.string().trim().min(1).max(50),
  returnHomeCta: z.string().trim().min(1).max(40),
  verifiedFacultyBadge: z.string().trim().min(1).max(50),
  sebiRegisteredBadge: z.string().trim().min(1).max(40),
  educatorOnlyBadge: z.string().trim().min(1).max(60),
  metricRatingLabel: z.string().trim().min(1).max(40),
  metricExperienceLabel: z.string().trim().min(1).max(40),
  metricLanguagesLabel: z.string().trim().min(1).max(40),
  metricCoursesLabel: z.string().trim().min(1).max(40),
  yearsSuffix: z.string().trim().min(1).max(20),
  newRatingLabel: z.string().trim().min(1).max(20),
  bioHeading: z.string().trim().min(1).max(80),
  teachingBackgroundLabel: z.string().trim().min(1).max(50),
  methodLabel: z.string().trim().min(1).max(60),
  credentialsHeading: z.string().trim().min(1).max(80),
  focusAreasLabel: z.string().trim().min(1).max(60),
  educationLabel: z.string().trim().min(1).max(60),
  certificationsLabel: z.string().trim().min(1).max(60),
  externalWebsiteLabel: z.string().trim().min(1).max(60),
  publishedHeadingPrefix: z.string().trim().min(1).max(60),
  allProgrammesLabel: z.string().trim().min(1).max(40),
  noPublishedCoursesText: z.string().trim().min(4).max(200),
  enrolledBadge: z.string().trim().min(1).max(30),
  alreadyEnrolledNote: z.string().trim().min(4).max(120),
  freePriceLabel: z.string().trim().min(1).max(30),
  inspectSyllabusLabel: z.string().trim().min(1).max(40),
  openPlayerLabel: z.string().trim().min(1).max(40),
  addToBagLabel: z.string().trim().min(1).max(40),
  inBagLabel: z.string().trim().min(1).max(40),
  verificationHeading: z.string().trim().min(1).max(80),
  basedInPrefix: z.string().trim().min(1).max(30),
  countrySuffix: z.string().trim().min(1).max(30),
  verifiedOnPrefix: z.string().trim().min(1).max(30),
  verifiedOnSuffix: z.string().trim().min(1).max(60),
  sebiDisclosurePrefix: z.string().trim().min(1).max(40),
  nonSebiDisclosureText: z.string().trim().min(4).max(160),
  complianceBodyText: z.string().trim().min(4).max(400),
  complianceLinkLabel: z.string().trim().min(1).max(40),
  complianceLinkUrl: z
    .string()
    .trim()
    .refine((v) => /^https?:\/\//i.test(v), 'Must be an https:// or http:// URL'),
  exploreAllProgrammesLabel: z.string().trim().min(1).max(50),
});

export const certificateDetailConfigSchema = z.object({
  notFoundHeading: z.string().trim().min(1).max(80),
  notFoundFallbackText: z.string().trim().min(4).max(200),
  exploreCtaLabel: z.string().trim().min(1).max(50),
  verifiedRecordBadge: z.string().trim().min(1).max(60),
  idPrefix: z.string().trim().min(1).max(20),
  typeSuffix: z.string().trim().min(1).max(50),
  bodyPrefix: z.string().trim().min(4).max(180),
  bodyGuidedBy: z.string().trim().min(1).max(40),
  issuedOnLabel: z.string().trim().min(1).max(40),
  certificateIdLabel: z.string().trim().min(1).max(40),
  leadEducatorLabel: z.string().trim().min(1).max(40),
  viewSyllabusCta: z.string().trim().min(1).max(50),
  backToDeskCta: z.string().trim().min(1).max(50),
});

const DETAIL_REGISTRY = {
  'programme-detail': {
    key: PROGRAMME_DETAIL_KEY,
    schema: programmeDetailConfigSchema,
    label: 'Programme detail page',
  },
  'educator-detail': {
    key: EDUCATOR_DETAIL_KEY,
    schema: educatorDetailConfigSchema,
    label: 'Educator profile page',
  },
  'certificate-detail': {
    key: CERTIFICATE_DETAIL_KEY,
    schema: certificateDetailConfigSchema,
    label: 'Certificate verification page',
  },
};

function resolveDetailEntry(name) {
  const entry = DETAIL_REGISTRY[name];
  if (!entry) {
    throw new AppError(404, 'PAGE_NOT_FOUND', `Unknown detail page config: ${name}`);
  }
  return entry;
}

export async function getDetailPageConfig(name) {
  const { key, schema, label } = resolveDetailEntry(name);
  const row = await prisma.platformSetting.findUnique({ where: { key } });
  if (!row) {
    throw new AppError(404, 'PAGE_NOT_CONFIGURED', `${label} is not configured in PostgreSQL (${key}).`);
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

export async function getAdminDetailPageConfig(name) {
  const { key, schema } = resolveDetailEntry(name);
  const row = await prisma.platformSetting.findUnique({ where: { key } });
  if (!row) return { exists: false, config: null, updatedAt: null };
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

export async function saveDetailPageConfig(name, actorId, rawPayload) {
  const { key, schema, label } = resolveDetailEntry(name);
  const config = schema.parse(rawPayload);
  const row = await prisma.platformSetting.upsert({
    where: { key },
    update: { valueJson: config, updatedBy: actorId },
    create: {
      key,
      valueJson: config,
      description: `CMS-managed copy, badges, disclosures, and UI labels for ${label} (${key}).`,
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
