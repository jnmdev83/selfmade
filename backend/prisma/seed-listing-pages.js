import 'dotenv/config';
import { prisma } from '../config/db.js';
import {
  PROGRAMMES_PAGE_KEY,
  programmesPageConfigSchema,
} from '../modules/public/page-config.service.js';
import {
  EDUCATORS_PAGE_KEY,
  MENTORSHIP_PAGE_KEY,
  PRACTICE_PAGE_KEY,
  educatorsPageConfigSchema,
  mentorshipPageConfigSchema,
  practicePageConfigSchema,
} from '../modules/public/listing-pages-config.service.js';

const PROGRAMMES_EXTENSION_DEFAULTS = {
  heroBadge: 'PRACTICE DESK TRACKS',
  heroMeta: 'Official + Quality-Audited Indian Equity Syllabi',
  heroTitle: 'Structured Equity Programmes',
  heroLead:
    'Learn Indian cash equity foundations, price-action structure, 30-day+ chart drills, and strict capital risk sizing at your own pace.',
  heroCtaLabel: 'Filter & browse programmes',
  heroRefundNote: '7-day transparent refund eligibility',
  featuredCourseSlug: 'practical-equity-trading',
  heroCardEyebrow: 'STUDY DESK STANDARD · 30D+ COMPLIANT',
  heroCardTitle: 'Learn · Practise · Review · Improve',
  heroCardBody:
    'Every programme passes Quality Manager review before publishing. Free starter lessons play openly via YouTube without payment.',
  heroCardCtaLabel: 'Inspect Practical Equity Trading',
  stepsHeading: 'What every track builds',
  steps: [
    {
      tag: 'STEP 01 · CONCEPTS',
      title: 'NSE & BSE Market Foundations',
      description:
        'Demystify cash settlement, order types, candlesticks, and multi-timeframe trend structure.',
      ctaLabel: 'Explore courses',
    },
    {
      tag: 'STEP 02 · DRILLS',
      title: 'Historical Chart Exercises',
      description:
        'Practise support, resistance, volume reads, and invalidation stops on 30-day+ NSE charts.',
      ctaLabel: 'Explore courses',
    },
    {
      tag: 'STEP 03 · ASSESSMENT',
      title: '5×20 Rubric & Trading Plan',
      description:
        'Earn structured educator feedback scored across trend, setup, entry, risk, and exit.',
      ctaLabel: 'Explore courses',
    },
  ],
  topicsHeading: 'Filter quickly by study focus',
  quickTopics: [
    {
      label: 'Equity Foundations',
      meta: 'NSE · BSE · Demat',
      filterType: 'category',
      filterValue: 'equity-foundations',
    },
    {
      label: 'Technical Analysis',
      meta: 'MA · RSI · MACD',
      filterType: 'category',
      filterValue: 'technical-analysis',
    },
    {
      label: 'Swing Setups',
      meta: 'Multi-day trends',
      filterType: 'style',
      filterValue: 'SWING',
    },
    {
      label: 'Delivery Trading',
      meta: 'Cash equity holds',
      filterType: 'style',
      filterValue: 'DELIVERY',
    },
    {
      label: 'Risk & Psychology',
      meta: '1% sizing · Plans',
      filterType: 'category',
      filterValue: 'risk-and-psychology',
    },
  ],
  catalogHeading: 'All published programmes',
  catalogSubheading: 'Narrow programmes by category, style, level, format, or price ceiling.',
  cardViewSyllabusLabel: 'View syllabus',
  cardOpenPlayerLabel: 'Open Lesson Player →',
  cardAddToBagLabel: 'Add to bag',
  cardInBagLabel: 'In study bag',
  cardEnrolledNote: 'You are already enrolled in this programme.',
  cardDefaultCategoryLabel: 'Equities',
  cardTrackPrefix: 'TRACK',
  cardOfficialBadge: 'Official',
  cardEnrolledBadge: 'Enrolled',
  cardFreeBadge: 'Free Starter',
  cardFreePriceLabel: 'Free',
  cardModulesSuffix: 'Module Curriculum Breakdown',
  pathLabels: {
    backAllPathsLabel: 'All learning paths',
    backAllPathsShortLabel: 'All paths',
    pathBadgePrefix: 'PATH',
    switchPathHeading: 'Switch learning path',
    viewAllPathsPrefix: 'View all',
    freeStarterCtaLabel: 'Start free primer →',
    flagshipCtaLabel: 'View flagship syllabus →',
    complianceBadgeText: '30D+ COMPLIANT',
    coursesInPathLabel: 'in path',
    hoursOfStudyLabel: 'hours of study',
  },
  filters: {
    heading: 'Filter & sort',
    searchLabel: 'Search title or educator',
    searchPlaceholder: 'e.g. Equity, swing, risk',
    mobileSearchPlaceholder: 'Search courses...',
    filtersButtonLabel: 'Filters',
    resetLabel: 'Reset',
    clearAllLabel: 'Clear all filters',
    allPathsLabel: 'All paths',
    categoryLabel: 'Category',
    styleLabel: 'Trading style',
    levelLabel: 'Level',
    formatLabel: 'Format',
    priceLabel: 'Price ceiling',
    sortLabel: 'Sort order',
    styleOptions: [
      { value: 'DELIVERY', label: 'Delivery' },
      { value: 'SWING', label: 'Swing' },
      { value: 'INTRADAY', label: 'Intraday' },
    ],
    levelOptions: [
      { value: 'BEGINNER', label: 'Beginner' },
      { value: 'INTERMEDIATE', label: 'Intermediate' },
      { value: 'ADVANCED', label: 'Advanced' },
    ],
    formatOptions: [
      { value: 'RECORDED', label: 'Recorded' },
      { value: 'LIVE', label: 'Live' },
      { value: 'HYBRID', label: 'Hybrid' },
    ],
    priceOptions: [
      { value: '', label: 'Any price' },
      { value: '0', label: 'Free only' },
      { value: '3000', label: 'Up to ₹3,000' },
      { value: '6000', label: 'Up to ₹6,000' },
    ],
    sortOptions: [
      { value: 'featured', label: 'Featured & official first' },
      { value: 'rating', label: 'Highest rated' },
      { value: 'price_asc', label: 'Price: low to high' },
      { value: 'price_desc', label: 'Price: high to low' },
      { value: 'newest', label: 'Newest' },
    ],
    ownershipAllLabel: 'All',
    ownershipEnrolledLabel: 'Enrolled',
    ownershipExploreLabel: 'Explore',
    emptyAllText: 'No published programmes match these filters. Try clearing one or more filters.',
    emptyEnrolledText: 'None of your enrolled programmes match these filters.',
    emptyExploreText: 'You are already enrolled in all programmes matching these filters.',
  },
  certHeading: 'Verified completion records',
  certBody:
    'Issued once lessons, pass marks, and 5×20 practical chart drills are cleared—with a public verification link and a clear non-professional notice.',
  certCtaLabel: 'Create 18+ student account',
  certCardBrand: 'Practice Desk',
  certCardBadge: 'Public Verification ID',
  certCardTitle: 'Practical Equity Trading',
  certCardMeta: '8 structured modules · 5×20 rubric evaluations · 30-day+ historical NSE drills',
  certCardDisclaimer: 'SPECIMEN · Not a professional or SEBI qualification',
  faqHeading: 'Frequently asked questions',
  faqs: [
    {
      q: 'Who are Practice Desk programmes designed for?',
      a: 'Indian retail market learners aged 18+ seeking structured equity education, historical chart drills, and repeatable risk management instead of stock tips.',
    },
    {
      q: 'Why are all market examples at least 30 days old?',
      a: 'All NSE and BSE charts are delayed by 30+ days strictly for study. Practice Desk never offers live market tips, predictions, or real order execution.',
    },
    {
      q: 'Can I preview lessons before enrolling?',
      a: 'Yes. Free preview lessons play openly via YouTube without login or payment, while paid lessons use signed playback after verified enrolment.',
    },
    {
      q: 'Are completion certificates professional qualifications?',
      a: 'No. Certificates document finished lessons, quizzes, and 5×20 rubric evaluations with a public verification ID and explicitly state they are not professional qualifications.',
    },
  ],
};

const EDUCATORS_PAGE_SEED = {
  heroKicker: 'QUALITY-REVIEWED FACULTY',
  heroTitle: 'Verified Stock Market Educators',
  heroLead:
    "Inspect every educator's experience, teaching approach, SEBI registration status, and published syllabi. Self-declared trading returns are never used as proof of expertise.",
  searchLabel: 'Search name or topic',
  searchPlaceholder: 'e.g. Rohan, swing, risk…',
  specialisationLabel: 'Specialisation',
  specialisationOptions: [
    { value: '', label: 'All focus areas' },
    { value: 'Delivery', label: 'Delivery' },
    { value: 'Swing', label: 'Swing' },
    { value: 'Risk management', label: 'Risk management' },
    { value: 'Intraday', label: 'Intraday' },
  ],
  languageLabel: 'Language',
  languageOptions: [
    { value: '', label: 'All languages' },
    { value: 'English', label: 'English' },
    { value: 'Hindi', label: 'Hindi' },
    { value: 'Marathi', label: 'Marathi' },
  ],
  resetLabel: 'Reset',
  emptyText: 'No verified educators match those filters yet.',
  emptyCtaLabel: 'Show all verified educators',
  verifiedBadge: 'Verified',
  sebiBadge: 'SEBI registered',
  educatorOnlyBadge: 'Educator only',
  experienceSuffix: 'years experience',
  viewProfileLabel: 'View profile',
  flagshipCourseLabel: 'Flagship course →',
  itemLabel: 'educators',
};

const MENTORSHIP_PAGE_SEED = {
  title: 'Mentorship & Consultations',
  subtitle:
    'Book 1:1 journal audits or small-group risk clinics with verified educators. Educational guidance only.',
  formatAriaLabel: 'Filter consultation format',
  formatOptions: [
    { value: '', label: 'All formats' },
    { value: 'ONE_TO_ONE', label: '1:1 Consultation' },
    { value: 'GROUP', label: 'Group Clinic' },
  ],
  bookedSectionHeading: 'My Booked Consultations & Learning Plans',
  availableSectionHeading: 'Available Mentor Calendar Slots',
  emptySlotsText: 'No upcoming mentorship slots published right now.',
  oneToOneLabel: '1:1 Session',
  groupLabel: 'Group Clinic',
  freeLabel: 'Free',
  mentorPrefix: 'Mentor:',
  goalLabel: 'Study goal:',
  learningPlanLabel: 'Personalized Learning Plan:',
  joinSessionLabel: 'Join Session',
  cancelLabel: 'Cancel',
  bookedBadge: 'Booked',
  signInToBookLabel: 'Sign in to book',
  goalPlaceholder: 'Your topic / trade plan goal…',
  defaultGoalNote: 'Looking to review my 30-day+ swing setup and risk sizing plan.',
  bookButtonLabel: 'Book Consultation',
  bookingBusyLabel: 'Booking…',
  fullLabel: 'Full',
  bookSuccessNotice: 'Consultation booked! Join link and educator learning plan notes appear below.',
  cancelSuccessNotice: 'Booking cancelled.',
  bookingsItemLabel: 'bookings',
  slotsItemLabel: 'slots',
};

const PRACTICE_PAGE_SEED = {
  title: 'Practice Lab',
  subtitle:
    'Interactive chart drills on historical NSE series at least 30 days old — zero live tips or real order execution.',
  filterAriaLabel: 'Filter practice exercise type',
  typeOptions: [
    { value: '', label: 'All drill types' },
    { value: 'TREND_IDENTIFICATION', label: 'Trend identification' },
    { value: 'SUPPORT_RESISTANCE', label: 'Support & resistance' },
    { value: 'STOP_TARGET_PLACEMENT', label: 'Stop & target placement' },
    { value: 'SIMULATED_TRADE', label: 'Simulated trade plan' },
  ],
  emptyText: 'No 30-day+ chart exercises available yet.',
  historicalBadgeSuffix: '(30d+ old)',
  signInPrompt:
    'Sign in to submit and track your Practice Lab scores across the 7 trading competencies.',
  signInLabel: 'Sign in',
  supportLabel: 'Support price level (INR)',
  supportPlaceholder: '1788',
  resistanceLabel: 'Resistance price level (INR)',
  resistancePlaceholder: '1865',
  directionLabel: 'Direction',
  quantityLabel: 'Simulated quantity',
  entryLabel: 'Planned entry (INR)',
  entryPlaceholder: '1805',
  stopLabel: 'Structural stop-loss (INR)',
  stopPlaceholder: '1785',
  targetLabel: 'Target price (INR)',
  targetPlaceholder: '1860',
  reasoningLabel: 'Entry & invalidation reasoning',
  reasoningPlaceholder:
    'Explain higher-low swing support, invalidation below wick low, and planned Risk:Reward…',
  submitLabel: 'Check My Analysis',
  submittingLabel: 'Evaluating…',
  pastAttemptsHeading: 'Past attempts',
  lastScorePrefix: 'Last score:',
  itemLabel: 'drills',
};

async function main() {
  // Preserve any existing admin-edited values in page:programmes while adding new strict fields.
  const existingProg = await prisma.platformSetting.findUnique({
    where: { key: PROGRAMMES_PAGE_KEY },
  });
  const mergedProg = programmesPageConfigSchema.parse({
    ...PROGRAMMES_EXTENSION_DEFAULTS,
    ...(existingProg?.valueJson && typeof existingProg.valueJson === 'object'
      ? existingProg.valueJson
      : {}),
  });

  await prisma.platformSetting.upsert({
    where: { key: PROGRAMMES_PAGE_KEY },
    update: {
      valueJson: mergedProg,
      description:
        'CMS-managed copy, filters, path labels, card labels, certificate specimen, and FAQs for /programmes.',
    },
    create: {
      key: PROGRAMMES_PAGE_KEY,
      valueJson: mergedProg,
      description:
        'CMS-managed copy, filters, path labels, card labels, certificate specimen, and FAQs for /programmes.',
    },
  });

  const validEducators = educatorsPageConfigSchema.parse(EDUCATORS_PAGE_SEED);
  await prisma.platformSetting.upsert({
    where: { key: EDUCATORS_PAGE_KEY },
    update: {
      valueJson: validEducators,
      description: 'CMS-managed copy, filters, and card labels for /educators.',
    },
    create: {
      key: EDUCATORS_PAGE_KEY,
      valueJson: validEducators,
      description: 'CMS-managed copy, filters, and card labels for /educators.',
    },
  });

  const validMentorship = mentorshipPageConfigSchema.parse(MENTORSHIP_PAGE_SEED);
  await prisma.platformSetting.upsert({
    where: { key: MENTORSHIP_PAGE_KEY },
    update: {
      valueJson: validMentorship,
      description: 'CMS-managed copy, filters, and labels for /mentorship.',
    },
    create: {
      key: MENTORSHIP_PAGE_KEY,
      valueJson: validMentorship,
      description: 'CMS-managed copy, filters, and labels for /mentorship.',
    },
  });

  const validPractice = practicePageConfigSchema.parse(PRACTICE_PAGE_SEED);
  await prisma.platformSetting.upsert({
    where: { key: PRACTICE_PAGE_KEY },
    update: {
      valueJson: validPractice,
      description: 'CMS-managed copy, filters, and form labels for /practice.',
    },
    create: {
      key: PRACTICE_PAGE_KEY,
      valueJson: validPractice,
      description: 'CMS-managed copy, filters, and form labels for /practice.',
    },
  });

  console.log(
    `Seeded '${PROGRAMMES_PAGE_KEY}', '${EDUCATORS_PAGE_KEY}', '${MENTORSHIP_PAGE_KEY}', and '${PRACTICE_PAGE_KEY}' into PostgreSQL settings table.`
  );
}

main()
  .catch((err) => {
    console.error('Listing pages seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
