import 'dotenv/config';
import { prisma } from '../config/db.js';
import {
  PROGRAMME_DETAIL_KEY,
  EDUCATOR_DETAIL_KEY,
  CERTIFICATE_DETAIL_KEY,
  programmeDetailConfigSchema,
  educatorDetailConfigSchema,
  certificateDetailConfigSchema,
} from '../modules/public/detail-pages-config.service.js';

const PROGRAMME_DETAIL_SEED = {
  programmesBreadcrumbLabel: 'Programmes',
  officialBadge: 'Official LearnNEarn',
  enrolledBadge: 'Enrolled',
  freeStarterBadge: 'Free Starter',
  freePriceLabel: 'Free',
  newRatingLabel: 'New',
  educatorPrefix: 'Educator:',
  verifiedTag: 'Quality-verified',
  unverifiedTag: 'Pending verification',
  verifiedMentorLabel: 'Quality-verified mentor',
  defaultChartCompliance: 'Historical NSE/BSE charts >= 30 days',
  defaultPrerequisitesText: 'No prior trading experience required.',
  defaultEligibilityText: 'Open to learners 18 years and older under Indian DPDP age guidelines.',
  defaultCertificateText: 'Completion record (non-professional)',
  previewBadgeLabel: 'Preview free lesson',
  jumpTabOverview: 'Overview',
  jumpTabSyllabus: 'Syllabus',
  jumpTabRubric: 'Rubric',
  jumpTabMentor: 'Mentor',
  jumpTabReviews: 'Reviews',
  highlightsAriaLabel: 'Course highlights',
  certificateTileTitle: 'Certificate',
  certificateTileSub: 'Completion record',
  chartsTileSub: '30d+ NSE charts',
  objectivesHeading: 'Learning objectives',
  outcomesHeading: 'Learning outcomes',
  topicsHeading: 'Explore related topics',
  curriculumHeading: 'Course curriculum',
  expandAllLabel: 'Expand all modules',
  collapseAllLabel: 'Collapse all modules',
  freePreviewLabel: 'Free preview',
  playLessonLabel: 'Play lesson',
  lockedLabel: 'Locked',
  checkingLabel: 'Checking…',
  prerequisitesHeading: 'Prerequisites & eligibility',
  recommendedPrereqsLabel: 'Recommended prerequisite programmes:',
  descriptionHeading: 'Description',
  rubricHeadingFiveByTwenty: '5×20 Assessment Rubric',
  rubricHeadingCustom: 'Assessment Rubric',
  rubricTabFiveByTwenty: '5×20 Rubric',
  rubricTabCustom: 'Assessment Rubric',
  rubricIntroPrefix: 'Practical chart submissions are scored on this',
  educatorHeading: 'Educator profile',
  viewEducatorProfileLabel: 'View full educator profile',
  enrolmentTabLabel: 'Enrolment Desk',
  watchPreviewCta: 'Watch free lesson preview',
  inspectSyllabusCta: 'Inspect full syllabus below',
  alreadyEnrolledNotice: 'You are already enrolled in this programme.',
  openPlayerCta: 'Open Lesson Player →',
  openPlayerShortCta: 'Open Player →',
  enrolFreeCta: 'Enrol Free & Start Learning',
  enrolFreeShortCta: 'Enrol Free',
  enrollingBusyLabel: 'Enrolling…',
  addToBagCta: 'Add to Study Bag',
  viewInBagCta: 'View in Study Bag',
  goToBagShortCta: 'Go to Bag →',
  proceedEnrolCta: 'Proceed to Enrol',
  includedHeading: 'Included on your study desk:',
  reviewFormHeading: 'Share your verified student review',
  reviewRatingLabel: 'Rating',
  reviewRatingOptions: [
    { value: '5', label: '5 — Clear & well-structured' },
    { value: '4', label: '4 — Helpful' },
    { value: '3', label: '3 — Satisfactory' },
    { value: '2', label: '2 — Needs improvement' },
    { value: '1', label: '1 — Poor' },
  ],
  reviewCommentLabel: 'Review notes (no profit claims or stock tips)',
  reviewCommentPlaceholder:
    'Comment on curriculum clarity, chart drills, or educator feedback…',
  publishReviewCta: 'Publish Review',
  publishingReviewLabel: 'Publishing…',
  reviewPublishedNotice: 'Your verified student review has been published.',
  emptyReviewsText:
    'No published student reviews yet. Only authenticated student reviews free of profit claims are shown.',
  lockedModalHeading: 'Purchase programme to unlock',
  lockedBuyNowCta: 'Buy Now · Proceed to Enrol',
  lockedGoToBagCta: 'Go to Study Bag & Checkout',
  lockedEnrolFreeCta: 'Enrol Free & Play Lesson',
  cancelLabel: 'Cancel',
  closePreviewLabel: 'Close preview',
  stickyEnrolledNote: 'Enrolled · Full access',
  stickyFreeNote: 'Free starter course',
  stickyInBagNote: 'Ready in Study Bag',
  stickyPaidNote: '7-day refund eligible',
  notFoundText: 'Programme not found.',
  backToProgrammesLabel: 'Back to programmes',
};

const EDUCATOR_DETAIL_SEED = {
  homeBreadcrumbLabel: 'Home',
  mentorsBreadcrumbLabel: 'Mentors',
  unavailableHeading: 'Educator profile unavailable',
  unavailableFallbackText: 'This educator profile may still be pending review or unavailable.',
  browseMentorsCta: 'Browse verified mentors',
  returnHomeCta: 'Return home',
  verifiedFacultyBadge: 'Quality-verified faculty',
  sebiRegisteredBadge: 'SEBI registered',
  educatorOnlyBadge: 'Educator only · No advisory tips',
  metricRatingLabel: 'Student rating',
  metricExperienceLabel: 'Market experience',
  metricLanguagesLabel: 'Languages',
  metricCoursesLabel: 'Published courses',
  yearsSuffix: 'years',
  newRatingLabel: 'New',
  bioHeading: 'Biography & study method',
  teachingBackgroundLabel: 'Teaching background:',
  methodLabel: 'Risk & chart approach',
  credentialsHeading: 'Specialisations & credentials',
  focusAreasLabel: 'Teaching focus areas',
  educationLabel: 'Academic education',
  certificationsLabel: 'Declared certifications',
  externalWebsiteLabel: 'Educator external website',
  publishedHeadingPrefix: 'Published programmes by',
  allProgrammesLabel: 'All programmes',
  noPublishedCoursesText: 'No published programmes are currently listed for this educator.',
  enrolledBadge: 'Enrolled',
  alreadyEnrolledNote: 'You are already enrolled in this programme.',
  freePriceLabel: 'Free',
  inspectSyllabusLabel: 'Inspect syllabus',
  openPlayerLabel: 'Open Lesson Player →',
  addToBagLabel: 'Add to bag',
  inBagLabel: 'In study bag',
  verificationHeading: 'Verification & disclosures',
  basedInPrefix: 'Based in',
  countrySuffix: 'India',
  verifiedOnPrefix: 'Verified on',
  verifiedOnSuffix: 'after Quality Manager audit',
  sebiDisclosurePrefix: 'SEBI disclosure:',
  nonSebiDisclosureText:
    'Educator role only — not a SEBI-registered investment adviser or research analyst',
  complianceBodyText:
    'LearnNEarn does not verify or publish self-declared profit returns. All chart assignments use historical NSE/BSE series at least 30 days old without buy/sell calls. Verify any SEBI registration directly on',
  complianceLinkLabel: 'sebi.gov.in',
  complianceLinkUrl: 'https://www.sebi.gov.in',
  exploreAllProgrammesLabel: 'Explore all programmes',
};

const CERTIFICATE_DETAIL_SEED = {
  notFoundHeading: 'Certificate not found',
  notFoundFallbackText: 'This certificate ID is invalid or revoked.',
  exploreCtaLabel: 'Explore Programmes',
  verifiedRecordBadge: 'Verified LearnNEarn Record',
  idPrefix: 'ID:',
  typeSuffix: 'COMPLETION CERTIFICATE',
  bodyPrefix: 'has successfully met the lesson completion, assessment, and quiz requirements for',
  bodyGuidedBy: ', guided by',
  issuedOnLabel: 'Issued on',
  certificateIdLabel: 'Certificate ID',
  leadEducatorLabel: 'Lead educator',
  viewSyllabusCta: 'View Programme Syllabus',
  backToDeskCta: 'Back to Study Desk',
};

async function main() {
  const validProg = programmeDetailConfigSchema.parse(PROGRAMME_DETAIL_SEED);
  await prisma.platformSetting.upsert({
    where: { key: PROGRAMME_DETAIL_KEY },
    update: {
      valueJson: validProg,
      description: 'CMS-managed labels, headings, modals, and compliance text for /programmes/[slug].',
    },
    create: {
      key: PROGRAMME_DETAIL_KEY,
      valueJson: validProg,
      description: 'CMS-managed labels, headings, modals, and compliance text for /programmes/[slug].',
    },
  });

  const validEd = educatorDetailConfigSchema.parse(EDUCATOR_DETAIL_SEED);
  await prisma.platformSetting.upsert({
    where: { key: EDUCATOR_DETAIL_KEY },
    update: {
      valueJson: validEd,
      description: 'CMS-managed labels, badges, and SEBI disclosure copy for /educators/[id].',
    },
    create: {
      key: EDUCATOR_DETAIL_KEY,
      valueJson: validEd,
      description: 'CMS-managed labels, badges, and SEBI disclosure copy for /educators/[id].',
    },
  });

  const validCert = certificateDetailConfigSchema.parse(CERTIFICATE_DETAIL_SEED);
  await prisma.platformSetting.upsert({
    where: { key: CERTIFICATE_DETAIL_KEY },
    update: {
      valueJson: validCert,
      description: 'CMS-managed labels and copy for /certificates/[code].',
    },
    create: {
      key: CERTIFICATE_DETAIL_KEY,
      valueJson: validCert,
      description: 'CMS-managed labels and copy for /certificates/[code].',
    },
  });

  console.log(
    `Seeded '${PROGRAMME_DETAIL_KEY}', '${EDUCATOR_DETAIL_KEY}', and '${CERTIFICATE_DETAIL_KEY}' into PostgreSQL settings table.`
  );
}

main()
  .catch((err) => {
    console.error('Detail pages seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
