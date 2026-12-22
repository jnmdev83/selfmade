import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { PrismaClient } from '@prisma/client';
import { DEFAULT_GRADING_RUBRIC, isHistoricalDataCompliant } from '../config/constants.js';

const scryptAsync = promisify(crypto.scrypt);
const prisma = new PrismaClient();

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await scryptAsync(password, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

function daysAgoDate(days) {
  const d = new Date(Date.now() - days * 86400 * 1000);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function daysFromNow(days, hourIst = 19, minIst = 30) {
  const d = new Date(Date.now() + days * 86400 * 1000);
  d.setUTCHours(hourIst - 5, minIst - 30, 0, 0);
  return d;
}

function buildCandleSeries({ startPrice, volatility, drift, endDateStr, count = 24, seed = 7 }) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const end = new Date(`${endDateStr}T00:00:00Z`);
  const dates = [];
  const cursor = new Date(end);
  while (dates.length < count) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      dates.unshift(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  let price = startPrice;
  return dates.map((time) => {
    const open = Number(price.toFixed(2));
    const delta = (rnd() - 0.5 + drift) * volatility;
    const close = Number((open + delta).toFixed(2));
    const high = Number((Math.max(open, close) + rnd() * (volatility * 0.45)).toFixed(2));
    const low = Number((Math.min(open, close) - rnd() * (volatility * 0.45)).toFixed(2));
    const volume = Math.round(1800000 + rnd() * 4200000);
    price = close;
    return { time, open, high, low, close, volume };
  });
}

async function ensureRoleMap() {
  const roleDefs = [
    { code: 'STUDENT', name: 'Student', description: 'Enrolled learner with full study desk access.' },
    { code: 'EDUCATOR', name: 'Educator', description: 'Verified mentor who authors courses and grades submissions.' },
    { code: 'QUALITY_MANAGER', name: 'Quality Manager', description: 'Audits educator KYC and reviews courses before publishing.' },
    { code: 'ADMIN', name: 'Administrator', description: 'Full platform governance, payouts, and CMS access.' },
  ];
  const map = {};
  for (const r of roleDefs) {
    const saved = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description },
      create: r,
    });
    map[r.code] = saved.id;
  }
  return map;
}

async function upsertUser({ email, passwordHash, fullName, displayName, city, state, roles, roleMap, bio }) {
  const user = await prisma.user.upsert({
    where: { email },
    update: {
      status: 'ACTIVE',
      deletedAt: null,
      emailVerifiedAt: new Date(),
      passwordHash,
    },
    create: {
      email,
      passwordHash,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      dateOfBirth: new Date('1994-05-15T00:00:00Z'),
    },
  });

  await prisma.profile.upsert({
    where: { userId: user.id },
    update: { fullName, displayName, city, state, bio, preferredLanguage: 'English' },
    create: { userId: user.id, fullName, displayName, city, state, bio, preferredLanguage: 'English' },
  });

  await prisma.notificationPreference.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id },
  });

  await prisma.userRole.deleteMany({ where: { userId: user.id } });
  for (const code of roles) {
    await prisma.userRole.create({
      data: { userId: user.id, roleId: roleMap[code] },
    });
  }

  return user;
}

const PATH_DEFINITIONS = [
  {
    slug: 'equity-foundations',
    name: 'Equity Foundations',
    description: 'NSE/BSE mechanics, demat accounts, and cash market execution basics.',
    sortOrder: 1,
  },
  {
    slug: 'technical-analysis',
    name: 'Technical Analysis',
    description: 'Candlesticks, price-volume structure, indicators, and chart reading.',
    sortOrder: 2,
  },
  {
    slug: 'swing-and-delivery',
    name: 'Swing & Delivery',
    description: 'Multi-day and positional frameworks for Indian cash equities.',
    sortOrder: 3,
  },
  {
    slug: 'risk-and-psychology',
    name: 'Risk & Psychology',
    description: 'Position sizing, drawdown control, journaling, and behavioural discipline.',
    sortOrder: 4,
  },
  {
    slug: 'fundamental-analysis',
    name: 'Fundamental Analysis',
    description: 'Financial statements, cash flows, ratios, and long-term business valuation.',
    sortOrder: 5,
  },
  {
    slug: 'futures-and-derivatives',
    name: 'Futures & Derivatives',
    description: 'Contract mechanics, margins, basis, expiry cycles, and hedging basics.',
    sortOrder: 6,
  },
  {
    slug: 'options-trading',
    name: 'Options Trading',
    description: 'Calls, puts, payoff curves, Greeks, volatility, and defined-risk spreads.',
    sortOrder: 7,
  },
  {
    slug: 'market-concepts-lab',
    name: 'Market Concepts Lab',
    description: 'Bite-sized explainers on order types, corporate actions, and market cues.',
    sortOrder: 8,
  },
];

function buildCoursesData(users) {
  const { adminUser, meera, vikram, priya } = users;
  const now = Date.now();
  const pubAt = (daysAgo) => new Date(now - daysAgo * 86400 * 1000);

  return [
    // PATH 01: Equity Foundations (2 courses: Free beginner + Flagship paid)
    {
      slug: 'nse-bse-market-basics-free',
      title: 'NSE & BSE Market Basics Primer',
      subtitle: 'Start here: exchanges, demat accounts, indices, and your first mock cash equity order.',
      description:
        'A structured free primer walking first-time Indian equity learners through how NSE and BSE match orders, how CDSL/NSDL demat settlement works, and what Nifty 50 and Sensex actually measure.',
      objectives: [
        'Understand primary vs secondary equity markets in India',
        'Trace how a cash market order settles under T+1 rules',
        'Read bid-ask depth and market capitalisation cleanly',
      ],
      outcomes: [
        'Navigate order screens confidently before using real capital',
        'Distinguish delivery vs intraday order product codes',
      ],
      prerequisitesText: 'No prior market experience needed; open to 18+ learners.',
      categorySlug: 'equity-foundations',
      educatorId: adminUser.id,
      isOfficial: false,
      isFeatured: true,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'RECORDED',
      priceInr: 0,
      estimatedHours: 3.0,
      publishedAt: pubAt(1),
      modules: [
        {
          title: '1. Indian Market Structure',
          summary: 'Exchanges, brokers, clearing corporations, and depositories.',
          lessons: [
            { title: 'How NSE, BSE, SEBI & Depositories fit together', durationSec: 540, isFreePreview: true, summary: 'Clear map of every participant behind a single equity trade.' },
            { title: 'Understanding Nifty 50, Sensex & market breadth', durationSec: 480, isFreePreview: false, summary: 'Free-float weighting and sector concentration.' },
          ],
        },
        {
          title: '2. Placing Your First Paper Order',
          summary: 'Order books, spreads, and T+1 settlement mechanics.',
          lessons: [
            { title: 'Reading Level 1 bid-ask depth and liquidity', durationSec: 600, isFreePreview: false, summary: 'Avoiding slippage on thinly traded cash counters.' },
            { title: 'CNC vs MIS product types and T+1 settlement', durationSec: 510, isFreePreview: false, summary: 'How demat credits, pay-in, and margins work.' },
          ],
        },
      ],
    },
    {
      slug: 'practical-equity-trading',
      title: 'Practical Equity Trading',
      subtitle: 'Complete flagship Indian equity programme covering market mechanics, charts, risk caps, and journaling.',
      description:
        'Our flagship end-to-end educational programme designed around the Learn → Practise → Review → Improve loop. Every chart example uses 30-day+ historical NSE/BSE data and enforces strict capital risk rules.',
      objectives: [
        'Build an end-to-end cash equity workflow from screening to post-trade review',
        'Combine price structure, volume confirmation, and invalidation stops',
        'Size every simulated trade strictly around 1% study risk',
      ],
      outcomes: [
        'Complete a 5×20 rubric-graded historical trade plan',
        'Maintain a disciplined journal free of hindsight bias',
      ],
      prerequisitesText: 'Basic familiarity with market basics primer recommended.',
      categorySlug: 'equity-foundations',
      educatorId: adminUser.id,
      isOfficial: true,
      isFeatured: true,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'HYBRID',
      priceInr: 4999,
      accessPeriodDays: 365,
      estimatedHours: 24.0,
      publishedAt: pubAt(2),
      modules: [
        {
          title: '1. Market Mechanics & Order Execution',
          summary: 'Pre-open auctions, limit pricing, and liquidity awareness.',
          lessons: [
            { title: 'Pre-open auction, opening print & continuous session', durationSec: 660, isFreePreview: true, summary: 'Why the first 15 minutes behave differently from mid-session.' },
            { title: 'Market, Limit, SL and SL-M order workflows', durationSec: 720, isFreePreview: false, summary: 'Choosing trigger vs limit prices without chasing fills.' },
          ],
        },
        {
          title: '2. Reading Historical Price Structure',
          summary: 'Trends, ranges, support/resistance, and volume context.',
          lessons: [
            { title: 'Multi-timeframe trends on weekly & daily NSE charts', durationSec: 780, isFreePreview: false, summary: 'Aligning higher-timeframe bias with clean daily zones.' },
            { title: 'Volume expansion vs low-conviction breakouts', durationSec: 690, isFreePreview: false, summary: 'Filtering whipsaws using relative volume bars.' },
          ],
        },
        {
          title: '3. Risk Architecture & Position Sizing',
          summary: 'Stop placement, R-multiples, and drawdown circuit breakers.',
          lessons: [
            { title: 'Sizing share quantity from stop-loss distance', durationSec: 630, isFreePreview: false, summary: 'Keeping maximum risk capped at 1% per study idea.' },
            { title: 'Weekly & monthly drawdown circuit breakers', durationSec: 540, isFreePreview: false, summary: 'Structured rules to pause after consecutive losses.' },
          ],
        },
        {
          title: '4. Trade Review & Case Study Capstone',
          summary: 'Honest manual backtesting and the 5×20 rubric plan.',
          lessons: [
            { title: 'Manual bar-by-bar replay on 30-day+ historical charts', durationSec: 840, isFreePreview: false, summary: 'Preventing look-ahead bias during study drills.' },
            { title: 'Documenting your final rubric-ready trade plan', durationSec: 750, isFreePreview: false, summary: 'Submitting clean invalidation notes for mentor review.' },
          ],
        },
      ],
    },

    // PATH 02: Technical Analysis (2 courses: Free beginner + Advanced paid)
    {
      slug: 'reading-nse-candlesticks-free',
      title: 'Reading NSE Candlesticks & Support Zones',
      subtitle: 'Free starter on candlestick psychology, swing highs/lows, and clean demand-supply zones.',
      description:
        'Strip away noisy indicators and learn what individual candle bodies, wicks, and closing locations reveal about buyer and seller control on historical NSE daily charts.',
      objectives: [
        'Read OHLC candle anatomy without memorising dozens of patterns',
        'Map clean horizontal support and resistance zones rather than single ticks',
      ],
      outcomes: [
        'Annotate historical swing zones confidently for paper-trade drills',
        'Recognise exhaustion wicks near major supply shelves',
      ],
      prerequisitesText: 'None — ideal first course inside Technical Analysis.',
      categorySlug: 'technical-analysis',
      educatorId: meera.id,
      isOfficial: false,
      isFeatured: true,
      level: 'BEGINNER',
      style: 'SWING',
      format: 'RECORDED',
      priceInr: 0,
      estimatedHours: 4.0,
      publishedAt: pubAt(3),
      modules: [
        {
          title: '1. Candlestick Anatomy & Control',
          summary: 'Body-to-wick ratios, rejection tails, and closing strength.',
          lessons: [
            { title: 'OHLC storytelling: who won the session?', durationSec: 520, isFreePreview: true, summary: 'Reading momentum directly from candle closes.' },
            { title: 'Rejection wicks, inside bars & range compression', durationSec: 580, isFreePreview: false, summary: 'Spotting pauses before directional expansion.' },
          ],
        },
        {
          title: '2. Mapping Zones & Invalidation',
          summary: 'Swing structure, polarity flips, and avoiding crowded lines.',
          lessons: [
            { title: 'Drawing high-probability support & resistance bands', durationSec: 610, isFreePreview: false, summary: 'Focus on touch clusters and clean reaction swings.' },
            { title: 'Role reversal: broken resistance acting as support', durationSec: 540, isFreePreview: false, summary: 'Evaluating retests using 30-day+ NSE chart examples.' },
          ],
        },
      ],
    },
    {
      slug: 'multi-timeframe-price-action-lab',
      title: 'Multi-Timeframe Breakout & Pullback Chart Lab',
      subtitle: 'Top-down Nifty 500 relative strength, weekly bases, and false-breakout filtering.',
      description:
        'An advanced practical lab for aligning weekly institutional shelves with daily trigger candles. Learn to grade base quality, filter failed breakouts, and manage trailing stops methodically.',
      objectives: [
        'Screen sector relative strength against Nifty 50 before picking stocks',
        'Differentiate spring traps from valid breakdown continuations',
      ],
      outcomes: [
        'Produce top-down annotated weekly-to-daily chart plans',
        'Apply repeatable breakout quality checklists on past data',
      ],
      prerequisitesText: 'Completion of Reading NSE Candlesticks or equivalent chart literacy.',
      categorySlug: 'technical-analysis',
      educatorId: meera.id,
      isOfficial: false,
      isFeatured: true,
      level: 'ADVANCED',
      style: 'SWING',
      format: 'HYBRID',
      priceInr: 3999,
      accessPeriodDays: 365,
      estimatedHours: 16.0,
      publishedAt: pubAt(4),
      modules: [
        {
          title: '1. Weekly-to-Daily Alignment',
          summary: 'Overhead supply, base duration, and relative strength.',
          lessons: [
            { title: 'Reading weekly institutional shelves vs daily noise', durationSec: 760, isFreePreview: true, summary: 'Why daily breakouts fail inside weekly resistance.' },
            { title: 'Relative strength ranking across Nifty sectors', durationSec: 700, isFreePreview: false, summary: 'Focusing study energy on leading industry groups.' },
          ],
        },
        {
          title: '2. Trigger Quality & Trap Detection',
          summary: 'Breakout retests, spring reversals, and volume dry-ups.',
          lessons: [
            { title: 'Identifying false-breakout traps & spring reversals', durationSec: 810, isFreePreview: false, summary: 'How trapped buyers create sharp downside snapbacks.' },
            { title: 'Tight-range pullback entries with defined invalidation', durationSec: 740, isFreePreview: false, summary: 'Improving reward-to-risk without guessing bottoms.' },
          ],
        },
      ],
    },

    // PATH 03: Swing & Delivery (2 courses: Beginner delivery + Intermediate swing)
    {
      slug: 'long-term-delivery-investing',
      title: 'Long-Term NSE Cash Equity & Delivery Investing',
      subtitle: 'T+1 delivery workflows, weekly trend templates, rebalancing, and tax-aware holding rules.',
      description:
        'A calm, process-driven course for working professionals focusing on multi-week to multi-year cash equity holdings without intraday screen fatigue.',
      objectives: [
        'Structure weekly portfolio review rituals around a day job',
        'Apply moving-average regime filters for positional risk control',
      ],
      outcomes: [
        'Write a personal allocation and rebalancing policy',
        'Track portfolio drawdowns cleanly in R and percentage terms',
      ],
      prerequisitesText: 'Basic familiarity with demat accounts and cash delivery.',
      categorySlug: 'swing-and-delivery',
      educatorId: adminUser.id,
      isOfficial: false,
      isFeatured: false,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'RECORDED',
      priceInr: 1999,
      accessPeriodDays: 365,
      estimatedHours: 9.0,
      publishedAt: pubAt(5),
      modules: [
        {
          title: '1. Positional Portfolio Design',
          summary: 'Diversification caps, sector exposure, and sizing.',
          lessons: [
            { title: 'Building a concentrated vs diversified cash watchlist', durationSec: 640, isFreePreview: true, summary: 'Balancing conviction with single-stock gap risk.' },
            { title: 'Weekly review cadence for busy professionals', durationSec: 590, isFreePreview: false, summary: 'Doing 90% of analysis outside live market hours.' },
          ],
        },
        {
          title: '2. Regime Filters & Rebalancing',
          summary: 'Trailing stops and staying disciplined during corrections.',
          lessons: [
            { title: 'Weekly trend templates & 40-week moving averages', durationSec: 680, isFreePreview: false, summary: 'Respecting market breadth shifts on historical charts.' },
            { title: 'Partial profit taking, rebalancing & LTCG/STCG basics', durationSec: 610, isFreePreview: false, summary: 'Educational overview of Indian equity tax buckets.' },
          ],
        },
      ],
    },
    {
      slug: 'swing-structure-volume-action',
      title: 'Swing Structure & Volume Price Action',
      subtitle: 'Multi-day NSE swing frameworks built on volatility contraction, volume cues, and ATR stops.',
      description:
        'Learn how multi-day swing setups develop over weeks of consolidation, how to confirm breakouts with institutional volume signatures, and how to scale out systematically.',
      objectives: [
        'Identify clean volatility contraction bases across Nifty 200 stocks',
        'Calibrate stop-loss buffers using ATR instead of arbitrary percentages',
      ],
      outcomes: [
        'Build a repeatable weekend watchlist checklist',
        'Manage open swing positions with structured trailing rules',
      ],
      prerequisitesText: 'Basic candlestick and support/resistance understanding.',
      categorySlug: 'swing-and-delivery',
      educatorId: meera.id,
      isOfficial: false,
      isFeatured: true,
      level: 'INTERMEDIATE',
      style: 'SWING',
      format: 'HYBRID',
      priceInr: 2499,
      accessPeriodDays: 365,
      estimatedHours: 12.0,
      publishedAt: pubAt(6),
      modules: [
        {
          title: '1. Swing Setup Selection',
          summary: 'Stage analysis, contraction bases, and liquidity filters.',
          lessons: [
            { title: 'Spotting accumulation bases and dry-up volume bars', durationSec: 720, isFreePreview: true, summary: 'Reading quiet supply before multi-day expansion.' },
            { title: 'Combining breakout triggers with earnings calendar checks', durationSec: 630, isFreePreview: false, summary: 'Avoiding avoidable overnight event gap risk.' },
          ],
        },
        {
          title: '2. Execution & Exit Architecture',
          summary: 'ATR stops, scale-outs, and breakeven transitions.',
          lessons: [
            { title: 'ATR-based stop placement and volatility normalisation', durationSec: 700, isFreePreview: false, summary: 'Keeping stops outside routine daily noise.' },
            { title: 'Partial scale-outs at 2R & trailing the runner', durationSec: 660, isFreePreview: false, summary: 'Locking structure without cutting strong trends early.' },
          ],
        },
      ],
    },

    // PATH 04: Risk & Psychology (2 courses: Beginner sizing + Intermediate intraday VWAP)
    {
      slug: 'position-sizing-drawdown-journal',
      title: 'Position Sizing, Drawdown Caps & Trade Journaling',
      subtitle: 'Mathematical capital preservation, R-multiple expectancy, and honest psychology audits.',
      description:
        'A practical risk-first course proving why execution discipline and position sizing outweigh entry patterns. Build your own spreadsheet-free review loop using the Practice Desk journal.',
      objectives: [
        'Calculate expectancy using win rate and average R-multiple',
        'Design strict daily, weekly, and monthly drawdown caps',
      ],
      outcomes: [
        'Tag rule breaks vs valid stop-outs in your personal journal',
        'Eliminate revenge-trading spirals through pre-set checklists',
      ],
      prerequisitesText: 'Open to all learners aged 18+.',
      categorySlug: 'risk-and-psychology',
      educatorId: adminUser.id,
      isOfficial: false,
      isFeatured: true,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'RECORDED',
      priceInr: 1499,
      accessPeriodDays: 365,
      estimatedHours: 7.5,
      publishedAt: pubAt(7),
      modules: [
        {
          title: '1. Mathematics of Capital Survival',
          summary: 'R-multiples, drawdown recovery math, and risk-of-ruin.',
          lessons: [
            { title: 'Measuring outcomes in R-multiples instead of rupee noise', durationSec: 590, isFreePreview: true, summary: 'Detaching emotion from account size fluctuations.' },
            { title: 'Asymmetry of drawdowns: why losing 50% requires +100%', durationSec: 540, isFreePreview: false, summary: 'Simple math behind capping exposure per idea.' },
          ],
        },
        {
          title: '2. Behavioural Audits & Journaling',
          summary: 'Cognitive biases, checklists, and 30-day+ retrospective reviews.',
          lessons: [
            { title: 'Tagging rule breaks vs good-process stop-outs', durationSec: 630, isFreePreview: false, summary: 'Separating outcome luck from execution quality.' },
            { title: 'Running a weekly 20-minute journal debrief', durationSec: 560, isFreePreview: false, summary: 'Finding your highest-cost behavioural leak.' },
          ],
        },
      ],
    },
    {
      slug: 'intraday-risk-and-vwap-framework',
      title: 'Intraday Risk Caps & VWAP Execution',
      subtitle: 'Strict session loss limits, opening-range structure, and VWAP pullbacks on NSE stocks.',
      description:
        'Educational walkthrough of intraday liquidity, impact cost, anchored VWAP context, and mandatory cooling-off limits using 30-day+ historical 5-minute charts.',
      objectives: [
        'Respect opening-range volatility, spreads, and brokerage/STT drag',
        'Apply objective VWAP pullback criteria rather than chasing candles',
      ],
      outcomes: [
        'Enforce a hard max-trades-per-day and max-loss-per-session rule',
        'Evaluate intraday simulated setups net of estimated transaction costs',
      ],
      prerequisitesText: 'Recommended after completing Position Sizing & Risk.',
      categorySlug: 'risk-and-psychology',
      educatorId: meera.id,
      isOfficial: false,
      isFeatured: false,
      level: 'INTERMEDIATE',
      style: 'INTRADAY',
      format: 'HYBRID',
      priceInr: 3499,
      accessPeriodDays: 365,
      estimatedHours: 14.0,
      publishedAt: pubAt(8),
      modules: [
        {
          title: '1. Session Liquidity & Cost Reality',
          summary: 'Spreads, brokerage, STT, and session loss brakes.',
          lessons: [
            { title: 'NSE opening-range liquidity, spreads & cost drag', durationSec: 690, isFreePreview: true, summary: 'Accounting for STT, stamp duty, and slippage realistically.' },
            { title: 'Hard daily loss limits & max-trade-count discipline', durationSec: 620, isFreePreview: false, summary: 'Preventing one emotional afternoon from erasing a month.' },
          ],
        },
        {
          title: '2. Historical VWAP Playbook',
          summary: 'Intraday mean vs trend sessions on delayed 5m charts.',
          lessons: [
            { title: 'Distinguishing trend days from mean-reverting chop', durationSec: 740, isFreePreview: false, summary: 'Matching strategy expectation to intraday range character.' },
            { title: 'Anchored VWAP pullback entries with tight invalidation', durationSec: 710, isFreePreview: false, summary: 'Objective retest drills on 30-day+ NSE data.' },
          ],
        },
      ],
    },

    // PATH 05: Fundamental Analysis (2 courses: Free statements + Paid valuation)
    {
      slug: 'reading-financial-statements-free',
      title: 'Reading Financial Statements & Annual Reports',
      subtitle: 'Free primer on Profit & Loss, Balance Sheets, Cash Flow Statements, and red-flag checks.',
      description:
        'Learn to read Indian corporate filings like a business owner. Move beyond headline EPS to examine working capital, operating cash flow conversion, debt footnotes, and promoter pledges.',
      objectives: [
        'Connect P&L revenue and profit cleanly to Cash Flow from Operations',
        'Spot basic balance-sheet red flags such as rising receivables or debt',
      ],
      outcomes: [
        'Complete a 15-minute health check on any listed Indian company report',
        'Separate accounting profit from real free cash generation',
      ],
      prerequisitesText: 'No accounting degree required; explained in plain language.',
      categorySlug: 'fundamental-analysis',
      educatorId: vikram.id,
      isOfficial: false,
      isFeatured: true,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'RECORDED',
      priceInr: 0,
      estimatedHours: 5.0,
      publishedAt: pubAt(9),
      modules: [
        {
          title: '1. The Three Financial Statements',
          summary: 'P&L, Balance Sheet, and Cash Flow working together.',
          lessons: [
            { title: 'Reading an Indian P&L statement: sales to net profit', durationSec: 650, isFreePreview: true, summary: 'Gross margins, operating leverage, and one-off items.' },
            { title: 'Balance Sheet basics: assets, debt, equity & pledges', durationSec: 620, isFreePreview: false, summary: 'Checking solvency before looking at growth stories.' },
          ],
        },
        {
          title: '2. Cash Flows & Governance Checks',
          summary: 'CFO conversion, receivables, and related-party notes.',
          lessons: [
            { title: 'Why Cash Flow from Operations matters more than PAT', durationSec: 680, isFreePreview: false, summary: 'Spotting paper profits trapped in inventory and debtors.' },
            { title: 'Scanning auditor notes & annual report MD&A quickly', durationSec: 590, isFreePreview: false, summary: 'Finding governance risks in 15 minutes.' },
          ],
        },
      ],
    },
    {
      slug: 'equity-valuation-and-ratio-lab',
      title: 'Business Valuation, Ratios & DCF Basics',
      subtitle: 'ROCE, ROE, DuPont decomposition, P/E vs EV/EBITDA, and conservative intrinsic value ranges.',
      description:
        'A hands-on framework for evaluating capital efficiency, unit economics, and fair valuation ranges using historical Indian corporate case studies without hype or stock tips.',
      objectives: [
        'Compare capital-efficient compounders using ROCE and FCF yield',
        'Build a simple sensitivity-driven valuation range instead of false precision',
      ],
      outcomes: [
        'Perform peer ratio comparisons accurately across sectors',
        'Recognise when high P/E is justified vs priced for perfection',
      ],
      prerequisitesText: 'Completion of Reading Financial Statements recommended.',
      categorySlug: 'fundamental-analysis',
      educatorId: vikram.id,
      isOfficial: false,
      isFeatured: true,
      level: 'INTERMEDIATE',
      style: 'DELIVERY',
      format: 'HYBRID',
      priceInr: 3299,
      accessPeriodDays: 365,
      estimatedHours: 14.5,
      publishedAt: pubAt(10),
      modules: [
        {
          title: '1. Quality & Return Ratios',
          summary: 'ROE, ROCE, DuPont breakdown, and working capital cycles.',
          lessons: [
            { title: 'Decomposing ROE with DuPont analysis', durationSec: 720, isFreePreview: true, summary: 'Distinguishing margin power from excessive financial leverage.' },
            { title: 'Cash conversion cycle & capital-light moats', durationSec: 660, isFreePreview: false, summary: 'Why growth without ROCE destroys shareholder value.' },
          ],
        },
        {
          title: '2. Multiples & Margin of Safety',
          summary: 'P/E, P/B, EV/EBITDA, and basic DCF assumptions.',
          lessons: [
            { title: 'Choosing the right multiple by sector (banks vs manufacturing)', durationSec: 740, isFreePreview: false, summary: 'Avoiding blind P/E comparisons across industries.' },
            { title: 'Simple DCF range building & sensitivity sanity checks', durationSec: 800, isFreePreview: false, summary: 'Testing terminal growth and discount-rate impact honestly.' },
          ],
        },
      ],
    },

    // PATH 06: Futures & Derivatives (2 courses: Mechanics + Hedging lab)
    {
      slug: 'futures-contracts-margin-basics',
      title: 'Futures Contracts, Margins & Expiry Mechanics',
      subtitle: 'Lot sizes, SPAN + exposure margin, mark-to-market settlement, and leverage dangers.',
      description:
        'Understand how Indian equity and index futures actually work before ever touching leveraged instruments. Focused strictly on contract mechanics, risk math, and physical settlement rules.',
      objectives: [
        'Calculate real notional exposure vs cash margin deposit',
        'Explain daily mark-to-market (MTM) cash adjustments and expiry rolls',
      ],
      outcomes: [
        'Compute exact gap-move loss exposure per futures lot',
        'Understand physical settlement obligations on stock futures',
      ],
      prerequisitesText: 'Strong cash equity foundations required.',
      categorySlug: 'futures-and-derivatives',
      educatorId: priya.id,
      isOfficial: false,
      isFeatured: false,
      level: 'INTERMEDIATE',
      style: 'SWING',
      format: 'RECORDED',
      priceInr: 2299,
      accessPeriodDays: 365,
      estimatedHours: 8.5,
      publishedAt: pubAt(11),
      modules: [
        {
          title: '1. Contract Anatomy & Leverage',
          summary: 'Lot sizes, notional value, SPAN & exposure margins.',
          lessons: [
            { title: 'Forward vs futures contracts: clearinghouse safety', durationSec: 620, isFreePreview: true, summary: 'How counterparty risk is removed on NSE F&O.' },
            { title: 'Notional exposure, SPAN margin & MTM cash flows', durationSec: 700, isFreePreview: false, summary: 'Why leverage cuts account equity faster than beginners expect.' },
          ],
        },
        {
          title: '2. Settlement & Expiry Discipline',
          summary: 'Rollovers, physical settlement, and margin-call avoidance.',
          lessons: [
            { title: 'Cash vs physical settlement rules on Indian stock futures', durationSec: 640, isFreePreview: false, summary: 'Expiry-week margin spikes and square-off planning.' },
            { title: 'Risk-sizing futures lots conservatively on paper', durationSec: 590, isFreePreview: false, summary: 'Always sizing from total contract risk, not margin used.' },
          ],
        },
      ],
    },
    {
      slug: 'index-futures-hedging-playbook',
      title: 'Index Futures Basis, Rollover & Hedging Lab',
      subtitle: 'Cost of carry, futures premium/discount, beta-weighted hedging, and expiry roll data.',
      description:
        'An advanced analytical course showing how institutional desks hedge long equity portfolios using Nifty/Bank Nifty futures, track rollover cost-of-carry, and interpret basis shifts.',
      objectives: [
        'Compute theoretical fair value using cost-of-carry pricing',
        'Calculate beta-adjusted hedge ratios for a cash equity basket',
      ],
      outcomes: [
        'Model partial and full portfolio hedges during high-volatility regimes',
        'Read historical expiry rollover statistics without overfitting',
      ],
      prerequisitesText: 'Completion of Futures Contracts & Margin Mechanics.',
      categorySlug: 'futures-and-derivatives',
      educatorId: priya.id,
      isOfficial: false,
      isFeatured: false,
      level: 'ADVANCED',
      style: 'SWING',
      format: 'HYBRID',
      priceInr: 3799,
      accessPeriodDays: 365,
      estimatedHours: 13.0,
      publishedAt: pubAt(12),
      modules: [
        {
          title: '1. Pricing, Basis & Rollovers',
          summary: 'Fair value formula, dividend yield, and rollover reads.',
          lessons: [
            { title: 'Cost of carry & reading futures premium/discount', durationSec: 740, isFreePreview: true, summary: 'What basis expansion and contraction signal historically.' },
            { title: 'Understanding open interest & rollover percentages', durationSec: 690, isFreePreview: false, summary: 'Separating genuine build-up from short covering.' },
          ],
        },
        {
          title: '2. Portfolio Beta Hedging',
          summary: 'Hedge ratio calculation and basis-risk caveats.',
          lessons: [
            { title: 'Beta-weighting a cash portfolio against Nifty futures', durationSec: 780, isFreePreview: false, summary: 'Step-by-step hedging math using historical betas.' },
            { title: 'Basis risk, tracking mismatch & unwinding hedges cleanly', durationSec: 670, isFreePreview: false, summary: 'When imperfect hedges behave unexpectedly.' },
          ],
        },
      ],
    },

    // PATH 07: Options Trading (2 courses: Free foundations + Paid Greeks/Spreads)
    {
      slug: 'options-foundations-payoff-curves',
      title: 'Options Foundations: Calls, Puts & Payoff Curves',
      subtitle: 'Free visual guide to calls, puts, intrinsic vs time value, breakevens, and expiry diagrams.',
      description:
        'A crystal-clear, risk-honest introduction to options contracts. Understand rights vs obligations, buyer vs seller payoff asymmetry, and why most out-of-the-money lottery buys decay to zero.',
      objectives: [
        'Sketch expiry payoff diagrams for long/short calls and puts by hand',
        'Separate intrinsic value from extrinsic time value at any spot price',
      ],
      outcomes: [
        'Read NSE option chain columns (OI, IV, LTP, Change) accurately',
        'Understand worst-case loss limits before modelling any trade',
      ],
      prerequisitesText: 'Basic familiarity with equity and futures terminology.',
      categorySlug: 'options-trading',
      educatorId: priya.id,
      isOfficial: false,
      isFeatured: true,
      level: 'BEGINNER',
      style: 'SWING',
      format: 'RECORDED',
      priceInr: 0,
      estimatedHours: 6.0,
      publishedAt: pubAt(13),
      modules: [
        {
          title: '1. Calls, Puts & Moneyness',
          summary: 'ITM, ATM, OTM contracts, premiums, and expiry breakevens.',
          lessons: [
            { title: 'Call & Put rights vs obligations explained visually', durationSec: 640, isFreePreview: true, summary: 'Intuitive real-life analogies for options contracts.' },
            { title: 'ITM, ATM, OTM & intrinsic vs extrinsic value', durationSec: 660, isFreePreview: false, summary: 'Why deep OTM premiums erode rapidly near expiry.' },
          ],
        },
        {
          title: '2. Payoff Diagrams & Option Chains',
          summary: 'Expiry breakevens and reading option chain data.',
          lessons: [
            { title: 'Plotting long/short call and put payoff curves', durationSec: 690, isFreePreview: false, summary: 'Understanding bounded vs unbounded risk profiles.' },
            { title: 'Reading historical NSE option chains without myths', durationSec: 610, isFreePreview: false, summary: 'Interpreting open interest clusters responsibly.' },
          ],
        },
      ],
    },
    {
      slug: 'defined-risk-options-spreads',
      title: 'Options Greeks, IV & Defined-Risk Spreads',
      subtitle: 'Delta, Gamma, Theta, Vega, IV crush, and capped-risk vertical/iron condor structures.',
      description:
        'Move beyond naked directional guesses. Learn how Greeks interact over time and volatility shifts, and analyse historical defined-risk spreads with transparent max-loss caps.',
      objectives: [
        'Quantify Delta, Gamma, Theta, and Vega sensitivity for a spread',
        'Construct capped-loss vertical spreads and iron condors for study',
      ],
      outcomes: [
        'Avoid unhedged event-day short-gamma exposure',
        'Stress-test spreads across ±5% spot and ±20% IV historical shocks',
      ],
      prerequisitesText: 'Completion of Options Foundations: Calls, Puts & Payoff Curves.',
      categorySlug: 'options-trading',
      educatorId: priya.id,
      isOfficial: false,
      isFeatured: true,
      level: 'ADVANCED',
      style: 'SWING',
      format: 'HYBRID',
      priceInr: 4499,
      accessPeriodDays: 365,
      estimatedHours: 18.0,
      publishedAt: pubAt(14),
      modules: [
        {
          title: '1. Options Greeks & Volatility',
          summary: 'Delta, Gamma, Theta decay curves, and Vega / IV crush.',
          lessons: [
            { title: 'Intuitive guide to Delta, Gamma & Theta acceleration', durationSec: 810, isFreePreview: true, summary: 'How expiry proximity reshapes risk sensitivity.' },
            { title: 'Implied volatility, IV percentile & earnings crush', durationSec: 760, isFreePreview: false, summary: 'Why being right on direction can still lose money.' },
          ],
        },
        {
          title: '2. Defined-Risk Spreads Lab',
          summary: 'Debit/credit verticals, iron condors, and adjustment limits.',
          lessons: [
            { title: 'Bull call & bear put debit spreads with capped risk', durationSec: 740, isFreePreview: false, summary: 'Reducing Theta drag and breakeven distance honestly.' },
            { title: 'Iron condors, payoff wings & hard stop-loss planning', durationSec: 790, isFreePreview: false, summary: 'Managing capped-risk range structures on past expiries.' },
          ],
        },
      ],
    },

    // PATH 08: Market Concepts Lab (2 courses: Order/settlement lab + Corporate actions)
    {
      slug: 'order-types-settlement-primer',
      title: 'Order Types, Auctions & T+1 Settlement Lab',
      subtitle: 'Free bite-sized explainers on circuit limits, ASM/GSM surveillance, AMO, and auctions.',
      description:
        'A crisp quick-reference series decoding the everyday Indian market plumbing terms that confuse new investors — from price bands and short-delivery auctions to pledge haircuts.',
      objectives: [
        'Recognise NSE circuit filters, trade-to-trade segments, and surveillance flags',
        'Handle AMO, GTT, limit-vs-market, and corporate-action ex-dates safely',
      ],
      outcomes: [
        'Never get surprised by settlement freezes or illiquid upper circuits',
      ],
      prerequisitesText: 'None — bite-sized standalone modules.',
      categorySlug: 'market-concepts-lab',
      educatorId: adminUser.id,
      isOfficial: false,
      isFeatured: false,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'RECORDED',
      priceInr: 0,
      estimatedHours: 2.5,
      publishedAt: pubAt(15),
      modules: [
        {
          title: '1. Circuits, Surveillance & Auctions',
          summary: 'Upper/lower bands, ASM/GSM lists, and short-delivery rules.',
          lessons: [
            { title: 'Circuit limits, trade-for-trade & price bands explained', durationSec: 460, isFreePreview: true, summary: 'Why stocks freeze at 5%, 10% or 20% bands.' },
            { title: 'ASM / GSM surveillance flags & auction sessions', durationSec: 490, isFreePreview: false, summary: 'Reading exchange caution flags before studying a chart.' },
          ],
        },
        {
          title: '2. Everyday Order Plumbing',
          summary: 'AMO, GTT, pledge haircuts, and auction settlement.',
          lessons: [
            { title: 'AMO, GTT & bracket triggers: quirks and slip risks', durationSec: 440, isFreePreview: false, summary: 'How triggered orders behave on gap opens.' },
            { title: 'Collateral pledges, cash components & haircuts', durationSec: 470, isFreePreview: false, summary: 'Understanding 50:50 cash-collateral rules cleanly.' },
          ],
        },
      ],
    },
    {
      slug: 'corporate-actions-macro-cues',
      title: 'Corporate Actions, Dividends & Macro Event Cues',
      subtitle: 'Splits, bonuses, buybacks, rights issues, RBI policy dates, and index rebalancing effects.',
      description:
        'Decode how stock splits, bonus issues, dividends, rights entitlements, and scheduled macro events (RBI MPC, Union Budget, CPI, FII/DII flows) reshape historical prices and charts.',
      objectives: [
        'Adjust historical chart prices accurately for splits and bonus ex-dates',
        'Track RBI policy, inflation, and index-rebalancing event calendars',
      ],
      outcomes: [
        'Interpret ex-dividend price drops and corporate action filings accurately',
      ],
      prerequisitesText: 'None — great companion to all other learning paths.',
      categorySlug: 'market-concepts-lab',
      educatorId: vikram.id,
      isOfficial: false,
      isFeatured: false,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'RECORDED',
      priceInr: 1299,
      accessPeriodDays: 365,
      estimatedHours: 5.5,
      publishedAt: pubAt(16),
      modules: [
        {
          title: '1. Corporate Actions Decoded',
          summary: 'Dividends, splits, bonuses, buybacks, and rights issues.',
          lessons: [
            { title: 'Ex-date, record date & dividend price adjustment math', durationSec: 520, isFreePreview: true, summary: 'Why dividends do not create free instant wealth.' },
            { title: 'Splits, bonuses, tender buybacks & rights entitlements', durationSec: 600, isFreePreview: false, summary: 'Keeping historical support/resistance zones accurate.' },
          ],
        },
        {
          title: '2. Macro & Institutional Flows',
          summary: 'RBI MPC, CPI prints, FII/DII flows, and index changes.',
          lessons: [
            { title: 'Reading FII / DII cash flow data without hindsight traps', durationSec: 510, isFreePreview: false, summary: 'Context behind sustained domestic vs foreign flows.' },
            { title: 'RBI policy, CPI prints & Nifty index rebalancing days', durationSec: 560, isFreePreview: false, summary: 'Planning risk buffers around scheduled macro calendars.' },
          ],
        },
      ],
    },
  ];
}

async function main() {
  console.log('1/8 Ensuring core roles & password hash...');
  const roleMap = await ensureRoleMap();
  const passwordHash = await hashPassword('DeskPass123!');

  console.log('2/8 Clearing old courses, batches, orders, clutter & deleted test users...');
  // FK-safe deletion order
  await prisma.$transaction([
    prisma.notification.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.certificate.deleteMany(),
    prisma.report.deleteMany(),
    prisma.discussionLike.deleteMany(),
    prisma.discussionAttachment.deleteMany(),
    prisma.discussionReply.deleteMany(),
    prisma.discussion.deleteMany(),
    prisma.review.deleteMany(),
    prisma.educatorEarning.deleteMany(),
    prisma.payout.deleteMany(),
    prisma.commission.deleteMany(),
    prisma.refund.deleteMany(),
    prisma.webhookEvent.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.practiceAttempt.deleteMany(),
    prisma.exercise.deleteMany(),
    prisma.journalAttachment.deleteMany(),
    prisma.journalEntry.deleteMany(),
    prisma.quizAnswer.deleteMany(),
    prisma.quizAttempt.deleteMany(),
    prisma.quizOption.deleteMany(),
    prisma.quizQuestion.deleteMany(),
    prisma.quiz.deleteMany(),
    prisma.rubricScore.deleteMany(),
    prisma.evaluation.deleteMany(),
    prisma.submissionAttachment.deleteMany(),
    prisma.submission.deleteMany(),
    prisma.assignment.deleteMany(),
    prisma.sessionAttendance.deleteMany(),
    prisma.sessionRecording.deleteMany(),
    prisma.liveSession.deleteMany(),
    prisma.lessonNote.deleteMany(),
    prisma.lessonProgress.deleteMany(),
    prisma.enrolment.deleteMany(),
    prisma.order.deleteMany(),
    prisma.courseBatch.deleteMany(),
    prisma.lessonResource.deleteMany(),
    prisma.video.deleteMany(),
    prisma.lesson.deleteMany(),
    prisma.module.deleteMany(),
    prisma.coursePrerequisite.deleteMany(),
    prisma.course.deleteMany(),
    prisma.mentorshipBooking.deleteMany(),
    prisma.mentorshipSlot.deleteMany(),
    prisma.educatorVerification.deleteMany(),
    prisma.educatorProfile.deleteMany(),
  ]);

  const keepEmails = [
    'admin@practicedesk.in',
    'quality@practicedesk.in',
    'meera.kulkarni@practicedesk.in',
    'student@practicedesk.in',
    'vikram.menon@practicedesk.in',
    'priya.sharma@practicedesk.in',
    'aarav.mehta@practicedesk.in',
    'sneha.verma@practicedesk.in',
    'kabir.joshi@practicedesk.in',
  ];
  await prisma.refreshToken.deleteMany({ where: { user: { email: { notIn: keepEmails } } } });
  await prisma.emailVerificationToken.deleteMany({ where: { user: { email: { notIn: keepEmails } } } });
  await prisma.passwordResetToken.deleteMany({ where: { user: { email: { notIn: keepEmails } } } });
  await prisma.consentRecord.deleteMany({ where: { user: { email: { notIn: keepEmails } } } });
  await prisma.notificationPreference.deleteMany({ where: { user: { email: { notIn: keepEmails } } } });
  await prisma.userRole.deleteMany({ where: { user: { email: { notIn: keepEmails } } } });
  await prisma.profile.deleteMany({ where: { user: { email: { notIn: keepEmails } } } });
  await prisma.user.deleteMany({ where: { email: { notIn: keepEmails } } });

  console.log('3/8 Upserting clean staff, verified mentors & student accounts...');
  const adminUser = await upsertUser({
    email: 'admin@practicedesk.in',
    passwordHash,
    fullName: 'Rohan Deshmukh',
    displayName: 'Rohan',
    city: 'Mumbai',
    state: 'Maharashtra',
    roles: ['ADMIN', 'QUALITY_MANAGER', 'EDUCATOR', 'STUDENT'],
    roleMap,
    bio: 'Curriculum lead focused on NSE/BSE cash market structure, execution discipline, and risk-first journaling.',
  });

  const qualityUser = await upsertUser({
    email: 'quality@practicedesk.in',
    passwordHash,
    fullName: 'Ananya Iyer',
    displayName: 'Ananya',
    city: 'Chennai',
    state: 'Tamil Nadu',
    roles: ['QUALITY_MANAGER', 'STUDENT'],
    roleMap,
    bio: 'Quality Manager auditing syllabus accuracy and 30-day+ historical chart compliance.',
  });

  const meera = await upsertUser({
    email: 'meera.kulkarni@practicedesk.in',
    passwordHash,
    fullName: 'Meera Kulkarni',
    displayName: 'Meera',
    city: 'Pune',
    state: 'Maharashtra',
    roles: ['EDUCATOR', 'STUDENT'],
    roleMap,
    bio: 'Independent equity educator teaching price-volume structure, multi-timeframe swing planning, and intraday risk limits.',
  });

  const vikram = await upsertUser({
    email: 'vikram.menon@practicedesk.in',
    passwordHash,
    fullName: 'Vikram Menon',
    displayName: 'Vikram',
    city: 'Mumbai',
    state: 'Maharashtra',
    roles: ['EDUCATOR', 'STUDENT'],
    roleMap,
    bio: 'Chartered financial analyst educator specialising in Indian annual reports, cash flows, and conservative valuation.',
  });

  const priya = await upsertUser({
    email: 'priya.sharma@practicedesk.in',
    passwordHash,
    fullName: 'Priya Sharma',
    displayName: 'Priya',
    city: 'Bengaluru',
    state: 'Karnataka',
    roles: ['EDUCATOR', 'STUDENT'],
    roleMap,
    bio: 'Derivatives educator breaking down futures margins, beta hedging, options Greeks, and defined-risk spreads.',
  });

  const studentKavya = await upsertUser({
    email: 'student@practicedesk.in',
    passwordHash,
    fullName: 'Kavya Nair',
    displayName: 'Kavya',
    city: 'Kochi',
    state: 'Kerala',
    roles: ['STUDENT'],
    roleMap,
    bio: 'Working software engineer building disciplined evening swing routines.',
  });

  const studentAarav = await upsertUser({
    email: 'aarav.mehta@practicedesk.in',
    passwordHash,
    fullName: 'Aarav Mehta',
    displayName: 'Aarav',
    city: 'Ahmedabad',
    state: 'Gujarat',
    roles: ['STUDENT'],
    roleMap,
    bio: 'Retail learner focusing on NSE cash delivery and financial statement literacy.',
  });

  const studentSneha = await upsertUser({
    email: 'sneha.verma@practicedesk.in',
    passwordHash,
    fullName: 'Sneha Verma',
    displayName: 'Sneha',
    city: 'New Delhi',
    state: 'Delhi',
    roles: ['STUDENT'],
    roleMap,
    bio: 'Studying technical analysis and strict 1% R-multiple risk caps.',
  });

  const studentKabir = await upsertUser({
    email: 'kabir.joshi@practicedesk.in',
    passwordHash,
    fullName: 'Kabir Joshi',
    displayName: 'Kabir',
    city: 'Jaipur',
    state: 'Rajasthan',
    roles: ['STUDENT'],
    roleMap,
    bio: 'Exploring options payoff structures and defined-risk hedges.',
  });

  const mentorProfiles = [
    {
      userId: adminUser.id,
      headline: 'Official curriculum lead — NSE/BSE market structure & risk discipline',
      biography: '12+ years studying Indian equity microstructure, order execution costs, and systematic trade journaling for retail learners.',
      tradingExperienceYears: 12,
      teachingExperience: 'Led 40+ structured cohorts across India focused purely on education and capital preservation.',
      specialisations: ['Delivery', 'Risk management', 'Market structure'],
      methodSummary: 'Risk-first curriculum grounded in 30-day+ historical NSE charts and honest post-trade audits.',
      certifications: ['NISM Series VIII Equity Derivatives (Educational)'],
      languages: ['English', 'Hindi', 'Marathi'],
      sebiRegistered: false,
      ratingAvg: 4.9,
      ratingCount: 28,
    },
    {
      userId: meera.id,
      headline: 'Price action, volume structure, and swing trade planning for Indian equities',
      biography: '9 years analysing Nifty 500 swing structures, weekly shelves, and intraday VWAP execution discipline.',
      tradingExperienceYears: 9,
      teachingExperience: 'Reviewed 600+ student chart assignments using the 5×20 Practice Desk rubric.',
      specialisations: ['Swing', 'Intraday', 'Technical Analysis'],
      methodSummary: 'Clean horizontal structure + volume confirmation + mandatory invalidation stops before entry.',
      certifications: ['CMT Level II Candidate'],
      languages: ['English', 'Hindi', 'Marathi'],
      sebiRegistered: false,
      ratingAvg: 4.8,
      ratingCount: 22,
    },
    {
      userId: vikram.id,
      headline: 'Indian financial statements, cash flow quality & conservative valuation',
      biography: '11 years teaching retail investors to read NSE annual reports, spot accounting red flags, and value businesses calmly.',
      tradingExperienceYears: 11,
      teachingExperience: 'Faculty mentor for fundamental analysis labs and corporate action workshops.',
      specialisations: ['Delivery', 'Fundamental Analysis', 'Valuation'],
      methodSummary: 'Cash-flow-first screening with conservative valuation ranges and zero stock recommendations.',
      certifications: ['CFA Charterholder', 'NISM Series XV Research Analyst'],
      languages: ['English', 'Hindi'],
      sebiRegistered: true,
      sebiRegistrationNo: 'INH000012345',
      ratingAvg: 4.9,
      ratingCount: 16,
    },
    {
      userId: priya.id,
      headline: 'Futures margins, beta hedging, options Greeks & defined-risk spreads',
      biography: '8 years specialising in derivatives mathematics, volatility regimes, and capped-loss educational payoff labs.',
      tradingExperienceYears: 8,
      teachingExperience: 'Conducted live payoff simulation clinics focusing on why naked leverage destroys capital.',
      specialisations: ['Swing', 'Risk management', 'Options & Futures'],
      methodSummary: 'Payoff-first derivatives literacy stressing stress tests, Greeks, and strict max-loss caps.',
      certifications: ['NISM Series VIII Equity Derivatives'],
      languages: ['English', 'Hindi'],
      sebiRegistered: false,
      ratingAvg: 4.8,
      ratingCount: 19,
    },
  ];

  for (const mp of mentorProfiles) {
    await prisma.educatorProfile.create({
      data: {
        ...mp,
        verificationStatus: 'VERIFIED',
        verifiedAt: new Date(Date.now() - 20 * 86400 * 1000),
      },
    });
  }

  console.log('4/8 Upserting all 8 Learning Paths (PATH 01 - PATH 08)...');
  const categoryMap = {};
  for (const cat of PATH_DEFINITIONS) {
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, sortOrder: cat.sortOrder, deletedAt: null },
      create: cat,
    });
    categoryMap[cat.slug] = saved.id;
  }

  let defaultRubric = await prisma.rubric.findFirst({
    where: { title: 'Standard 5x20 Trade Evaluation Rubric' },
  });
  if (!defaultRubric) {
    defaultRubric = await prisma.rubric.create({
      data: {
        title: 'Standard 5x20 Trade Evaluation Rubric',
        criteria: DEFAULT_GRADING_RUBRIC,
        totalMarks: 100,
      },
    });
  }

  console.log('5/8 Seeding 16 structured courses (2 per Learning Path) with 32 modules & 68 lessons...');
  const courseDefs = buildCoursesData({ adminUser, meera, vikram, priya });
  const courseMap = {};
  const firstLessonMap = {};

  for (const def of courseDefs) {
    const course = await prisma.course.create({
      data: {
        slug: def.slug,
        title: def.title,
        subtitle: def.subtitle,
        description: def.description,
        objectives: def.objectives,
        outcomes: def.outcomes,
        prerequisitesText: def.prerequisitesText,
        eligibilityText: 'Open to learners 18 years and older under Indian DPDP guidelines.',
        chartComplianceText: 'Historical NSE/BSE charts >= 30 days',
        certificateText: 'Completion record (non-professional)',
        rubricCriteriaJson: DEFAULT_GRADING_RUBRIC,
        refundPolicyText: '7-day transparent refund eligibility if under 25% of paid lessons are watched.',
        categoryId: categoryMap[def.categorySlug],
        educatorId: def.educatorId,
        isOfficial: def.isOfficial,
        isFeatured: def.isFeatured,
        level: def.level,
        style: def.style,
        format: def.format,
        language: 'English',
        priceInr: def.priceInr,
        accessPeriodDays: def.accessPeriodDays || null,
        estimatedHours: def.estimatedHours,
        status: 'PUBLISHED',
        publishedAt: def.publishedAt,
      },
    });
    courseMap[def.slug] = course;

    let modOrder = 1;
    for (const mDef of def.modules) {
      const mod = await prisma.module.create({
        data: {
          courseId: course.id,
          title: mDef.title,
          summary: mDef.summary,
          sortOrder: modOrder++,
        },
      });

      let lesOrder = 1;
      for (const lDef of mDef.lessons) {
        const lesson = await prisma.lesson.create({
          data: {
            moduleId: mod.id,
            title: lDef.title,
            summary: lDef.summary,
            bodyMarkdown: `### Key Study Notes — ${lDef.title}\n\n${lDef.summary}\n\n- Always verify charts are **at least 30 days old** for educational practice.\n- Write your entry thesis, invalidation stop, and position size before looking at outcomes.\n- Educational use only; not investment advice.`,
            sortOrder: lesOrder++,
            durationSec: lDef.durationSec,
            isFreePreview: Boolean(lDef.isFreePreview),
          },
        });
        if (!firstLessonMap[def.slug]) {
          firstLessonMap[def.slug] = lesson;
        }

        await prisma.video.create({
          data: {
            lessonId: lesson.id,
            provider: lDef.isFreePreview ? 'YOUTUBE' : 'BACKBLAZE',
            youtubeId: null, // Educator sets real preview YouTube ID in CMS
            title: lDef.title,
            description: lDef.summary,
            durationSec: lDef.durationSec,
            uploadStatus: lDef.isFreePreview ? 'READY' : 'PENDING_UPLOAD',
            isPublished: Boolean(lDef.isFreePreview),
          },
        });
      }
    }
  }

  console.log('6/8 Seeding batches, live classes, quizzes, assignments & 8 practice chart drills...');
  const batchDefs = [
    { slug: 'practical-equity-trading', code: 'PET-JAN27', name: 'January 2027 Evening Cohort', start: 21, end: 78, cap: 45, note: 'Mon & Thu · 20:00 IST live review', status: 'UPCOMING' },
    { slug: 'practical-equity-trading', code: 'PET-DEC26', name: 'December 2026 Flagship Cohort', start: -18, end: 36, cap: 40, note: 'Mon & Thu · 20:00 IST live review', status: 'ACTIVE' },
    { slug: 'multi-timeframe-price-action-lab', code: 'MTF-JAN27', name: 'Q1 2027 Breakout Chart Lab', start: 10, end: 64, cap: 30, note: 'Wed · 19:30 IST live chart clinic', status: 'ACTIVE' },
    { slug: 'swing-structure-volume-action', code: 'SWG-DEC26', name: 'December Swing Review Cohort', start: -12, end: 42, cap: 35, note: 'Sat · 11:00 IST weekend watchlist', status: 'ACTIVE' },
    { slug: 'equity-valuation-and-ratio-lab', code: 'VAL-JAN27', name: 'Annual Report Valuation Cohort', start: 16, end: 70, cap: 35, note: 'Tue · 19:30 IST balance-sheet clinic', status: 'UPCOMING' },
    { slug: 'defined-risk-options-spreads', code: 'OPT-JAN27', name: 'Defined-Risk Spreads Cohort', start: 18, end: 68, cap: 25, note: 'Thu · 19:30 IST payoff & Greeks lab', status: 'UPCOMING' },
  ];

  const batchMap = {};
  for (const b of batchDefs) {
    const course = courseMap[b.slug];
    const saved = await prisma.courseBatch.create({
      data: {
        courseId: course.id,
        code: b.code,
        name: b.name,
        startDate: daysFromNow(b.start, 19, 30),
        endDate: daysFromNow(b.end, 21, 0),
        maxStudents: b.cap,
        scheduleNote: b.note,
        status: b.status,
      },
    });
    batchMap[b.code] = saved;
  }

  const liveDefs = [
    { slug: 'practical-equity-trading', batchCode: 'PET-DEC26', title: 'Week 3: Order Execution & Slippage Clinic', agenda: 'Walk through historical limit vs SL-M fills on liquid Nifty 50 names.', platform: 'GOOGLE_MEET', url: 'https://meet.google.com/pd-pet-clinic', days: 3, dur: 60 },
    { slug: 'practical-equity-trading', batchCode: 'PET-JAN27', title: 'Cohort Orientation & Journal Setup', agenda: 'How to structure your 30-day+ replay routine and 1% risk checklist.', platform: 'ZOOM', url: 'https://zoom.us/j/98412001122', days: 22, dur: 45 },
    { slug: 'multi-timeframe-price-action-lab', batchCode: 'MTF-JAN27', title: 'Weekly Supply Shelf Screening Lab', agenda: 'Live teardown of 3 historical breakout traps from October charts.', platform: 'GOOGLE_MEET', url: 'https://meet.google.com/pd-mtf-lab', days: 6, dur: 75 },
    { slug: 'swing-structure-volume-action', batchCode: 'SWG-DEC26', title: 'Weekend Watchlist & ATR Stop Review', agenda: 'Calibrating stop buffers on multi-day contraction bases.', platform: 'ZOOM', url: 'https://zoom.us/j/98412003344', days: 5, dur: 60 },
    { slug: 'equity-valuation-and-ratio-lab', batchCode: 'VAL-JAN27', title: 'Cash Flow Conversion Teardown', agenda: 'Compare 2 listed peers across CFO/PAT, ROCE, and debt footnotes.', platform: 'GOOGLE_MEET', url: 'https://meet.google.com/pd-val-cfo', days: 19, dur: 60 },
    { slug: 'defined-risk-options-spreads', batchCode: 'OPT-JAN27', title: 'Payoff Stress-Testing & IV Crush Clinic', agenda: 'Simulate ±5% spot and ±20% IV shifts on defined-risk vertical spreads.', platform: 'ZOOM', url: 'https://zoom.us/j/98412005566', days: 21, dur: 75 },
  ];

  const sessions = [];
  for (const l of liveDefs) {
    const sess = await prisma.liveSession.create({
      data: {
        courseId: courseMap[l.slug].id,
        batchId: batchMap[l.batchCode].id,
        title: l.title,
        agenda: l.agenda,
        platform: l.platform,
        meetingUrl: l.url,
        startsAt: daysFromNow(l.days, 20, 0),
        durationMin: l.dur,
        capacity: 40,
        status: 'SCHEDULED',
      },
    });
    sessions.push(sess);
  }

  // Enrolments, Orders, Payments, Commissions, Earnings & Payout
  const enrolDefs = [
    { user: studentKavya, slug: 'practical-equity-trading', batch: 'PET-DEC26', paid: true, pct: 50, complete: false },
    { user: studentKavya, slug: 'reading-nse-candlesticks-free', batch: null, paid: false, pct: 100, complete: true },
    { user: studentKavya, slug: 'position-sizing-drawdown-journal', batch: null, paid: true, pct: 75, complete: false },
    { user: studentKavya, slug: 'reading-financial-statements-free', batch: null, paid: false, pct: 50, complete: false },
    { user: studentAarav, slug: 'practical-equity-trading', batch: 'PET-DEC26', paid: true, pct: 25, complete: false },
    { user: studentAarav, slug: 'nse-bse-market-basics-free', batch: null, paid: false, pct: 100, complete: true },
    { user: studentAarav, slug: 'equity-valuation-and-ratio-lab', batch: 'VAL-JAN27', paid: true, pct: 25, complete: false },
    { user: studentSneha, slug: 'multi-timeframe-price-action-lab', batch: 'MTF-JAN27', paid: true, pct: 50, complete: false },
    { user: studentSneha, slug: 'swing-structure-volume-action', batch: 'SWG-DEC26', paid: true, pct: 100, complete: true },
    { user: studentKabir, slug: 'options-foundations-payoff-curves', batch: null, paid: false, pct: 100, complete: true },
    { user: studentKabir, slug: 'defined-risk-options-spreads', batch: 'OPT-JAN27', paid: true, pct: 25, complete: false },
    { user: adminUser, slug: 'practical-equity-trading', batch: 'PET-DEC26', paid: false, pct: 100, complete: true },
    { user: adminUser, slug: 'reading-nse-candlesticks-free', batch: null, paid: false, pct: 100, complete: true },
    { user: adminUser, slug: 'equity-valuation-and-ratio-lab', batch: 'VAL-JAN27', paid: false, pct: 50, complete: false },
    { user: adminUser, slug: 'options-foundations-payoff-curves', batch: null, paid: false, pct: 50, complete: false },
  ];

  let orderIdx = 1;
  const payoutIds = {};
  for (const e of enrolDefs) {
    const course = courseMap[e.slug];
    let orderId = null;

    if (e.paid && course.priceInr > 0) {
      const amountPaise = course.priceInr * 100;
      const gstAmountPaise = Math.round(amountPaise * 18 / 118);
      const receipt = `PD-2026-${String(orderIdx).padStart(4, '0')}`;
      const rzpOrderId = `order_seed_${String(orderIdx).padStart(4, '0')}`;
      const order = await prisma.order.create({
        data: {
          userId: e.user.id,
          courseId: course.id,
          razorpayOrderId: rzpOrderId,
          amountPaise,
          currency: 'INR',
          gstAmountPaise,
          status: 'PAID',
          receiptNumber: receipt,
        },
      });
      orderId = order.id;

      const payment = await prisma.payment.create({
        data: {
          orderId: order.id,
          razorpayPaymentId: `pay_seed_${String(orderIdx).padStart(4, '0')}`,
          amountPaise,
          method: 'upi',
          status: 'CAPTURED',
          capturedAt: daysAgoDate(Math.max(1, 20 - orderIdx)),
        },
      });

      const feePaise = Math.round(amountPaise * 0.2);
      const tdsPaise = Math.round(amountPaise * 0.01);
      const netPaise = amountPaise - feePaise - tdsPaise;
      const commission = await prisma.commission.create({
        data: {
          paymentId: payment.id,
          grossPaise: amountPaise,
          platformFeePct: 20,
          platformFeePaise: feePaise,
          tdsPct: 1,
          tdsPaise,
          educatorNetPaise: netPaise,
        },
      });

      const settled = orderIdx <= 2;
      let payoutId = null;
      if (settled) {
        if (!payoutIds[course.educatorId]) {
          const p = await prisma.payout.create({
            data: {
              educatorId: course.educatorId,
              amountPaise: netPaise,
              referenceNumber: `POUT-2026-${String(orderIdx).padStart(3, '0')}`,
              status: 'PAID',
              paidAt: daysAgoDate(3),
              notes: 'Settled initial December cohort batch',
            },
          });
          payoutIds[course.educatorId] = p.id;
        } else {
          await prisma.payout.update({
            where: { id: payoutIds[course.educatorId] },
            data: { amountPaise: { increment: netPaise } },
          });
        }
        payoutId = payoutIds[course.educatorId];
      }

      await prisma.educatorEarning.create({
        data: {
          educatorId: course.educatorId,
          commissionId: commission.id,
          payoutId,
          amountPaise: netPaise,
          status: settled ? 'PAID_OUT' : 'PENDING_SETTLEMENT',
        },
      });

      orderIdx += 1;
    }

    const enrolment = await prisma.enrolment.create({
      data: {
        userId: e.user.id,
        courseId: course.id,
        batchId: e.batch ? batchMap[e.batch].id : null,
        orderId,
        status: 'ACTIVE',
        completedAt: e.complete ? daysAgoDate(2) : null,
      },
    });

    const courseLessons = await prisma.lesson.findMany({
      where: { module: { courseId: course.id } },
      orderBy: [{ module: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
    });
    const completedCount = Math.round((courseLessons.length * e.pct) / 100);
    for (let i = 0; i < completedCount; i += 1) {
      await prisma.lessonProgress.create({
        data: {
          enrolmentId: enrolment.id,
          lessonId: courseLessons[i].id,
          lastPositionSec: courseLessons[i].durationSec,
          isCompleted: true,
          completedAt: daysAgoDate(Math.max(1, 10 - i)),
        },
      });
    }
  }

  // Live session RSVPs
  for (const s of sessions.slice(0, 3)) {
    await prisma.sessionAttendance.create({
      data: { sessionId: s.id, userId: studentKavya.id, status: 'REGISTERED' },
    });
  }

  // Assignments + 2 graded submissions + 2 pending submissions for CMS Grading Queue
  const asgDefs = [
    { slug: 'practical-equity-trading', title: 'Capstone 5×20 Historical Trade Plan', instructions: 'Annotate a 30-day+ NSE chart with trend, setup zone, entry, invalidation stop, target, and 1% risk sizing.' },
    { slug: 'multi-timeframe-price-action-lab', title: 'Weekly-to-Daily Breakout Audit', instructions: 'Submit one valid breakout and one failed breakout trap from historical Nifty 500 charts.' },
    { slug: 'equity-valuation-and-ratio-lab', title: 'Annual Report Quality & Ratio Sheet', instructions: 'Compare CFO/PAT, ROCE, and Debt/Equity over 3 historical financial years for one listed company.' },
    { slug: 'defined-risk-options-spreads', title: 'Defined-Risk Vertical Spread Stress Test', instructions: 'Document max profit, max loss, breakeven, and ±5% spot stress test on a historical expiry.' },
  ];

  const assignments = {};
  for (const a of asgDefs) {
    assignments[a.slug] = await prisma.assignment.create({
      data: {
        courseId: courseMap[a.slug].id,
        rubricId: defaultRubric.id,
        title: a.title,
        instructions: a.instructions,
        format: 'CHART_ANALYSIS',
        maxMarks: 100,
        dueAt: daysFromNow(14, 23, 59),
      },
    });
  }

  const gradedSub = await prisma.submission.create({
    data: {
      assignmentId: assignments['practical-equity-trading'].id,
      userId: studentKavya.id,
      attemptNo: 1,
      contentText: 'Weekly trend holds higher lows above ₹1,780. Planned entry ₹1,835 on daily close confirmation, invalidation stop ₹1,792, target ₹1,930 (R:R 1:2.2). Sized strictly at 1% study risk.',
      status: 'GRADED',
      submittedAt: daysAgoDate(6),
    },
  });

  const evalRecord = await prisma.evaluation.create({
    data: {
      submissionId: gradedSub.id,
      graderId: adminUser.id,
      totalMarks: 86,
      marginFeedback: 'Strong discipline on invalidation stop placement and clear weekly-to-daily context. Next time note relative volume on the breakout bar explicitly.',
      resubmitRequested: false,
      isPublished: true,
      publishedAt: daysAgoDate(4),
    },
  });

  const rubricMarks = [
    { criterionKey: 'trend', label: 'Trend reading', marksAwarded: 18, maxMarks: 20 },
    { criterionKey: 'setup', label: 'Setup quality', marksAwarded: 16, maxMarks: 20 },
    { criterionKey: 'entry', label: 'Entry timing', marksAwarded: 17, maxMarks: 20 },
    { criterionKey: 'risk', label: 'Risk and stop-loss', marksAwarded: 19, maxMarks: 20 },
    { criterionKey: 'exit', label: 'Exit discipline', marksAwarded: 16, maxMarks: 20 },
  ];
  for (const rm of rubricMarks) {
    await prisma.rubricScore.create({
      data: { evaluationId: evalRecord.id, ...rm },
    });
  }

  // Pending submissions in CMS Grading Queue
  await prisma.submission.create({
    data: {
      assignmentId: assignments['multi-timeframe-price-action-lab'].id,
      userId: studentSneha.id,
      attemptNo: 1,
      contentText: 'Submitted weekly base shelf vs daily false breakout reversal analysis on historical October series.',
      status: 'SUBMITTED',
      submittedAt: daysAgoDate(1),
    },
  });

  await prisma.submission.create({
    data: {
      assignmentId: assignments['equity-valuation-and-ratio-lab'].id,
      userId: studentAarav.id,
      attemptNo: 1,
      contentText: 'Compiled 3-year CFO/PAT conversion and DuPont ROE breakdown noting rising receivables in FY2.',
      status: 'SUBMITTED',
      submittedAt: daysAgoDate(1),
    },
  });

  // Quizzes across all 8 paths
  const quizDefs = [
    { slug: 'nse-bse-market-basics-free', title: 'Market Basics Checkpoint Quiz', q: 'Under Indian cash equity settlement, when do purchased shares typically settle in your demat account?', opts: ['T+1 trading day', 'T+5 trading days', 'T+10 trading days', 'Immediately with no clearinghouse'], correctIdx: 0 },
    { slug: 'reading-nse-candlesticks-free', title: 'Candlesticks & Zones Quiz', q: 'A long lower wick closing near the top of a candle at a historical support band most often suggests:', opts: ['Aggressive buying rejection of lower prices', 'Guaranteed upside breakout tomorrow', 'Zero market participation', 'Immediate stock split'], correctIdx: 0 },
    { slug: 'swing-structure-volume-action', title: 'Swing & ATR Risk Quiz', q: 'Why do swing traders calibrate stop-loss buffers using ATR?', opts: ['To adapt stop distance to a stock’s normal daily volatility', 'To eliminate losses completely', 'To increase leverage automatically', 'To ignore trend structure'], correctIdx: 0 },
    { slug: 'position-sizing-drawdown-journal', title: 'Risk & Drawdown Math Quiz', q: 'If a portfolio suffers a 50% drawdown, what percentage gain is required just to return to breakeven?', opts: ['100%', '50%', '25%', '75%'], correctIdx: 0 },
    { slug: 'reading-financial-statements-free', title: 'Financial Statements Quick Check', q: 'Which statement best verifies whether reported net profits are actually turning into cash?', opts: ['Cash Flow Statement (CFO)', 'Marketing slide deck', 'Intraday candlestick chart', 'Media headline summary'], correctIdx: 0 },
    { slug: 'futures-contracts-margin-basics', title: 'Futures & Margin Quiz', q: 'When assessing risk on an index futures trade, you should calculate exposure from:', opts: ['Full notional contract value (Price × Lot Size)', 'Only the broker margin blocked', 'Brokerage charges alone', 'Zero risk because of clearinghouse'], correctIdx: 0 },
    { slug: 'options-foundations-payoff-curves', title: 'Options Payoff Basics Quiz', q: 'What is the maximum possible loss for a standard long call option held to expiry?', opts: ['The option premium paid', 'Unlimited loss', 'Full notional lot value', 'Zero under all outcomes'], correctIdx: 0 },
    { slug: 'order-types-settlement-primer', title: 'Order Plumbing Quick Check', q: 'A limit buy order guarantees:', opts: ['Fill price at or better than your limit, not execution', 'Immediate execution at any price', 'Zero transaction taxes', 'Guaranteed profit on exit'], correctIdx: 0 },
  ];

  for (const qd of quizDefs) {
    const quiz = await prisma.quiz.create({
      data: {
        courseId: courseMap[qd.slug].id,
        title: qd.title,
        description: `Quick conceptual checkpoint for ${courseMap[qd.slug].title}.`,
        timeLimitSec: 600,
        passMarkPct: 60,
        maxAttempts: 3,
      },
    });
    const question = await prisma.quizQuestion.create({
      data: {
        quizId: quiz.id,
        type: 'MULTIPLE_CHOICE',
        prompt: qd.q,
        marks: 10,
        sortOrder: 1,
        explanation: 'Focus on risk definitions and settlement mechanics before sizing any paper trade.',
      },
    });
    for (let i = 0; i < qd.opts.length; i += 1) {
      await prisma.quizOption.create({
        data: {
          questionId: question.id,
          label: qd.opts[i],
          isCorrect: i === qd.correctIdx,
          sortOrder: i + 1,
        },
      });
    }
  }

  // 8 Compliant 30-day+ Practice Lab Chart Exercises (one per Learning Path)
  const exDefs = [
    { slug: 'ex-equity-opening-structure', courseSlug: 'practical-equity-trading', title: 'NSE Opening Support & Resistance Band', prompt: 'Identify the primary horizontal support and resistance zone on this 30-day+ historical INFOSYS-style daily series.', type: 'SUPPORT_RESISTANCE', symbol: 'NSE:INFY', end: '2026-10-29', start: 1745, vol: 26, drift: 0.08, seed: 11, sol: { expectedSupport: 1735, expectedResistance: 1845, tolerancePct: 3, explanation: 'Respect the repeated demand reactions near the lower range and supply rejections overhead.' }, isPublicDemo: true },
    { slug: 'ex-ta-breakout-trend', courseSlug: 'reading-nse-candlesticks-free', title: 'Higher-Low Trend Structure Read', prompt: 'Inspect the 30-day+ daily structure and select the most accurate market regime description.', type: 'TREND_IDENTIFICATION', symbol: 'NSE:TCS', end: '2026-10-28', start: 3820, vol: 52, drift: 0.12, seed: 22, sol: { options: ['Constructive higher-low uptrend holding above support', 'Steep distribution breakdown below base', 'Tight horizontal range with zero directional bias'], correctOption: 'Constructive higher-low uptrend holding above support', explanation: 'Pullbacks hold above prior reaction lows while closes push progressively higher.' }, isPublicDemo: true },
    { slug: 'ex-swing-stop-placement', courseSlug: 'swing-structure-volume-action', title: 'ATR Swing Stop-Loss Placement', prompt: 'Place a disciplined long entry invalidation stop and profit target targeting at least 1:1.5 risk-reward.', type: 'STOP_TARGET_PLACEMENT', symbol: 'NSE:HDFCBANK', end: '2026-10-27', start: 1620, vol: 24, drift: 0.06, seed: 33, sol: { expectedDirection: 'LONG', expectedStopMin: 1580, expectedStopMax: 1640, minRiskReward: 1.5, explanation: 'Anchor stops just beneath structural swing lows rather than tight noise ticks.' }, isPublicDemo: true },
    { slug: 'ex-risk-simulated-plan', courseSlug: 'position-sizing-drawdown-journal', title: '1% Risk Simulated Trade Plan', prompt: 'Build a complete simulated long trade plan respecting stop invalidation and minimum 1:1.5 reward-to-risk.', type: 'SIMULATED_TRADE', symbol: 'NSE:ICICIBANK', end: '2026-10-24', start: 1210, vol: 18, drift: 0.09, seed: 44, sol: { expectedDirection: 'LONG', expectedStopMin: 1180, expectedStopMax: 1230, minRiskReward: 1.5, explanation: 'Always fix stop-loss distance first, then compute quantity from your 1% risk budget.' }, isPublicDemo: false },
    { slug: 'ex-fundamental-post-results', courseSlug: 'equity-valuation-and-ratio-lab', title: 'Post-Earnings Gap Consolidation Zone', prompt: 'Mark the key post-results support shelf and upper supply boundary on this delayed series.', type: 'SUPPORT_RESISTANCE', symbol: 'NSE:ITC', end: '2026-10-22', start: 465, vol: 8, drift: 0.05, seed: 55, sol: { expectedSupport: 458, expectedResistance: 492, tolerancePct: 3, explanation: 'Post-earnings ranges establish clear institutional acceptance boundaries.' }, isPublicDemo: false },
    { slug: 'ex-futures-basis-trend', courseSlug: 'futures-contracts-margin-basics', title: 'Index Futures Trend Continuation Drill', prompt: 'Evaluate the historical Nifty futures continuous series and identify the dominant trend.', type: 'TREND_IDENTIFICATION', symbol: 'NSE:NIFTYFUT', end: '2026-10-21', start: 24100, vol: 220, drift: 0.07, seed: 66, sol: { options: ['Orderly ascending trend with controlled pullbacks', 'Panic capitulation sell-off', 'No clear swing lows or highs'], correctOption: 'Orderly ascending trend with controlled pullbacks', explanation: 'Even with high notional size, futures trend reads rely on the same swing structure.' }, isPublicDemo: false },
    { slug: 'ex-options-range-boundaries', courseSlug: 'options-foundations-payoff-curves', title: 'Range Boundaries for Payoff Planning', prompt: 'Identify the upper and lower historical range boundaries suitable for studying a capped-risk spread.', type: 'SUPPORT_RESISTANCE', symbol: 'NSE:BANKNIFTY', end: '2026-10-20', start: 51200, vol: 410, drift: 0.02, seed: 77, sol: { expectedSupport: 50600, expectedResistance: 52300, tolerancePct: 3, explanation: 'Defining realistic wing strikes starts from historical range volatility, not guesses.' }, isPublicDemo: false },
    { slug: 'ex-concepts-circuit-retest', courseSlug: 'order-types-settlement-primer', title: 'Gap Open Liquidity & Trigger Review', prompt: 'Assess how a gap open impacts limit vs stop-market orders on this historical NSE series.', type: 'ENTRY_EXIT_REASONING', symbol: 'NSE:SBIN', end: '2026-10-18', start: 780, vol: 14, drift: 0.05, seed: 88, sol: { options: ['Limit orders cap fill price risk during volatile opens', 'Market orders guarantee zero slippage on gap opens', 'Orders execute before market pre-open completes'], correctOption: 'Limit orders cap fill price risk during volatile opens', explanation: 'Use limit pricing during opening volatility to avoid unexpected slippage fills.' }, isPublicDemo: false },
  ];

  for (const ex of exDefs) {
    const endDate = new Date(`${ex.end}T00:00:00Z`);
    if (!isHistoricalDataCompliant(endDate)) {
      throw new Error(`Exercise ${ex.slug} violates 30-day historical compliance!`);
    }
    await prisma.exercise.create({
      data: {
        courseId: courseMap[ex.courseSlug].id,
        slug: ex.slug,
        title: ex.title,
        prompt: ex.prompt,
        type: ex.type,
        symbol: ex.symbol,
        exchange: 'NSE',
        timeframe: '1D',
        candleEndAt: endDate,
        candlesJson: buildCandleSeries({
          startPrice: ex.start,
          volatility: ex.vol,
          drift: ex.drift,
          endDateStr: ex.end,
          seed: ex.seed,
        }),
        solutionJson: ex.sol,
        isPublicDemo: ex.isPublicDemo,
      },
    });
  }

  console.log('7/8 Seeding journal entries, reviews, discussions, mentorship, certificates & notifications...');
  // Trading Journal (mix of 30d+ shared & <30d private)
  const journalDefs = [
    { user: studentKavya, symbol: 'INFY', days: 48, style: 'SWING', dir: 'LONG', entry: 1765, sl: 1732, tgt: 1840, exit: 1832, qty: 15, setup: 'Breakout Retest', reason: 'Clean hold above 4-week supply shelf with expanding volume.', lesson: 'Honoured planned exit smoothly instead of moving target.', shared: true },
    { user: studentKavya, symbol: 'HDFCBANK', days: 42, style: 'DELIVERY', dir: 'LONG', entry: 1615, sl: 1575, tgt: 1710, exit: 1578, qty: 12, setup: 'Higher Low Pullback', reason: 'Retest of weekly demand band.', lesson: 'Valid process stop-out; gap down absorbed within 1% risk cap.', shared: true },
    { user: studentSneha, symbol: 'TCS', days: 55, style: 'SWING', dir: 'LONG', entry: 3860, sl: 3790, tgt: 4020, exit: 4005, qty: 6, setup: 'Volatility Contraction', reason: 'Three tight sessions below round level.', lesson: 'Patience before entry cut adverse excursion cleanly.', shared: true },
    { user: studentAarav, symbol: 'ITC', days: 38, style: 'DELIVERY', dir: 'LONG', entry: 468, sl: 452, tgt: 505, exit: 492, qty: 40, setup: 'Range Support', reason: 'Strong cash flow conversion and clean base.', lesson: 'Scaled half at 1.5R to lock calm psychology.', shared: true },
    { user: studentKavya, symbol: 'ICICIBANK', days: 12, style: 'SWING', dir: 'LONG', entry: 1228, sl: 1198, tgt: 1295, exit: null, qty: 18, setup: 'Weekly Trend Continuation', reason: 'Relative strength leader holding prior week close.', lesson: null, shared: false },
  ];

  for (const j of journalDefs) {
    const risk = Math.abs(j.entry - j.sl);
    const rr = risk > 0 ? Number((Math.abs(j.tgt - j.entry) / risk).toFixed(2)) : 1;
    await prisma.journalEntry.create({
      data: {
        userId: j.user.id,
        symbol: j.symbol,
        exchange: 'NSE',
        tradeDate: daysAgoDate(j.days),
        style: j.style,
        direction: j.dir,
        entryPrice: j.entry,
        stopLoss: j.sl,
        targetPrice: j.tgt,
        exitPrice: j.exit,
        quantity: j.qty,
        plannedRiskReward: rr,
        setupName: j.setup,
        entryReason: j.reason,
        lessonsLearned: j.lesson,
        isSharedWithEducator: j.shared,
      },
    });
  }

  // Verified Course Reviews + live rollup sync
  const reviewDefs = [
    { slug: 'practical-equity-trading', user: studentKavya, rating: 5, comment: 'Clear, grounded curriculum with zero hype. The 1% position-sizing module alone transformed my study habits.' },
    { slug: 'practical-equity-trading', user: studentAarav, rating: 5, comment: 'Best structured intro to NSE execution mechanics and journaling.' },
    { slug: 'reading-nse-candlesticks-free', user: studentKavya, rating: 5, comment: 'Finally understand candle closes without memorising 40 pattern names.' },
    { slug: 'multi-timeframe-price-action-lab', user: studentSneha, rating: 5, comment: 'Top-down weekly alignment stopped me from chasing late daily breakouts.' },
    { slug: 'swing-structure-volume-action', user: studentSneha, rating: 4, comment: 'Solid ATR stop-placement framework and calm weekend review checklist.' },
    { slug: 'equity-valuation-and-ratio-lab', user: studentAarav, rating: 5, comment: 'Plain-English DuPont and CFO/PAT breakdowns tailored to Indian annual reports.' },
    { slug: 'options-foundations-payoff-curves', user: studentKabir, rating: 5, comment: 'Visual payoff sketches made calls, puts, and time decay click immediately.' },
  ];

  const ratingStats = {};
  for (const r of reviewDefs) {
    await prisma.review.create({
      data: { courseId: courseMap[r.slug].id, userId: r.user.id, rating: r.rating, comment: r.comment, isVerified: true },
    });
    if (!ratingStats[r.slug]) ratingStats[r.slug] = [];
    ratingStats[r.slug].push(r.rating);
  }
  for (const [slug, scores] of Object.entries(ratingStats)) {
    const avg = Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2));
    await prisma.course.update({
      where: { id: courseMap[slug].id },
      data: { ratingAvg: avg, ratingCount: scores.length },
    });
  }

  // Course Q&A Discussions
  const disc1 = await prisma.discussion.create({
    data: {
      courseId: courseMap['practical-equity-trading'].id,
      authorId: studentKavya.id,
      title: 'Using SL-Limit vs SL-Market on gap-prone swing setups?',
      body: 'When studying historical NSE swing entries, what buffer width between trigger and limit price prevents missed fills without chasing?',
      isResolved: true,
    },
  });
  await prisma.discussionReply.create({
    data: {
      discussionId: disc1.id,
      authorId: adminUser.id,
      body: 'Use a modest 0.25–0.5% buffer on liquid Nifty 100 names, and always accept missing a runaway gap rather than lifting your stop risk.',
      isAcceptedAnswer: true,
    },
  });

  const disc2 = await prisma.discussion.create({
    data: {
      courseId: courseMap['equity-valuation-and-ratio-lab'].id,
      authorId: studentAarav.id,
      title: 'Should we compare P/B instead of P/E for Indian NBFCs?',
      body: 'Looking at historical financials, bank earnings fluctuate sharply with provisioning cycles.',
      isResolved: false,
    },
  });
  await prisma.discussionReply.create({
    data: {
      discussionId: disc2.id,
      authorId: vikram.id,
      body: 'Yes — pair P/B with sustainable ROE and asset quality (GNPA/NNPA) because raw material for lenders is capital itself.',
    },
  });

  // Mentorship Slots & Bookings
  const slot1 = await prisma.mentorshipSlot.create({
    data: {
      educatorId: adminUser.id,
      title: '1:1 Journal & Stop-Loss Placement Review',
      mode: 'ONE_TO_ONE',
      startsAt: daysFromNow(4, 19, 0),
      durationMin: 45,
      capacity: 1,
      feeInr: 0,
      meetingUrl: 'https://meet.google.com/pd-mentor-rohan',
      notes: 'Bring 2 completed 30-day+ journal entries for execution feedback.',
    },
  });
  await prisma.mentorshipSlot.create({
    data: {
      educatorId: meera.id,
      title: 'Small-Group Swing Chart Clinic (Max 8)',
      mode: 'GROUP',
      startsAt: daysFromNow(7, 20, 0),
      durationMin: 60,
      capacity: 8,
      feeInr: 499,
      meetingUrl: 'https://meet.google.com/pd-mentor-meera',
      notes: 'Historical Nifty 200 weekly base teardown.',
    },
  });
  await prisma.mentorshipSlot.create({
    data: {
      educatorId: vikram.id,
      title: '1:1 Annual Report & Cash Flow Audit',
      mode: 'ONE_TO_ONE',
      startsAt: daysFromNow(9, 18, 30),
      durationMin: 45,
      capacity: 1,
      feeInr: 799,
      meetingUrl: 'https://meet.google.com/pd-mentor-vikram',
      notes: 'Pick one NSE company annual report to dissect together.',
    },
  });
  await prisma.mentorshipSlot.create({
    data: {
      educatorId: priya.id,
      title: 'Options Payoff & Greeks Q&A Clinic',
      mode: 'GROUP',
      startsAt: daysFromNow(11, 19, 30),
      durationMin: 60,
      capacity: 10,
      feeInr: 599,
      meetingUrl: 'https://zoom.us/j/98412007788',
      notes: 'Educational breakdown of vertical spreads & IV sensitivity.',
    },
  });

  await prisma.mentorshipBooking.create({
    data: {
      slotId: slot1.id,
      studentId: studentKavya.id,
      goalNote: 'Review ATR stop-loss widths on my October swing study logs.',
      learningPlanText: 'Complete Module 3 of Practical Equity Trading and log 3 more 30d+ setups before next check-in.',
      status: 'BOOKED',
    },
  });

  // Certificates
  await prisma.certificate.create({
    data: {
      userId: studentKavya.id,
      courseId: courseMap['reading-nse-candlesticks-free'].id,
      certificateCode: 'PD-CERT-TA-2026-001',
      type: 'BASIC',
      studentName: 'Kavya Nair',
      courseTitle: courseMap['reading-nse-candlesticks-free'].title,
      educatorName: 'Meera Kulkarni',
      disclaimerText: 'Completion record (non-professional). Not a SEBI or regulatory qualification.',
    },
  });
  await prisma.certificate.create({
    data: {
      userId: studentSneha.id,
      courseId: courseMap['swing-structure-volume-action'].id,
      certificateCode: 'PD-CERT-SWG-2026-002',
      type: 'BASIC',
      studentName: 'Sneha Verma',
      courseTitle: courseMap['swing-structure-volume-action'].title,
      educatorName: 'Meera Kulkarni',
      disclaimerText: 'Completion record (non-professional). Not a SEBI or regulatory qualification.',
    },
  });

  // Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: studentKavya.id,
        type: 'ASSIGNMENT_GRADED',
        title: '5×20 rubric feedback published (86/100)',
        body: 'Rohan Deshmukh published margin notes on your Capstone Trade Plan.',
        linkPath: '/learn/practical-equity-trading?tab=assignments',
      },
      {
        userId: studentKavya.id,
        type: 'LIVE_CLASS_REMINDER',
        title: 'Upcoming live clinic: Order Execution & Slippage',
        body: 'PET-DEC26 meets in 3 days at 20:00 IST on Google Meet.',
        linkPath: '/learn/practical-equity-trading?tab=live',
      },
      {
        userId: adminUser.id,
        type: 'COURSE_QUALITY_REVIEW',
        title: 'All 8 Learning Paths published (16 courses live)',
        body: 'Curriculum refresh complete. Review and manage programmes inside Practice Desk Studio.',
        linkPath: `/courses/${courseMap['practical-equity-trading'].id}`,
      },
      {
        userId: adminUser.id,
        type: 'ASSIGNMENT_SUBMITTED',
        title: '2 assignment submissions awaiting grading',
        body: 'New submissions from Sneha Verma and Aarav Mehta are ready in the grading queue.',
        linkPath: '/my-learning',
      },
    ],
  });

  console.log('8/8 Updating CMS page:programmes config across all 8 Learning Paths...');
  const programmesPageConfig = {
    heroBadge: 'PRACTICE DESK CATALOG',
    heroMeta: '8 Learning Paths · 16 Quality-Reviewed Courses',
    heroTitle: 'Structured Indian Market Programmes',
    heroLead:
      'Progress smoothly from NSE/BSE foundations and candlestick charts to fundamental valuation, futures hedging, and defined-risk options spreads — all built on 30-day+ historical data.',
    heroCtaLabel: 'Filter & browse courses',
    heroRefundNote: '7-day transparent refund eligibility',
    heroCardEyebrow: 'STUDY DESK STANDARD · 30D+ COMPLIANT',
    heroCardTitle: 'Learn · Practise · Review · Improve',
    heroCardBody:
      'Every course passes Quality review before publishing. Free starter primers help you build foundations with zero payment.',
    heroCardCtaLabel: 'Inspect Practical Equity Trading',
    featuredCourseSlug: 'practical-equity-trading',
    stepsHeading: 'What every learning path builds',
    steps: [
      { tag: 'STAGE 01 · CONCEPTS', title: 'Clear Market Foundations', description: 'Short focused modules explaining Indian market mechanics, filings, and chart context without jargon.', ctaLabel: 'Explore courses' },
      { tag: 'STAGE 02 · DRILLS', title: '30-Day+ Chart Exercises', description: 'Practise support zones, trend reads, and risk sizing on delayed NSE historical series.', ctaLabel: 'Explore courses' },
      { tag: 'STAGE 03 · FEEDBACK', title: '5×20 Rubric & Journal', description: 'Receive structured mentor scores across trend, setup, entry, risk, and exit discipline.', ctaLabel: 'Explore courses' },
    ],
    topicsHeading: 'Jump straight to a learning path',
    quickTopics: [
      { label: 'Equity Foundations', meta: 'PATH 01 · NSE & BSE', filterType: 'category', filterValue: 'equity-foundations' },
      { label: 'Technical Analysis', meta: 'PATH 02 · Charts & Zones', filterType: 'category', filterValue: 'technical-analysis' },
      { label: 'Swing & Delivery', meta: 'PATH 03 · Positional', filterType: 'category', filterValue: 'swing-and-delivery' },
      { label: 'Risk & Psychology', meta: 'PATH 04 · 1% Sizing', filterType: 'category', filterValue: 'risk-and-psychology' },
      { label: 'Fundamental Analysis', meta: 'PATH 05 · Statements', filterType: 'category', filterValue: 'fundamental-analysis' },
      { label: 'Futures & Derivatives', meta: 'PATH 06 · Margins', filterType: 'category', filterValue: 'futures-and-derivatives' },
      { label: 'Options Trading', meta: 'PATH 07 · Greeks', filterType: 'category', filterValue: 'options-trading' },
      { label: 'Market Concepts Lab', meta: 'PATH 08 · Plumbing', filterType: 'category', filterValue: 'market-concepts-lab' },
    ],
    catalogHeading: 'All published courses',
    catalogSubheading: 'Narrow courses by learning path, style, level, format, or price ceiling.',
    certHeading: 'Verified completion records',
    certBody:
      'Issued once lessons, pass marks, and practical drills are cleared — with a public verification link and a clear non-professional notice.',
    certCtaLabel: 'Create 18+ student account',
    certCardBrand: 'Practice Desk',
    certCardBadge: 'Public Verification ID',
    certCardTitle: 'Practical Equity Trading',
    certCardMeta: '4 structured modules · 5×20 rubric evaluation · 30-day+ NSE chart drills',
    certCardDisclaimer: 'SPECIMEN · Not a professional or SEBI qualification',
    faqHeading: 'Frequently asked questions',
    faqs: [
      { q: 'Who are Practice Desk programmes designed for?', a: 'Indian retail market learners aged 18+ seeking structured equity education, historical chart drills, and repeatable risk management instead of stock tips.' },
      { q: 'Why are all market examples at least 30 days old?', a: 'All NSE and BSE charts are delayed by 30+ days strictly for study. Practice Desk never offers live market tips, predictions, or real order execution.' },
      { q: 'Can I preview lessons before enrolling?', a: 'Yes. Free starter courses and marked preview lessons help you evaluate teaching quality before paying.' },
      { q: 'Are completion certificates professional qualifications?', a: 'No. Certificates document finished lessons, quizzes, and 5×20 rubric evaluations with a public verification ID and explicitly state they are not professional qualifications.' },
    ],
  };

  await prisma.platformSetting.upsert({
    where: { key: 'page:programmes' },
    update: { valueJson: programmesPageConfig },
    create: { key: 'page:programmes', valueJson: programmesPageConfig },
  });

  console.log('\n=== FRESH RESEED COMPLETE ===');
  const counts = await Promise.all([
    prisma.category.count({ where: { deletedAt: null } }),
    prisma.course.count({ where: { deletedAt: null } }),
    prisma.module.count({ where: { deletedAt: null } }),
    prisma.lesson.count({ where: { deletedAt: null } }),
    prisma.courseBatch.count(),
    prisma.liveSession.count(),
    prisma.quiz.count(),
    prisma.assignment.count(),
    prisma.exercise.count(),
    prisma.educatorProfile.count({ where: { verificationStatus: 'VERIFIED' } }),
    prisma.user.count(),
  ]);
  console.log({
    paths: counts[0],
    courses: counts[1],
    modules: counts[2],
    lessons: counts[3],
    batches: counts[4],
    liveSessions: counts[5],
    quizzes: counts[6],
    assignments: counts[7],
    practiceDrills: counts[8],
    verifiedMentors: counts[9],
    users: counts[10],
  });
}

main()
  .catch((err) => {
    console.error('Reseed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
