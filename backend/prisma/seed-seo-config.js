import { prisma } from '../config/db.js';
import { SEO_CONFIG_KEY, seoConfigSchema } from '../modules/public/seo-config.service.js';

const SEO_CONFIG_SEED = {
  siteUrl: 'https://selfmade-mocha.vercel.app',
  siteName: 'Practice Desk',
  titleTemplate: '%s | Practice Desk',
  defaultTitle: 'Practice Desk — Indian Stock Market Education & Paper Trading Lab',
  defaultDescription:
    'Learn Indian stock market concepts, practise on 30-day+ historical NSE/BSE charts with virtual money, and review every decision honestly inside your trade journal. Educational content only.',
  defaultKeywords: [
    'Indian stock market education',
    'paper trading simulator India',
    'NSE historical chart practice',
    'trade journal',
    'risk management course',
    'stock market courses India',
  ],
  defaultOgImageUrl: '',
  ogType: 'website',
  locale: 'en_IN',
  twitterCard: 'summary_large_image',
  twitterHandle: '',
  googleSiteVerification: '',
  robotsIndex: true,
  robotsFollow: true,
  sitemapEnabled: true,
  robotsDisallowPaths: [
    '/account',
    '/cart',
    '/my-learning',
    '/journal',
    '/performance',
    '/notifications',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
    '/complete-profile',
    '/auth',
  ],
  enableStructuredData: true,
  organizationLogoUrl: '/icon.svg',
  pages: [
    {
      path: '/',
      title: 'Practice Desk — Learn Indian Stock Markets Without Risking Real Money',
      description:
        'Structured market education, 30-day+ historical chart replay, virtual paper trading, and honest trade journaling built for disciplined Indian learners.',
      keywords: ['stock market learning India', 'paper trading lab', 'NSE BSE education'],
      ogImageUrl: '',
      canonicalUrl: '',
      noIndex: false,
      includeInSitemap: true,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      path: '/programmes',
      title: 'Programmes & Structured Learning Tracks',
      description:
        'Browse Quality-reviewed Indian stock market programmes covering equity fundamentals, technical structure, swing trading, risk management, and trade journaling.',
      keywords: ['stock market programmes', 'trading courses India', 'equity delivery course'],
      ogImageUrl: '',
      canonicalUrl: '',
      noIndex: false,
      includeInSitemap: true,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      path: '/educators',
      title: 'Verified Market Educators & Mentors',
      description:
        'Meet Quality-reviewed Indian market educators with transparent teaching credentials, experience, languages, and educational focus areas.',
      keywords: ['stock market mentors India', 'verified trading educators'],
      ogImageUrl: '',
      canonicalUrl: '',
      noIndex: false,
      includeInSitemap: true,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      path: '/mentorship',
      title: '1-on-1 Educational Mentorship Sessions',
      description:
        'Book structured review sessions with verified educators to audit your practice journal, risk sizing habits, and analytical process.',
      keywords: ['trading mentorship India', 'trade journal review'],
      ogImageUrl: '',
      canonicalUrl: '',
      noIndex: false,
      includeInSitemap: true,
      changeFrequency: 'weekly',
      priority: 0.75,
    },
    {
      path: '/practice',
      title: 'Historical Chart Practice Lab',
      description:
        'Train your decision-making on compliant 30-day+ historical Indian equity and index charts using simulated virtual funds.',
      keywords: ['chart replay practice', 'historical stock simulator India'],
      ogImageUrl: '',
      canonicalUrl: '',
      noIndex: false,
      includeInSitemap: true,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      path: '/about',
      title: 'About Us — Our Manifesto',
      description:
        'Why we built Practice Desk: so nobody has to lose their peace of mind or hard-earned family savings just to learn how markets really work.',
      keywords: ['about Practice Desk', 'honest market education'],
      ogImageUrl: '',
      canonicalUrl: '',
      noIndex: false,
      includeInSitemap: true,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      path: '/host-webinar',
      title: 'Host a Live Market Education Webinar',
      description:
        'Run polished, compliant live market clinics with built-in HD streaming, homepage spotlight, free or paid seats, and verified mentor profiles.',
      keywords: ['host stock market webinar', 'live trading clinic educator'],
      ogImageUrl: '',
      canonicalUrl: '',
      noIndex: false,
      includeInSitemap: true,
      changeFrequency: 'monthly',
      priority: 0.65,
    },
  ],
};

async function main() {
  const validated = seoConfigSchema.parse(SEO_CONFIG_SEED);

  const existing = await prisma.platformSetting.findUnique({
    where: { key: SEO_CONFIG_KEY },
  });

  if (existing) {
    console.log(`seo:global already exists (updatedAt=${existing.updatedAt.toISOString()}); leaving live edits untouched.`);
    return;
  }

  const row = await prisma.platformSetting.create({
    data: {
      key: SEO_CONFIG_KEY,
      valueJson: validated,
      description:
        'CMS-managed SEO defaults, Open Graph, Twitter cards, robots.txt, sitemap.xml, JSON-LD, and per-page meta overrides (`seo:global`).',
    },
  });

  console.log(`Seeded ${row.key} with ${validated.pages.length} page SEO entries.`);
}

main()
  .catch((err) => {
    console.error('Failed to seed seo:global:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

