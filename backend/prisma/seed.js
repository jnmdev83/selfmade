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

const SAMPLE_HISTORICAL_CANDLES = [
  { time: '2026-09-25', open: 1748.0, high: 1762.5, low: 1740.0, close: 1756.0, volume: 4210000 },
  { time: '2026-09-28', open: 1757.0, high: 1771.0, low: 1750.5, close: 1766.0, volume: 3980000 },
  { time: '2026-09-29', open: 1766.5, high: 1775.0, low: 1752.0, close: 1758.0, volume: 3640000 },
  { time: '2026-09-30', open: 1759.0, high: 1764.0, low: 1742.0, close: 1746.5, volume: 4120000 },
  { time: '2026-10-01', open: 1745.0, high: 1758.0, low: 1739.0, close: 1754.0, volume: 3890000 },
  { time: '2026-10-05', open: 1755.0, high: 1779.0, low: 1753.0, close: 1774.5, volume: 5140000 },
  { time: '2026-10-06', open: 1775.0, high: 1794.0, low: 1771.0, close: 1789.0, volume: 5490000 },
  { time: '2026-10-07', open: 1790.0, high: 1798.5, low: 1778.0, close: 1782.0, volume: 4050000 },
  { time: '2026-10-08', open: 1783.0, high: 1791.0, low: 1768.5, close: 1772.0, volume: 3520000 },
  { time: '2026-10-09', open: 1773.0, high: 1786.0, low: 1766.0, close: 1781.5, volume: 3410000 },
  { time: '2026-10-12', open: 1782.0, high: 1812.0, low: 1780.0, close: 1808.0, volume: 6320000 },
  { time: '2026-10-13', open: 1809.0, high: 1824.0, low: 1801.0, close: 1819.5, volume: 5810000 },
  { time: '2026-10-14', open: 1820.0, high: 1828.0, low: 1806.0, close: 1811.0, volume: 3940000 },
  { time: '2026-10-15', open: 1810.0, high: 1816.0, low: 1794.0, close: 1798.5, volume: 3720000 },
  { time: '2026-10-16', open: 1799.0, high: 1808.0, low: 1788.0, close: 1794.0, volume: 3350000 },
  { time: '2026-10-19', open: 1795.0, high: 1815.0, low: 1791.0, close: 1812.0, volume: 4480000 },
  { time: '2026-10-20', open: 1813.0, high: 1836.0, low: 1810.0, close: 1831.5, volume: 5910000 },
  { time: '2026-10-21', open: 1832.0, high: 1844.0, low: 1823.0, close: 1839.0, volume: 5120000 },
  { time: '2026-10-22', open: 1838.0, high: 1849.0, low: 1826.0, close: 1830.0, volume: 4290000 },
  { time: '2026-10-23', open: 1831.0, high: 1842.0, low: 1821.0, close: 1837.5, volume: 3880000 },
  { time: '2026-10-26', open: 1838.0, high: 1858.0, low: 1835.0, close: 1854.0, volume: 6040000 },
  { time: '2026-10-27', open: 1855.0, high: 1867.0, low: 1846.0, close: 1861.5, volume: 5340000 },
  { time: '2026-10-28', open: 1860.0, high: 1869.0, low: 1848.0, close: 1852.0, volume: 4180000 },
  { time: '2026-10-29', open: 1853.0, high: 1874.0, low: 1850.0, close: 1871.0, volume: 5670000 },
];

async function main() {
  const roles = [
    { code: 'STUDENT', name: 'Student', description: 'Enrols, learns, practises, and journals.' },
    { code: 'EDUCATOR', name: 'Educator', description: 'Verified instructor who teaches and grades.' },
    {
      code: 'QUALITY_MANAGER',
      name: 'Quality Manager',
      description: 'Audits educator applications, courses, and grading quality.',
    },
    { code: 'ADMIN', name: 'Admin', description: 'Full platform governance and financial controls.' },
  ];

  const roleMap = {};
  for (const r of roles) {
    const saved = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description },
      create: r,
    });
    roleMap[r.code] = saved.id;
  }

  const settings = [
    {
      key: 'platform_fee_pct',
      valueJson: { value: 20 },
      description: 'Default platform revenue share percentage before GST/TDS.',
    },
    {
      key: 'gst_pct',
      valueJson: { value: 18 },
      description: 'Configurable GST rate (to be confirmed by a chartered accountant).',
    },
    {
      key: 'tds_pct',
      valueJson: { value: 10 },
      description: 'Configurable TDS rate on educator payouts (to be confirmed by a CA).',
    },
  ];

  for (const s of settings) {
    await prisma.platformSetting.upsert({
      where: { key: s.key },
      update: { description: s.description },
      create: s,
    });
  }

  const devPasswordHash = await hashPassword('DeskPass123!');

  async function ensureUser({ email, fullName, city, state, dob, roleCodes }) {
    const user = await prisma.user.upsert({
      where: { email },
      update: { emailVerifiedAt: new Date(), status: 'ACTIVE', deletedAt: null },
      create: {
        email,
        passwordHash: devPasswordHash,
        dateOfBirth: new Date(dob),
        emailVerifiedAt: new Date(),
        status: 'ACTIVE',
        profile: {
          create: {
            fullName,
            city,
            state,
            preferredLanguage: 'English',
          },
        },
        notificationPreference: { create: {} },
        consentRecords: {
          createMany: {
            data: [
              { purpose: 'DPDP_PRIVACY_POLICY', policyVersion: '2026-12' },
              { purpose: 'EDUCATIONAL_RISK_DISCLAIMER', policyVersion: '2026-12' },
            ],
          },
        },
      },
    });

    for (const code of roleCodes) {
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: roleMap[code] } },
        update: {},
        create: { userId: user.id, roleId: roleMap[code] },
      });
    }

    return user;
  }

  const adminUser = await ensureUser({
    email: 'admin@practicedesk.in',
    fullName: 'Rohan Deshmukh',
    city: 'Mumbai',
    state: 'Maharashtra',
    dob: '1988-04-12',
    roleCodes: ['ADMIN', 'QUALITY_MANAGER', 'EDUCATOR', 'STUDENT'],
  });

  await prisma.educatorProfile.upsert({
    where: { userId: adminUser.id },
    update: {},
    create: {
      userId: adminUser.id,
      headline: 'Official curriculum lead — NSE/BSE market structure & risk discipline',
      biography:
        'Curriculum director at Practice Desk focused on structured Indian cash-market education, position sizing, and trade review.',
      tradingExperienceYears: 14,
      teachingExperience: 'Authored Practice Desk official foundational programmes.',
      specialisations: ['Delivery', 'Swing', 'Risk management'],
      methodSummary:
        'Rule-based trade planning on 30-day+ historical charts, explicit stop-loss invalidation, and post-trade journaling.',
      certifications: ['NISM Series VIII Equity Derivatives'],
      sebiRegistered: false,
      languages: ['English', 'Hindi'],
      verificationStatus: 'VERIFIED',
      verifiedAt: new Date(),
      ratingAvg: 4.9,
      ratingCount: 64,
    },
  });

  await ensureUser({
    email: 'quality@practicedesk.in',
    fullName: 'Ananya Iyer',
    city: 'Bengaluru',
    state: 'Karnataka',
    dob: '1991-09-20',
    roleCodes: ['QUALITY_MANAGER', 'STUDENT'],
  });

  const meera = await ensureUser({
    email: 'meera.kulkarni@practicedesk.in',
    fullName: 'Meera Kulkarni',
    city: 'Pune',
    state: 'Maharashtra',
    dob: '1986-02-14',
    roleCodes: ['EDUCATOR', 'STUDENT'],
  });

  await prisma.educatorProfile.upsert({
    where: { userId: meera.id },
    update: {},
    create: {
      userId: meera.id,
      headline: 'Price action, volume structure, and position sizing for Indian equities',
      biography:
        'Twelve years studying NSE cash-market delivery and swing setups, focused on risk-first trade planning and post-trade journaling.',
      tradingExperienceYears: 12,
      teachingExperience: 'Led structured equity workshops for 1,400+ retail learners since 2019.',
      specialisations: ['Delivery', 'Swing', 'Risk management'],
      methodSummary:
        'Weekly top-down sector filtering, daily candle structure, ATR-based invalidation stops, and strict 1% maximum risk per setup.',
      certifications: ['NISM Series VIII Equity Derivatives', 'NCFM Technical Analysis'],
      sebiRegistered: false,
      languages: ['English', 'Marathi', 'Hindi'],
      verificationStatus: 'VERIFIED',
      verifiedAt: new Date(),
      ratingAvg: 4.85,
      ratingCount: 42,
    },
  });

  const arjun = await ensureUser({
    email: 'arjun.mehta@practicedesk.in',
    fullName: 'Arjun Mehta',
    city: 'Ahmedabad',
    state: 'Gujarat',
    dob: '1990-07-08',
    roleCodes: ['STUDENT'],
  });

  await prisma.educatorProfile.upsert({
    where: { userId: arjun.id },
    update: {},
    create: {
      userId: arjun.id,
      headline: 'Multi-timeframe swing frameworks and trading psychology',
      biography:
        'Eight years trading NSE mid-cap swings with emphasis on rule-based checklists and avoiding overtrading.',
      tradingExperienceYears: 8,
      teachingExperience: 'Mentored study circles in Ahmedabad on journaling and drawdown control.',
      specialisations: ['Swing', 'Trading psychology'],
      methodSummary:
        'Uses 30-day+ historical case studies to walk through entry triggers, stop placement, and emotional discipline.',
      certifications: ['NISM Series XV Research Analyst'],
      sebiRegistered: false,
      languages: ['English', 'Gujarati', 'Hindi'],
      documentS3Keys: ['educator-docs/seed-sample/nism-certificate.pdf'],
      verificationStatus: 'PENDING',
    },
  });

  const studentUser = await ensureUser({
    email: 'student@practicedesk.in',
    fullName: 'Kavya Nair',
    city: 'Kochi',
    state: 'Kerala',
    dob: '1998-11-03',
    roleCodes: ['STUDENT'],
  });

  // Categories
  const categoryDefs = [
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

  const categoryMap = {};
  for (const cat of categoryDefs) {
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, sortOrder: cat.sortOrder },
      create: cat,
    });
    categoryMap[cat.slug] = saved.id;
  }

  // Default 5x20 grading rubric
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

  // Official Programme: Practical Equity Trading (8 modules per Section 8)
  let officialCourse = await prisma.course.findUnique({
    where: { slug: 'practical-equity-trading' },
  });

  if (!officialCourse) {
    officialCourse = await prisma.course.create({
      data: {
        slug: 'practical-equity-trading',
        title: 'Practical Equity Trading',
        subtitle:
          'Complete 8-module Indian equity programme covering NSE/BSE mechanics, technical analysis, strategies, risk management, and graded trade plans.',
        description:
          'Practice Desk’s flagship official programme. Built around Learn, Practise, Review, and Improve, you progress from demat and order types through candlesticks, indicators, position sizing, trading psychology, historical chart labs, and a graded final assessment.',
        objectives: [
          'Understand NSE and BSE settlement, participants, demat/trading accounts, and limit/SL order types.',
          'Read price, volume, candlestick structure, and multi-timeframe support and resistance.',
          'Apply moving averages, RSI, MACD, Supertrend, and backtesting discipline without curve-fitting.',
          'Size positions mathematically using stop-loss distance and maximum capital drawdown limits.',
          'Maintain an honest trading journal and complete a reviewed trading plan.',
        ],
        outcomes: [
          'Build a documented personal equity trading plan with fixed risk rules.',
          'Complete 6 historical chart exercises and 3 educator-reviewed assignments.',
          'Earn the Practical Equity Trading completion certificate (educational credential).',
        ],
        prerequisitesText: 'No prior market experience required. Must be 18+ years old.',
        refundPolicyText:
          'Full refund within 7 days of enrolment if fewer than 20% of lessons have been watched and no certificate has been issued.',
        categoryId: categoryMap['equity-foundations'],
        educatorId: adminUser.id,
        isOfficial: true,
        isFeatured: true,
        level: 'BEGINNER',
        style: 'DELIVERY',
        format: 'HYBRID',
        language: 'English',
        priceInr: 4999,
        accessPeriodDays: 365,
        estimatedHours: 28.0,
        status: 'PUBLISHED',
        ratingAvg: 4.88,
        ratingCount: 54,
        publishedAt: new Date(),
      },
    });

    const eightModules = [
      {
        title: '1. Stock markets',
        summary: 'NSE, BSE, shares, demat and trading accounts, participants, and order types.',
        lessons: [
          {
            title: 'How NSE, BSE, CDSL, and brokers connect',
            summary: 'Free preview lesson explaining Indian market infrastructure.',
            durationSec: 720,
            isFreePreview: true,
            provider: 'YOUTUBE',
            youtubeId: 'dQw4w9WgXcQ',
          },
          {
            title: 'Market, limit, SL, and SL-M order types',
            summary: 'How order types behave in liquid vs thin cash-market stocks.',
            durationSec: 840,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
        ],
      },
      {
        title: '2. Fundamentals of price action',
        summary: 'Price, volume, candlesticks, trends, support and resistance, and timeframes.',
        lessons: [
          {
            title: 'Reading candlestick anatomy and closing strength',
            summary: 'Interpreting wicks, bodies, and relative volume bars.',
            durationSec: 900,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
          {
            title: 'Multi-timeframe trends, support, and resistance',
            summary: 'Aligning weekly structure with daily execution levels.',
            durationSec: 960,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
        ],
      },
      {
        title: '3. Technical analysis',
        summary: 'Moving averages, RSI, MACD, Supertrend, volume confirmation, and chart patterns.',
        lessons: [
          {
            title: 'Moving averages, RSI, MACD, and Supertrend in context',
            summary: 'Using indicators as trend filters rather than standalone buy signals.',
            durationSec: 1080,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
          {
            title: 'Volume expansion and classic consolidation patterns',
            summary: 'Triangles, flags, and base breakouts on NSE equities.',
            durationSec: 980,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
        ],
      },
      {
        title: '4. Strategies',
        summary: 'Delivery, swing, and intraday frameworks, identification, and backtesting.',
        lessons: [
          {
            title: 'Choosing between delivery, swing, and intraday styles',
            summary: 'Matching timeframe to capital, fees, STT, and daily schedule.',
            durationSec: 860,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
          {
            title: 'Honest manual backtesting on 30-day+ historical charts',
            summary: 'Recording expectancy without hindsight bias.',
            durationSec: 1020,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
        ],
      },
      {
        title: '5. Risk management',
        summary: 'Position sizing, stop-loss placement, risk-reward, capital allocation, and maximum loss.',
        lessons: [
          {
            title: 'Calculating quantity from stop-loss distance',
            summary: 'The 1% risk-per-trade formula and portfolio heat caps.',
            durationSec: 920,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
          {
            title: 'Maximum daily and monthly drawdown circuit breakers',
            summary: 'Protecting capital during losing streaks.',
            durationSec: 780,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
        ],
      },
      {
        title: '6. Trading psychology',
        summary: 'Discipline, fear and greed, avoiding overtrading, written plans, and consistency.',
        lessons: [
          {
            title: 'Pre-market checklists and curbing impulsive entries',
            summary: 'Recognising revenge trading and FOMO before clicking.',
            durationSec: 810,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
        ],
      },
      {
        title: '7. Practical lab',
        summary: 'Chart reading, setup selection, simulated trades, journaling, and structured review.',
        lessons: [
          {
            title: 'Walking through a full journalled historical swing trade',
            summary: 'From setup thesis and invalidation stop to exit review.',
            durationSec: 1140,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
        ],
      },
      {
        title: '8. Final assessment',
        summary: 'Chart analysis, written trading plan, risk management test, and case study.',
        lessons: [
          {
            title: 'Preparing your final trading plan & case study submission',
            summary: 'How the 5x20 rubric is graded by your reviewer.',
            durationSec: 600,
            isFreePreview: false,
            provider: 'BACKBLAZE',
          },
        ],
      },
    ];

    for (let mIdx = 0; mIdx < eightModules.length; mIdx += 1) {
      const mDef = eightModules[mIdx];
      const mod = await prisma.module.create({
        data: {
          courseId: officialCourse.id,
          title: mDef.title,
          summary: mDef.summary,
          sortOrder: mIdx + 1,
        },
      });

      for (let lIdx = 0; lIdx < mDef.lessons.length; lIdx += 1) {
        const lDef = mDef.lessons[lIdx];
        const lesson = await prisma.lesson.create({
          data: {
            moduleId: mod.id,
            title: lDef.title,
            summary: lDef.summary,
            sortOrder: lIdx + 1,
            durationSec: lDef.durationSec,
            isFreePreview: lDef.isFreePreview,
            video: {
              create: {
                provider: lDef.provider,
                youtubeId: lDef.youtubeId || null,
                title: lDef.title,
                durationSec: lDef.durationSec,
                uploadStatus: 'READY',
                isPublished: true,
              },
            },
          },
        });
        void lesson;
      }
    }

    await prisma.assignment.create({
      data: {
        courseId: officialCourse.id,
        rubricId: defaultRubric.id,
        title: 'Assignment 1: Historical support, resistance & risk sizing plan',
        instructions:
          'Pick an NSE cash equity chart at least 30 days old, mark primary support/resistance, and compute quantity for a 1% risk budget.',
        format: 'CHART_ANALYSIS',
        maxMarks: 100,
      },
    });
  }

  // Second verified educator course (Intermediate Swing)
  const swingCourse = await prisma.course.upsert({
    where: { slug: 'swing-structure-volume-action' },
    update: {},
    create: {
      slug: 'swing-structure-volume-action',
      title: 'Swing Structure & Volume Price Action',
      subtitle: 'Multi-day NSE swing frameworks built on clean base breakouts and ATR risk stops.',
      description:
        'Taught by verified educator Meera Kulkarni. Learn to separate healthy institutional accumulation pullbacks from low-probability chop using historical NSE daily charts.',
      objectives: [
        'Identify high-volume expansion vs low-volume consolidation bases.',
        'Place invalidation stops outside normal ATR volatility noise.',
      ],
      outcomes: [
        'Complete 3 graded swing chart studies with Rani-pink educator margin notes.',
      ],
      prerequisitesText: 'Basic familiarity with candlesticks and NSE order types.',
      refundPolicyText: 'Full refund within 7 days before 20% completion.',
      categoryId: categoryMap['swing-and-delivery'],
      educatorId: meera.id,
      isOfficial: false,
      isFeatured: true,
      level: 'INTERMEDIATE',
      style: 'SWING',
      format: 'RECORDED',
      language: 'English',
      priceInr: 2499,
      accessPeriodDays: 180,
      estimatedHours: 11.5,
      status: 'PUBLISHED',
      ratingAvg: 4.82,
      ratingCount: 31,
      publishedAt: new Date(),
      modules: {
        create: [
          {
            title: '1. Trend context & volume dry-up',
            sortOrder: 1,
            lessons: {
              create: [
                {
                  title: 'Spotting accumulation bases on NSE mid-caps',
                  summary: 'Free preview lesson from Meera Kulkarni.',
                  sortOrder: 1,
                  durationSec: 690,
                  isFreePreview: true,
                  video: {
                    create: {
                      provider: 'YOUTUBE',
                      youtubeId: 'dQw4w9WgXcQ',
                      title: 'Spotting accumulation bases on NSE mid-caps',
                      durationSec: 690,
                      uploadStatus: 'READY',
                      isPublished: true,
                    },
                  },
                },
                {
                  title: 'ATR stop placement and partial scale-out rules',
                  summary: 'Protecting open swing positions against gap risk.',
                  sortOrder: 2,
                  durationSec: 940,
                  isFreePreview: false,
                  video: {
                    create: {
                      provider: 'BACKBLAZE',
                      title: 'ATR stop placement and partial scale-out rules',
                      durationSec: 940,
                      uploadStatus: 'READY',
                      isPublished: true,
                    },
                  },
                },
              ],
            },
          },
        ],
      },
    },
  });
  void swingCourse;

  // Third course: Free starter programme
  const freeCourse = await prisma.course.upsert({
    where: { slug: 'reading-nse-candlesticks-free' },
    update: {},
    create: {
      slug: 'reading-nse-candlesticks-free',
      title: 'Reading NSE Candlesticks & Support Zones',
      subtitle: 'Free starter workshop with YouTube lessons and a historical chart drill.',
      description:
        'A concise free introduction to reading price bars, support zones, and why every setup needs a pre-defined stop-loss before entry.',
      objectives: ['Read OHLC candles accurately.', 'Mark key swing highs and lows.'],
      outcomes: ['Ready to start Practical Equity Trading.'],
      prerequisitesText: 'None.',
      refundPolicyText: 'Free programme — no payment required.',
      categoryId: categoryMap['technical-analysis'],
      educatorId: meera.id,
      isOfficial: false,
      isFeatured: false,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'RECORDED',
      language: 'English',
      priceInr: 0,
      estimatedHours: 3.5,
      status: 'PUBLISHED',
      ratingAvg: 4.7,
      ratingCount: 19,
      publishedAt: new Date(),
      modules: {
        create: [
          {
            title: '1. OHLC candles & swing points',
            sortOrder: 1,
            lessons: {
              create: [
                {
                  title: 'Four numbers inside every candlestick',
                  summary: 'Free YouTube lesson.',
                  sortOrder: 1,
                  durationSec: 540,
                  isFreePreview: true,
                  video: {
                    create: {
                      provider: 'YOUTUBE',
                      youtubeId: 'dQw4w9WgXcQ',
                      title: 'Four numbers inside every candlestick',
                      durationSec: 540,
                      uploadStatus: 'READY',
                      isPublished: true,
                    },
                  },
                },
              ],
            },
          },
        ],
      },
    },
  });

  // Additional published programmes spanning all categories and trading styles
  const additionalCourseDefs = [
    {
      slug: 'intraday-risk-and-vwap-framework',
      title: 'Intraday Risk Caps & VWAP Execution',
      subtitle: 'Strict session loss limits, opening-range structure, and VWAP pullback discipline on NSE cash stocks.',
      description:
        'Designed for disciplined learners who want clear intraday rules without impulsive overtrading. Covers hard daily drawdown circuit-breakers, VWAP anchoring, and 30-day+ replay reviews.',
      objectives: [
        'Enforce a non-negotiable per-trade and daily maximum risk cap before market open.',
        'Read institutional VWAP acceptance vs opening-range rejection on NSE equities.',
      ],
      outcomes: [
        'Execute a 3-rule intraday session checklist with pre-defined stop invalidation.',
      ],
      prerequisitesText: 'Basic familiarity with candlesticks and limit/SL order types.',
      refundPolicyText: 'Full refund within 7 days before 20% completion.',
      categoryId: categoryMap['risk-and-psychology'],
      educatorId: meera.id,
      isOfficial: false,
      isFeatured: true,
      level: 'INTERMEDIATE',
      style: 'INTRADAY',
      format: 'HYBRID',
      language: 'English',
      priceInr: 3499,
      accessPeriodDays: 365,
      estimatedHours: 14.0,
      status: 'PUBLISHED',
      ratingAvg: 4.85,
      ratingCount: 24,
      modules: [
        {
          title: '1. Daily risk limits & pre-market prep',
          lessons: [
            {
              title: 'Setting a 1% trade cap and 2R daily circuit-breaker',
              summary: 'Free preview lesson on keeping single-session drawdowns small.',
              durationSec: 660,
              isFreePreview: true,
              provider: 'YOUTUBE',
              youtubeId: 'dQw4w9WgXcQ',
            },
            {
              title: 'NSE opening-range liquidity and spread awareness',
              summary: 'Avoiding wide morning spreads in the first 15 minutes.',
              durationSec: 840,
              isFreePreview: false,
              provider: 'BACKBLAZE',
            },
          ],
        },
        {
          title: '2. VWAP mean reversion & trend continuation',
          lessons: [
            {
              title: 'Anchored VWAP pullback entries on historical 5m charts',
              summary: 'Aligning 5-minute VWAP slope with higher-timeframe trend.',
              durationSec: 920,
              isFreePreview: false,
              provider: 'BACKBLAZE',
            },
          ],
        },
      ],
      assignment: {
        title: 'Intraday VWAP & Max-Loss Checklist Study',
        instructions:
          'Review a 30-day+ NSE 5-minute series, mark VWAP invalidation, and calculate share quantity for a 1% session risk budget.',
        format: 'CHART_ANALYSIS',
      },
    },
    {
      slug: 'position-sizing-drawdown-journal',
      title: 'Position Sizing, Drawdown Caps & Trade Journaling',
      subtitle: 'Mathematical capital preservation, R-multiple expectancy, and psychology audits.',
      description:
        'Most retail learners focus only on entries while ignoring sizing and post-trade review. Learn exact stop-distance position formulas, portfolio heat limits, and 30-day+ journal auditing.',
      objectives: [
        'Compute exact quantity from capital size, 1% risk budget, and invalidation distance.',
        'Diagnose tilt, FOMO entries, and revenge sizing using structured journal tags.',
      ],
      outcomes: [
        'Build a personal position-sizing calculator and weekly drawdown review routine.',
      ],
      prerequisitesText: 'Open to all learners 18+ years old.',
      refundPolicyText: 'Full refund within 7 days before 20% completion.',
      categoryId: categoryMap['risk-and-psychology'],
      educatorId: adminUser.id,
      isOfficial: false,
      isFeatured: true,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'RECORDED',
      language: 'English',
      priceInr: 1499,
      accessPeriodDays: 365,
      estimatedHours: 7.5,
      status: 'PUBLISHED',
      ratingAvg: 4.9,
      ratingCount: 41,
      modules: [
        {
          title: '1. Position sizing math & R-multiples',
          lessons: [
            {
              title: 'Why fixed 1% risk keeps drawdowns survivable',
              summary: 'Free preview lesson on equity-curve math and losing streaks.',
              durationSec: 600,
              isFreePreview: true,
              provider: 'YOUTUBE',
              youtubeId: 'dQw4w9WgXcQ',
            },
            {
              title: 'Measuring setups in R-multiples instead of rupee noise',
              summary: 'Comparing swing and delivery expectancy fairly.',
              durationSec: 780,
              isFreePreview: false,
              provider: 'BACKBLAZE',
            },
          ],
        },
        {
          title: '2. Post-trade journaling & behavioural review',
          lessons: [
            {
              title: 'Tagging rule breaks vs valid stop-outs',
              summary: 'Separating process quality from short-term outcome luck.',
              durationSec: 810,
              isFreePreview: false,
              provider: 'BACKBLAZE',
            },
          ],
        },
      ],
      assignment: {
        title: '1% Position Sizing & Expectancy Worksheet',
        instructions:
          'Submit a 10-setup historical R-multiple log showing stop distance, share sizing, and rule-adherence score.',
        format: 'WRITTEN',
      },
    },
    {
      slug: 'nse-delivery-portfolio-building',
      title: 'Long-Term NSE Cash Equity & Delivery Investing',
      subtitle: 'T+1 delivery mechanics, weekly accumulation bases, and sector rotation for positional holders.',
      description:
        'A calm, structured delivery framework built around weekly NSE charts, clean capital allocation across sectors, and multi-month trailing invalidation levels.',
      objectives: [
        'Navigate demat pledge, T+1 equity settlement, and STT/delivery charges cleanly.',
        'Spot stage-2 weekly breakout consolidations without chasing extended rallies.',
      ],
      outcomes: [
        'Assemble a balanced 5-sector delivery watchlist with predefined exit criteria.',
      ],
      prerequisitesText: 'No prior market experience required.',
      refundPolicyText: 'Full refund within 7 days before 20% completion.',
      categoryId: categoryMap['equity-foundations'],
      educatorId: adminUser.id,
      isOfficial: false,
      isFeatured: false,
      level: 'BEGINNER',
      style: 'DELIVERY',
      format: 'RECORDED',
      language: 'English',
      priceInr: 1999,
      accessPeriodDays: 365,
      estimatedHours: 9.0,
      status: 'PUBLISHED',
      ratingAvg: 4.78,
      ratingCount: 18,
      modules: [
        {
          title: '1. NSE/BSE delivery mechanics & cost structure',
          lessons: [
            {
              title: 'Demat custody, T+1 settlement, and brokerage charges',
              summary: 'Free preview covering delivery cost discipline.',
              durationSec: 570,
              isFreePreview: true,
              provider: 'YOUTUBE',
              youtubeId: 'dQw4w9WgXcQ',
            },
            {
              title: 'Weekly trend templates and trailing stop structure',
              summary: 'Managing multi-month cash equity holds objectively.',
              durationSec: 890,
              isFreePreview: false,
              provider: 'BACKBLAZE',
            },
          ],
        },
      ],
    },
    {
      slug: 'multi-timeframe-price-action-lab',
      title: 'Multi-Timeframe Breakout & Pullback Chart Lab',
      subtitle: 'Top-down Nifty 500 relative strength, weekly shelves, and false-breakout filtering.',
      description:
        'Advanced technical analysis lab focused on aligning monthly/weekly institutional shelves with crisp daily trigger candles on 30-day+ NSE series.',
      objectives: [
        'Rank sectors and stocks using relative strength against Nifty 50.',
        'Distinguish failed breakouts (bull/bear traps) from genuine volume expansion.',
      ],
      outcomes: [
        'Complete 3 mentor-graded multi-timeframe chart reviews.',
      ],
      prerequisitesText: 'Completion of Swing Structure or equivalent chart reading experience.',
      refundPolicyText: 'Full refund within 7 days before 20% completion.',
      categoryId: categoryMap['technical-analysis'],
      educatorId: meera.id,
      isOfficial: false,
      isFeatured: true,
      level: 'ADVANCED',
      style: 'SWING',
      format: 'HYBRID',
      language: 'English',
      priceInr: 3999,
      accessPeriodDays: 365,
      estimatedHours: 16.0,
      status: 'PUBLISHED',
      ratingAvg: 4.92,
      ratingCount: 15,
      modules: [
        {
          title: '1. Weekly-to-daily chart alignment',
          lessons: [
            {
              title: 'Reading overhead weekly supply vs daily base tightness',
              summary: 'Free preview from the Multi-Timeframe Chart Lab.',
              durationSec: 720,
              isFreePreview: true,
              provider: 'YOUTUBE',
              youtubeId: 'dQw4w9WgXcQ',
            },
            {
              title: 'Identifying spring reversals and false-breakout traps',
              summary: 'Avoiding illiquid spikes near major swing highs.',
              durationSec: 960,
              isFreePreview: false,
              provider: 'BACKBLAZE',
            },
          ],
        },
      ],
      assignment: {
        title: 'Multi-Timeframe Relative Strength Audit',
        instructions:
          'Compare one Nifty 50 stock weekly shelf with its daily entry zone on 30d+ historical data.',
        format: 'CHART_ANALYSIS',
      },
    },
    {
      slug: 'nifty-50-market-structure-primer',
      title: 'Nifty 50 Market Structure & Order Book Primer',
      subtitle: 'Free primer on index breadth, pre-open price discovery, and safe limit/SL orders.',
      description:
        'A concise free foundation guide explaining how Nifty 50 and Sensex breadth behave, how pre-open sessions match orders, and how to avoid slippage with limit orders.',
      objectives: [
        'Understand NSE 9:00–9:08 AM pre-open equilibrium price discovery.',
        'Choose between Limit, SL, and SL-M orders safely.',
      ],
      outcomes: [
        'Avoid common market-order slippage mistakes on NSE equities.',
      ],
      prerequisitesText: 'None — ideal first programme for beginners.',
      refundPolicyText: 'Free programme — no payment required.',
      categoryId: categoryMap['equity-foundations'],
      educatorId: meera.id,
      isOfficial: false,
      isFeatured: false,
      level: 'BEGINNER',
      style: 'INTRADAY',
      format: 'RECORDED',
      language: 'English',
      priceInr: 0,
      estimatedHours: 2.5,
      status: 'PUBLISHED',
      ratingAvg: 4.75,
      ratingCount: 29,
      modules: [
        {
          title: '1. NSE session flow & order types',
          lessons: [
            {
              title: 'Pre-open session mechanics and bid-ask liquidity',
              summary: 'Free YouTube foundation lesson.',
              durationSec: 510,
              isFreePreview: true,
              provider: 'YOUTUBE',
              youtubeId: 'dQw4w9WgXcQ',
            },
          ],
        },
      ],
    },
  ];

  for (const cDef of additionalCourseDefs) {
    const existing = await prisma.course.findUnique({ where: { slug: cDef.slug } });
    if (!existing) {
      const created = await prisma.course.create({
        data: {
          slug: cDef.slug,
          title: cDef.title,
          subtitle: cDef.subtitle,
          description: cDef.description,
          objectives: cDef.objectives,
          outcomes: cDef.outcomes,
          prerequisitesText: cDef.prerequisitesText,
          refundPolicyText: cDef.refundPolicyText,
          categoryId: cDef.categoryId,
          educatorId: cDef.educatorId,
          isOfficial: cDef.isOfficial,
          isFeatured: cDef.isFeatured,
          level: cDef.level,
          style: cDef.style,
          format: cDef.format,
          language: cDef.language,
          priceInr: cDef.priceInr,
          accessPeriodDays: cDef.accessPeriodDays || null,
          estimatedHours: cDef.estimatedHours,
          status: cDef.status,
          ratingAvg: cDef.ratingAvg,
          ratingCount: cDef.ratingCount,
          publishedAt: new Date(),
          modules: {
            create: cDef.modules.map((m, mIdx) => ({
              title: m.title,
              sortOrder: mIdx + 1,
              lessons: {
                create: m.lessons.map((l, lIdx) => ({
                  title: l.title,
                  summary: l.summary,
                  sortOrder: lIdx + 1,
                  durationSec: l.durationSec,
                  isFreePreview: l.isFreePreview,
                  video: {
                    create: {
                      provider: l.provider,
                      youtubeId: l.youtubeId || null,
                      title: l.title,
                      durationSec: l.durationSec,
                      uploadStatus: 'READY',
                      isPublished: true,
                    },
                  },
                })),
              },
            })),
          },
        },
      });

      if (cDef.assignment) {
        await prisma.assignment.create({
          data: {
            courseId: created.id,
            rubricId: defaultRubric.id,
            title: cDef.assignment.title,
            instructions: cDef.assignment.instructions,
            format: cDef.assignment.format,
            maxMarks: 100,
          },
        });
      }
    }
  }

  // Public 30-day+ historical chart exercise for the Homepage hero
  const candleEndAt = new Date('2026-10-29T00:00:00.000Z');
  if (!isHistoricalDataCompliant(candleEndAt)) {
    throw new Error('Seeded public chart exercise violates 30-day compliance rule!');
  }

  await prisma.exercise.upsert({
    where: { slug: 'home-nse-infy-structure' },
    update: {
      candleEndAt,
      candlesJson: SAMPLE_HISTORICAL_CANDLES,
      isPublicDemo: true,
    },
    create: {
      slug: 'home-nse-infy-structure',
      title: 'Identify trend structure & invalidation level (NSE:INFY)',
      prompt:
        'Study this historical daily chart from Sep–Oct 2026 (more than 30 days old). After the breakout above INR 1,798 and pullback to INR 1,794, what is the primary trend structure and where does logical stop-loss invalidation sit?',
      type: 'TREND_IDENTIFICATION',
      symbol: 'NSE:INFY',
      exchange: 'NSE',
      timeframe: '1D',
      candleEndAt,
      candlesJson: SAMPLE_HISTORICAL_CANDLES,
      solutionJson: {
        correctOption: 'uptrend_pullback_support_1788',
        options: [
          {
            id: 'uptrend_pullback_support_1788',
            label: 'Higher-high uptrend; invalidation below pullback swing low (INR 1,788)',
          },
          {
            id: 'downtrend_short_1871',
            label: 'Downtrend reversal; short immediately at INR 1,871 with no stop-loss',
          },
          {
            id: 'sideways_random_1740',
            label: 'Range-bound market; place stop-loss arbitrarily at INR 1,865',
          },
        ],
        explanation:
          'Between 25 Sep and 29 Oct 2026, NSE:INFY formed higher lows (1,739 → 1,766 → 1,788) and expanded on rising volume through 1,798. Placing invalidation just beneath the 16 Oct pullback low (INR 1,788) respects market structure rather than putting the stop inside daily noise.',
      },
      isPublicDemo: true,
    },
  });

  // Seed cohorts/batches and initial student progress for studio analytics
  const decBatch = await prisma.courseBatch.upsert({
    where: { courseId_code: { courseId: officialCourse.id, code: 'PET-DEC26' } },
    update: {},
    create: {
      courseId: officialCourse.id,
      name: 'December 2026 Foundation Cohort',
      code: 'PET-DEC26',
      startDate: new Date('2026-12-01T09:00:00.000Z'),
      endDate: new Date('2027-01-31T18:00:00.000Z'),
      maxStudents: 40,
      scheduleNote: 'Tue & Fri · 19:30 IST live chart clinics',
      status: 'ACTIVE',
    },
  });

  await prisma.courseBatch.upsert({
    where: { courseId_code: { courseId: officialCourse.id, code: 'PET-JAN27' } },
    update: {},
    create: {
      courseId: officialCourse.id,
      name: 'January 2027 Evening Cohort',
      code: 'PET-JAN27',
      startDate: new Date('2027-01-12T14:00:00.000Z'),
      endDate: new Date('2027-03-10T18:00:00.000Z'),
      maxStudents: 45,
      scheduleNote: 'Mon & Thu · 20:00 IST live review',
      status: 'UPCOMING',
    },
  });

  const swingBatch = await prisma.courseBatch.upsert({
    where: { courseId_code: { courseId: swingCourse.id, code: 'SWING-DEC26' } },
    update: {},
    create: {
      courseId: swingCourse.id,
      name: 'December 2026 Swing Cohort',
      code: 'SWING-DEC26',
      startDate: new Date('2026-12-05T13:30:00.000Z'),
      endDate: new Date('2027-01-25T18:00:00.000Z'),
      maxStudents: 30,
      scheduleNote: 'Sat · 11:00 IST volume breakdown',
      status: 'ACTIVE',
    },
  });

  const kavyaOfficial = await prisma.enrolment.upsert({
    where: { userId_courseId: { userId: studentUser.id, courseId: officialCourse.id } },
    update: { batchId: decBatch.id },
    create: {
      userId: studentUser.id,
      courseId: officialCourse.id,
      batchId: decBatch.id,
      status: 'ACTIVE',
    },
  });

  await prisma.enrolment.upsert({
    where: { userId_courseId: { userId: arjun.id, courseId: officialCourse.id } },
    update: { batchId: decBatch.id },
    create: {
      userId: arjun.id,
      courseId: officialCourse.id,
      batchId: decBatch.id,
      status: 'ACTIVE',
    },
  });

  await prisma.enrolment.upsert({
    where: { userId_courseId: { userId: studentUser.id, courseId: swingCourse.id } },
    update: { batchId: swingBatch.id },
    create: {
      userId: studentUser.id,
      courseId: swingCourse.id,
      batchId: swingBatch.id,
      status: 'ACTIVE',
    },
  });

  await prisma.enrolment.upsert({
    where: { userId_courseId: { userId: arjun.id, courseId: freeCourse.id } },
    update: {},
    create: {
      userId: arjun.id,
      courseId: freeCourse.id,
      status: 'ACTIVE',
    },
  });

  // Mark Kavya partially through Practical Equity Trading so completion metrics are live
  const officialLessons = await prisma.lesson.findMany({
    where: { module: { courseId: officialCourse.id } },
    orderBy: [{ module: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
    take: 4,
  });
  for (const lesson of officialLessons) {
    await prisma.lessonProgress.upsert({
      where: { enrolmentId_lessonId: { enrolmentId: kavyaOfficial.id, lessonId: lesson.id } },
      update: { isCompleted: true },
      create: {
        enrolmentId: kavyaOfficial.id,
        lessonId: lesson.id,
        isCompleted: true,
        lastPositionSec: lesson.durationSec,
        completedAt: new Date(),
      },
    });
  }

  // Phase 2 Practice Lab 30d+ chart exercises
  const phase2Exercises = [
    {
      slug: 'nse-infy-support-resistance-zones',
      title: 'Mark Swing Support & Resistance Zones (NSE:INFY)',
      prompt:
        'Using the historical Sep–Oct 2026 daily series (30+ days old), identify the key higher-low support anchor near mid-October and the overhead breakout shelf that price reclaimed.',
      type: 'SUPPORT_RESISTANCE',
      symbol: 'NSE:INFY',
      exchange: 'NSE',
      timeframe: '1D',
      candleEndAt,
      candlesJson: SAMPLE_HISTORICAL_CANDLES,
      solutionJson: {
        expectedSupport: 1788,
        expectedResistance: 1865,
        tolerancePct: 2.0,
        explanation:
          'Mid-October pullback defended INR 1,788–1,794 while late-October swing supply appeared around INR 1,865 before closing at 1,871.',
      },
      courseId: officialCourse.id,
      isPublicDemo: false,
    },
    {
      slug: 'nse-infy-stop-target-risk',
      title: 'Stop-Loss & 1:2 Risk-Reward Placement (NSE:INFY)',
      prompt:
        'Plan a LONG swing setup on this historical chart around an entry of INR 1,805 after the higher-low base. Place your stop-loss below structural swing invalidation and set a target delivering at least 1:1.5 Risk:Reward.',
      type: 'STOP_TARGET_PLACEMENT',
      symbol: 'NSE:INFY',
      exchange: 'NSE',
      timeframe: '1D',
      candleEndAt,
      candlesJson: SAMPLE_HISTORICAL_CANDLES,
      solutionJson: {
        expectedDirection: 'LONG',
        expectedStopMin: 1755,
        expectedStopMax: 1795,
        minRiskReward: 1.5,
        explanation:
          'Invalidation sits cleanly below the INR 1,788–1,794 higher-low base (e.g. INR 1,785), risking ~20 pts for a 35–60 pt target toward INR 1,865+.',
      },
      courseId: officialCourse.id,
      isPublicDemo: false,
    },
    {
      slug: 'nse-infy-simulated-swing-plan',
      title: 'Simulated Swing Trade Plan & Review (NSE:INFY)',
      prompt:
        'Draft a complete educational simulated swing trade (direction, entry, stop-loss, target, and invalidation thesis) on the 30-day+ historical NSE:INFY daily breakout.',
      type: 'SIMULATED_TRADE',
      symbol: 'NSE:INFY',
      exchange: 'NSE',
      timeframe: '1D',
      candleEndAt,
      candlesJson: SAMPLE_HISTORICAL_CANDLES,
      solutionJson: {
        expectedDirection: 'LONG',
        expectedStopMin: 1750,
        expectedStopMax: 1798,
        minRiskReward: 1.8,
        explanation:
          'Combining structure-based invalidation below INR 1,788 with at least 1:1.8 Risk:Reward keeps downside bounded to 1R regardless of market outcome.',
      },
      courseId: officialCourse.id,
      isPublicDemo: false,
    },
  ];

  for (const ex of phase2Exercises) {
    await prisma.exercise.upsert({
      where: { slug: ex.slug },
      update: {
        courseId: ex.courseId,
        candleEndAt: ex.candleEndAt,
        candlesJson: ex.candlesJson,
        solutionJson: ex.solutionJson,
      },
      create: ex,
    });
  }

  // Seed one historical (>=30d) journal entry and one recent (<30d private) entry for Kavya
  const kavyaJournalCount = await prisma.journalEntry.count({
    where: { userId: studentUser.id, deletedAt: null },
  });
  if (kavyaJournalCount === 0) {
    await prisma.journalEntry.createMany({
      data: [
        {
          userId: studentUser.id,
          symbol: 'INFY',
          exchange: 'NSE',
          tradeDate: new Date('2026-10-16T00:00:00.000Z'),
          style: 'SWING',
          direction: 'LONG',
          entryPrice: 1804,
          stopLoss: 1784,
          targetPrice: 1844,
          exitPrice: 1842,
          quantity: 15,
          plannedRiskReward: 2.0,
          setupName: 'Higher-low pullback breakout',
          entryReason: 'Higher low formed on daily chart with contraction volume before expansion.',
          exitReason: 'Scaled out near pre-defined resistance zone.',
          mistakes: 'Entered slightly late after open gap',
          lessonsLearned: 'Waiting for retest near 1,800 keeps stop-loss tight at 1R.',
          isSharedWithEducator: true,
        },
        {
          userId: studentUser.id,
          symbol: 'TCS',
          exchange: 'NSE',
          tradeDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
          style: 'DELIVERY',
          direction: 'LONG',
          entryPrice: 4120,
          stopLoss: 4050,
          targetPrice: 4260,
          exitPrice: null,
          quantity: 5,
          plannedRiskReward: 2.0,
          setupName: 'Weekly base accumulation',
          entryReason: 'Holding prior breakout level on declining intraday volatility.',
          isSharedWithEducator: false,
        },
      ],
    });
  }

  // Phase 3 Marketplace: Verified Reviews, Community Q&A, and Mentorship Availability Slots
  await prisma.review.upsert({
    where: { courseId_userId: { courseId: officialCourse.id, userId: studentUser.id } },
    update: {},
    create: {
      courseId: officialCourse.id,
      userId: studentUser.id,
      rating: 5,
      comment:
        'Clear position-sizing spreadsheets and 30-day+ chart drills helped me stop overtrading mid-cap pullbacks.',
      isVerified: true,
    },
  });

  const extraTestimonials = [
    {
      email: 'ananya.iyer@practicedesk.in',
      fullName: 'Ananya Iyer',
      city: 'Chennai',
      state: 'Tamil Nadu',
      dob: '1997-04-12',
      courseId: swingCourse.id,
      rating: 5,
      comment:
        'The 5x20 rubric notes forced me to define my invalidation level before entering any setup instead of guessing mid-session.',
    },
    {
      email: 'siddharth.rao@practicedesk.in',
      fullName: 'Siddharth Rao',
      city: 'Bengaluru',
      state: 'Karnataka',
      dob: '1995-09-21',
      courseId: officialCourse.id,
      rating: 5,
      comment:
        'Keeping a 30-day private journal alongside delayed NSE practice charts built consistency without chasing live noise.',
    },
    {
      email: 'pranav.kulkarni@practicedesk.in',
      fullName: 'Pranav Kulkarni',
      city: 'Pune',
      state: 'Maharashtra',
      dob: '1998-01-17',
      courseId: swingCourse.id,
      rating: 5,
      comment:
        'Walking through ATR stop placement and low-volume consolidations gave me a repeatable weekly checklist.',
    },
  ];

  for (const item of extraTestimonials) {
    const learner = await ensureUser({
      email: item.email,
      fullName: item.fullName,
      city: item.city,
      state: item.state,
      dob: item.dob,
      roleCodes: ['STUDENT'],
    });

    await prisma.review.upsert({
      where: { courseId_userId: { courseId: item.courseId, userId: learner.id } },
      update: {},
      create: {
        courseId: item.courseId,
        userId: learner.id,
        rating: item.rating,
        comment: item.comment,
        isVerified: true,
      },
    });
  }

  const existingDiscussionCount = await prisma.discussion.count({
    where: { courseId: officialCourse.id, deletedAt: null },
  });
  if (existingDiscussionCount === 0) {
    await prisma.discussion.create({
      data: {
        courseId: officialCourse.id,
        authorId: studentUser.id,
        title: 'Placing stop-loss when NSE volume contracts during pullback',
        body: 'Should invalidation sit directly at the breakout candle low or beneath the prior higher-low swing shelf?',
        isResolved: true,
        replies: {
          create: [
            {
              authorId: adminUser.id,
              body: 'Place structural invalidation beneath the prior swing shelf so intraday ATR noise does not stop you out early, and adjust share quantity so risk stays within 1%.',
              isAcceptedAnswer: true,
            },
          ],
        },
      },
    });
  }

  const slotCount = await prisma.mentorshipSlot.count({
    where: { isCancelled: false, startsAt: { gte: new Date() } },
  });
  if (slotCount === 0) {
    await prisma.mentorshipSlot.createMany({
      data: [
        {
          educatorId: meera.id,
          title: '1:1 Journal & Position-Sizing Audit',
          mode: 'ONE_TO_ONE',
          startsAt: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
          durationMin: 45,
          capacity: 1,
          feeInr: 0,
          meetingUrl: 'https://meet.google.com/pd-meera-1on1',
          notes: 'Bring 2 logged trades (30+ days old) or a 30-day+ swing setup plan.',
        },
        {
          educatorId: adminUser.id,
          title: 'Small-Group Risk Clinic: NSE Swing Frameworks',
          mode: 'GROUP',
          startsAt: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000),
          durationMin: 60,
          capacity: 12,
          feeInr: 499,
          meetingUrl: 'https://meet.google.com/pd-group-risk',
          notes: 'Live Q&A reviewing drawdown rules and historical chart structure. Educational only.',
        },
      ],
    });
  }

  console.info('Seed completed: roles, settings, users, categories, Practical Equity Trading (8 modules), batches, practice exercises, community, mentorship, and 30d+ demo chart.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
