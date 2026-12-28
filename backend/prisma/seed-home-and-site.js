import 'dotenv/config';
import { prisma } from '../config/db.js';
import {
  HOME_PAGE_KEY,
  SITE_CONFIG_KEY,
  homePageConfigSchema,
  siteConfigSchema,
} from '../modules/public/home-site-config.service.js';

const HOME_PAGE_SEED = {
  hero: {
    backgroundImageUrl:
      'https://images.pexels.com/photos/5831522/pexels-photo-5831522.jpeg?auto=compress&cs=tinysrgb&w=1400&q=75',
    backgroundImageAlt: 'A trader following stock charts across several monitors',
    headline: 'Learn. Practise. Repeat. Grow.',
    primaryCtaLabel: 'Explore learning tracks',
    primaryCtaHref: '#programmes',
    secondaryCtaLabel: 'How it works',
    secondaryCtaHref: '#how',
  },
  heroChart: {
    ariaLabel: 'Historical NIFTY 50 replay chart',
    symbol: 'NIFTY 50',
    timeframeLabel: '5 min',
    replayBadgePrefix: '30d+ Replay',
    replayDaysAgo: 35,
    startPrice: 24480,
    seed: 11,
    barStepSec: 300,
    sessionBars: 75,
  },
  whoSection: {
    eyebrow: "Who it's for",
    heading: "Wherever you're starting from",
    subheading:
      'A student with a first budget, a professional with a day job, or an adviser who needs to test an idea before a client sees it.',
    carouselLabel: "Who it's for",
    cards: [
      {
        id: 'students',
        imageUrl: '/images/who-panel-1.jpg?v=2',
        imageAlt: 'Student reading beside stacked books under a glowing graduation cap icon',
        objectPositionMobile: 'center 72%',
        iconKey: 'graduation',
        iconColor: '#a83b54',
        title: 'Students',
        description: 'Learn how markets work before you ever open a trading account.',
      },
      {
        id: 'professionals',
        imageUrl: '/images/who-panel-2.jpg?v=2',
        imageAlt:
          'Working professional carrying a briefcase up glowing golden steps toward a city skyline',
        objectPositionMobile: 'center 40%',
        iconKey: 'briefcase',
        iconColor: '#2563eb',
        title: 'Working professionals',
        description: 'Practise in the evenings, around a full working day.',
      },
      {
        id: 'investors',
        imageUrl: '/images/who-panel-3.jpg?v=2',
        imageAlt: 'Self-taught investor analysing green candlestick charts on a laptop',
        objectPositionMobile: 'center 55%',
        iconKey: 'trending',
        iconColor: '#14b57f',
        title: 'Self-taught investors',
        description: 'Fill the gaps in what you learned from videos and forums.',
      },
      {
        id: 'advisers',
        imageUrl: '/images/who-panel-4.jpg?v=2',
        imageAlt: 'Adviser with a telescope overlooking a glowing rising bar chart at the summit',
        objectPositionMobile: 'center 0%',
        iconKey: 'users',
        iconColor: '#ea8a1e',
        title: 'Advisers and analysts',
        description: 'Test a strategy across sessions before recommending it.',
      },
    ],
  },
  tracksSection: {
    eyebrow: 'Learning Paths',
    heading: 'Guided paths to practise trading',
    subheading:
      'Open any path to explore all courses, lessons, and 30‑day+ chart drills inside it.',
    browseAllLabel: 'Browse all courses →',
    browseAllHref: '/programmes',
    carouselLabel: 'Learning paths',
    pathBadgePrefix: 'PATH',
    comingSoonLabel: 'Courses coming soon',
    explorePathLabel: 'Explore path',
    enrolledPillSuffix: 'enrolled',
    emptySearchPrefix: 'No learning paths matched',
    emptySearchCtaPrefix: 'Search all courses for',
    loadingAriaLabel: 'Loading learning paths',
  },
  howSection: {
    eyebrow: 'How it works',
    heading: 'Learn it, try it, then review it honestly',
    carouselLabel: 'How it works',
    steps: [
      {
        number: '01',
        iconKey: 'book',
        title: 'Learn one idea',
        description:
          'Short lessons cover one concept at a time, with examples from Indian stocks and indices.',
      },
      {
        number: '02',
        iconKey: 'chart',
        title: 'Place a paper trade',
        description: 'Open a replay of a past session and act on the setup with virtual money.',
      },
      {
        number: '03',
        iconKey: 'journal',
        title: 'Write down why',
        description: 'Log the reason, entry and exit in your journal before checking the result.',
      },
      {
        number: '04',
        iconKey: 'repeat',
        title: 'Repeat with discipline',
        description: 'Move to the next track once your practice follows the rules you wrote down.',
      },
    ],
  },
  journalSection: {
    imageUrl:
      'https://images.pexels.com/photos/7567443/pexels-photo-7567443.jpeg?auto=compress&cs=tinysrgb&w=800&h=640&fit=crop&q=75',
    imageAlt: 'Overhead view of a laptop, tablet, and market analysis notes on a desk',
    eyebrow: 'The trade journal',
    heading: 'A record of why you traded, not just what happened',
    subheading:
      'Most people forget their reasons within a week. Your journal keeps them, so you can see the habits that cost you money and the ones that worked.',
    checklist: [
      'Log the reason, entry and exit for each paper trade',
      'Spot repeated mistakes across sessions',
      'Review a whole week in a few minutes',
    ],
  },
  testimonialsSection: {
    eyebrow: 'THEY STARTED WHERE YOU ARE',
    headingPrimary: 'Same fears. Same ambition.',
    headingMuted: 'Different approach.',
    carouselLabel: 'Learner stories carousel',
    items: [
      {
        id: 'rev-pranav',
        rating: 5,
        quote:
          'Walking through ATR stop placement and low-volume consolidations gave me a repeatable weekly checklist.',
        authorName: 'Pranav Kulkarni',
        authorMeta: 'Swing Learner, Pune',
        tone: 'sand',
      },
      {
        id: 'rev-siddharth',
        rating: 5,
        quote:
          'Keeping a 30-day private journal alongside delayed NSE practice charts built consistency without chasing live noise.',
        authorName: 'Siddharth Rao',
        authorMeta: 'Equity Learner, Bengaluru',
        tone: 'blush',
      },
      {
        id: 'rev-ananya',
        rating: 5,
        quote:
          'The 5×20 rubric notes forced me to define my invalidation level before entering any setup instead of guessing mid-session.',
        authorName: 'Ananya Iyer',
        authorMeta: 'Cohort Member, Chennai',
        tone: 'ivory',
      },
      {
        id: 'rev-kavya',
        rating: 5,
        quote:
          'Clear position-sizing spreadsheets and 30-day+ chart drills helped me stop overtrading mid-cap pullbacks.',
        authorName: 'Kavya Nair',
        authorMeta: 'Risk Track Learner, Kochi',
        tone: 'sage',
      },
    ],
  },
  marqueeSection: {
    eyebrow: 'STANDARDS & TOPICS YOU PRACTICE',
    highlights: [
      { label: '30d+ Historical Charts', iconKey: 'clock' },
      { label: 'Zero Live Tips', iconKey: 'shield' },
      { label: '5×20 Rubric Reviews', iconKey: 'check' },
      { label: 'Built-in Trade Journal', iconKey: 'journal' },
      { label: 'Quality-Verified Mentors', iconKey: 'users' },
      { label: 'Simulated Paper Capital', iconKey: 'target' },
      { label: 'Self-Paced Tracks', iconKey: 'book' },
      { label: 'Structured Frameworks', iconKey: 'layers' },
    ],
    topics: [
      { label: 'Equity Foundations', href: '/programmes?q=equity' },
      { label: 'Candlestick Structure', href: '/programmes?q=candlestick' },
      { label: 'Support & Resistance', href: '/programmes?q=support' },
      { label: 'Swing Trading', href: '/programmes?q=swing' },
      { label: 'Position Sizing', href: '/programmes?q=position' },
      { label: 'Risk Management', href: '/programmes?q=risk' },
      { label: 'Volume Analysis', href: '/programmes?q=volume' },
      { label: 'Trading Psychology', href: '/programmes?q=psychology' },
      { label: 'Delivery Investing', href: '/programmes?q=delivery' },
      { label: 'Multi-Timeframe Trends', href: '/programmes?q=timeframe' },
    ],
  },
  journalCompareSection: {
    eyebrow: 'INSIDE THE JOURNAL',
    heading: 'Same chart. Two very different decisions.',
    subheading:
      'Flip the switch to see how writing down your reasoning transforms an impulsive click into a reviewable process.',
    sampleTag: 'NSE: 30D+ HISTORICAL SAMPLE · SWING · ₹0 VIRTUAL',
    footnote: 'Educational example using simulated funds on historical structure — not a live trade call.',
    impulse: {
      tabLabel: 'Impulse Entry',
      badgeLabel: 'UNPLANNED',
      score: 34,
      verdict: 'Needs discipline',
      rows: [
        {
          label: 'Reason for entry',
          value: 'Big green candle looked unstoppable — jumped in after seeing chat hype.',
        },
        {
          label: 'Invalidation / stop',
          value: 'No stop written before entry. “Will watch it and exit if it feels weak.”',
        },
        {
          label: 'Position sizing',
          value: 'Oversized to recover last week’s loss quickly — no risk cap calculated.',
        },
        {
          label: 'Emotional state',
          value: 'Rushed · FOMO · Checking price every 2 minutes.',
        },
      ],
      takeaway:
        'Without a written stop or risk cap, even a winning outcome reinforces habits that eventually wipe out a month of progress.',
    },
    reviewed: {
      tabLabel: 'Reviewed Entry',
      badgeLabel: '5×20 RUBRIC',
      score: 88,
      verdict: 'Process-ready',
      rows: [
        {
          label: 'Reason for entry',
          value: 'Daily higher low held above prior resistance zone with shrinking pullback volume.',
        },
        {
          label: 'Invalidation / stop',
          value: 'Defined before clicking buy: hard exit below the pullback swing low (1R risk).',
        },
        {
          label: 'Position sizing',
          value: 'Sized strictly so a full stop-out equals exactly 1% of simulated capital.',
        },
        {
          label: 'Emotional state',
          value: 'Calm · Pre-planned · Outcome logged honestly in trade journal.',
        },
      ],
      takeaway:
        'You cannot control the next candle — you can control setup quality, invalidation, and how much you allow yourself to lose.',
    },
  },
  faqSection: {
    eyebrow: 'Questions',
    heading: 'Before you start',
    subheadingPrefix: 'Something missing?',
    contactLinkLabel: 'Reach a mentor or the team →',
    contactLinkHref: '/mentorship',
    items: [
      {
        q: 'Do I need a trading account or real money?',
        a: 'No. Practice uses virtual money on past sessions, so you can learn without a broker account or any funds at risk.',
      },
      {
        q: "I'm a complete beginner. Where should I start?",
        a: 'Start with Path 1: Equity Foundations. It covers market basics, order flow, and how an Indian cash session runs.',
      },
      {
        q: 'Is this useful if I already trade?',
        a: 'Yes. Many learners use the replays and journal to test a strategy and review decisions across many sessions.',
      },
      {
        q: 'Will it tell me what to buy or sell?',
        a: 'No. Lessons and replays are educational. Every decision is yours, and nothing here is personal investment advice.',
      },
    ],
  },
  riskSection: {
    title: 'This is education, not investment advice.',
    paragraphs: [
      'LearnNEarn uses simulated money. Simulated results do not reflect real execution, slippage, liquidity or the emotions of trading with real capital.',
      'Trading in securities and derivatives involves a risk of loss. Past replay performance does not predict future results, and nothing here recommends buying, selling or holding any security.',
    ],
  },
  ctaSection: {
    heading: 'Make your first paper trade today',
    subheading: 'Pick a learning track, open a replay and place your first virtual order.',
    buttonLabel: 'Start practising',
    buttonHref: '#programmes',
  },
};

const SITE_CONFIG_SEED = {
  brandName: 'LearnNEarn',
  siteTitle: 'LearnNEarn — Indian Stock Market Education',
  siteDescription:
    'Learn, practise, review, and improve with structured Indian equity trading education. Educational use only; 30-day+ historical market charts.',
  header: {
    searchPlaceholder: 'Search programmes',
    loginLabel: 'Log in',
    signupLabel: 'Sign up (18+)',
    startCtaLabel: 'Start practising',
    startCtaHref: '/programmes',
    signOutLabel: 'Sign out',
    navLinks: [
      { label: 'Programmes', href: '/programmes', matchPrefix: '/programmes' },
      { label: 'How it works', href: '/#how', sectionId: 'how' },
      { label: 'Mentors', href: '/educators', matchPrefix: '/educators' },
      { label: 'About us', href: '/about', matchPrefix: '/about' },
      {
        label: 'My Learning',
        href: '/my-learning',
        matchPrefix: '/my-learning',
        requiresAuth: true,
      },
    ],
    drawerExtraLinks: [
      { label: 'Home', href: '/' },
      { label: 'FAQ', href: '/#faq', sectionId: 'faq' },
    ],
  },
  footer: {
    description:
      'Paper-trading education for anyone who wants to learn the markets before risking real money.',
    columns: [
      {
        heading: 'Platform',
        links: [
          { label: 'Programmes', href: '/#programmes', authVisibility: 'all' },
          { label: 'How it works', href: '/#how', authVisibility: 'all' },
          { label: 'FAQ', href: '/#faq', authVisibility: 'all' },
          { label: 'About us', href: '/about', authVisibility: 'all' },
        ],
      },
      {
        heading: 'Learn',
        links: [
          { label: 'All programmes', href: '/programmes', authVisibility: 'all' },
          { label: 'Trade journal', href: '/journal', authVisibility: 'all' },
          { label: 'Practice lab', href: '/practice', authVisibility: 'all' },
          { label: 'Mentorship', href: '/mentorship', authVisibility: 'all' },
        ],
      },
      {
        heading: 'Support',
        links: [
          { label: 'Verified mentors', href: '/educators', authVisibility: 'all' },
          { label: 'My learning', href: '/my-learning', authVisibility: 'auth' },
          { label: 'Notifications', href: '/notifications', authVisibility: 'auth' },
          { label: 'Sign in', href: '/login', authVisibility: 'guest' },
          { label: 'Create account', href: '/register', authVisibility: 'guest' },
          { label: 'Account & privacy', href: '/account', authVisibility: 'all' },
        ],
      },
    ],
    legalText:
      'Educational content only. Paper trading uses simulated funds. Nothing on this site is investment, legal or tax advice. Trading involves risk of loss.',
    copyrightText: '© LearnNEarn',
  },
  mobileNav: {
    ariaLabel: 'Mobile quick navigation',
    tabs: [
      { label: 'Home', href: '/', iconKey: 'home', exact: true, authMode: 'always' },
      { label: 'Courses', href: '/programmes', iconKey: 'courses', authMode: 'always' },
      { label: 'Practice', href: '/practice', iconKey: 'practice', authMode: 'always' },
      { label: 'Mentors', href: '/educators', iconKey: 'mentors', authMode: 'always' },
      { label: 'Learning', href: '/my-learning', iconKey: 'learning', authMode: 'auth-slot' },
      { label: 'Log in', href: '/login', iconKey: 'login', authMode: 'guest-slot' },
    ],
  },
  loopBar: {
    ariaLabel: 'Study loop progress',
    steps: [
      { key: 'learn', num: '1', label: 'Learn', meta: 'Lessons & notes', href: '/my-learning' },
      { key: 'practise', num: '2', label: 'Practise', meta: '30d+ chart drills', href: '/practice' },
      { key: 'review', num: '3', label: 'Review', meta: 'Journal & feedback', href: '/journal' },
      { key: 'improve', num: '4', label: 'Improve', meta: '7-skill mastery', href: '/performance' },
    ],
  },
};

const CATEGORY_THEME_DEFAULTS = {
  'equity-foundations': { accentColor: '#14b57f', imageUrl: '/images/tracks/equity-foundations.jpg' },
  'technical-analysis': { accentColor: '#2563eb', imageUrl: '/images/tracks/technical-analysis.jpg' },
  'swing-and-delivery': { accentColor: '#d98e14', imageUrl: '/images/tracks/swing-and-delivery.jpg' },
  'risk-and-psychology': { accentColor: '#a83b54', imageUrl: '/images/tracks/risk-and-psychology.jpg' },
  'fundamental-analysis': { accentColor: '#e11d48', imageUrl: '/images/tracks/fundamental-analysis.jpg' },
  'futures-and-derivatives': {
    accentColor: '#0d9488',
    imageUrl: '/images/tracks/futures-and-derivatives.jpg',
  },
  'options-trading': { accentColor: '#ea580c', imageUrl: '/images/tracks/options-trading.jpg' },
  'market-concepts-lab': { accentColor: '#0284c7', imageUrl: '/images/tracks/market-concepts-lab.jpg' },
};

async function main() {
  const validHome = homePageConfigSchema.parse(HOME_PAGE_SEED);
  const validSite = siteConfigSchema.parse(SITE_CONFIG_SEED);

  await prisma.platformSetting.upsert({
    where: { key: HOME_PAGE_KEY },
    update: {
      valueJson: validHome,
      description: 'CMS-managed sections, copy, images, chart parameters, and FAQs for `/`.',
    },
    create: {
      key: HOME_PAGE_KEY,
      valueJson: validHome,
      description: 'CMS-managed sections, copy, images, chart parameters, and FAQs for `/`.',
    },
  });

  await prisma.platformSetting.upsert({
    where: { key: SITE_CONFIG_KEY },
    update: {
      valueJson: validSite,
      description:
        'CMS-managed global brand, navigation links, footer copy, and mobile tab bar (`site:global`).',
    },
    create: {
      key: SITE_CONFIG_KEY,
      valueJson: validSite,
      description:
        'CMS-managed global brand, navigation links, footer copy, and mobile tab bar (`site:global`).',
    },
  });

  // Backfill explicit DB artwork & accentColor on any existing category missing them.
  const categories = await prisma.category.findMany({ where: { deletedAt: null } });
  let updatedCats = 0;
  for (const cat of categories) {
    const fallback = CATEGORY_THEME_DEFAULTS[cat.slug];
    if (!fallback) continue;
    if (!cat.imageUrl || !cat.accentColor) {
      await prisma.category.update({
        where: { id: cat.id },
        data: {
          imageUrl: cat.imageUrl || fallback.imageUrl,
          accentColor: cat.accentColor || fallback.accentColor,
        },
      });
      updatedCats += 1;
    }
  }

  console.log(
    `Seeded '${HOME_PAGE_KEY}' and '${SITE_CONFIG_KEY}' into PostgreSQL settings table. Backfilled ${updatedCats} categories with explicit artwork/accentColor.`
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
