import 'dotenv/config';
import { prisma } from '../config/db.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

async function main() {
  const hosts = await prisma.user.findMany({
    where: {
      email: {
        in: [
          'meera.kulkarni@practicedesk.in',
          'arjun.mehta@practicedesk.in',
          'admin@practicedesk.in',
        ],
      },
      deletedAt: null,
    },
    select: { id: true, email: true },
  });

  if (hosts.length === 0) {
    throw new Error('No seeded educator/admin hosts found. Run prisma/seed.js first.');
  }

  const byEmail = new Map(hosts.map((h) => [h.email, h.id]));
  const meera = byEmail.get('meera.kulkarni@practicedesk.in') || hosts[0].id;
  const arjun = byEmail.get('arjun.mehta@practicedesk.in') || hosts[0].id;
  const rohan = byEmail.get('admin@practicedesk.in') || hosts[0].id;

  const now = Date.now();
  const items = [
    {
      slug: 'nifty-price-action-live-clinic',
      title: 'Nifty 50 Price Action Live Clinic',
      description:
        'Live walkthrough of historical 30-day+ Nifty 50 structure, key support zones, and invalidation rules with Q&A.',
      topicTag: 'PRICE ACTION',
      coverImageUrl:
        'https://images.pexels.com/photos/6802042/pexels-photo-6802042.jpeg?auto=compress&cs=tinysrgb&w=900&q=75',
      startsAt: new Date(now - 10 * 60 * 1000),
      durationMin: 75,
      priceInr: 0,
      capacity: 500,
      status: 'LIVE',
      hostId: meera,
    },
    {
      slug: 'reading-volume-breakouts-nse',
      title: 'Reading Volume Breakouts on NSE',
      description:
        'Separate clean institutional accumulation from weak gap-ups using past Indian cash equity charts.',
      topicTag: 'EQUITY',
      coverImageUrl:
        'https://images.pexels.com/photos/6801648/pexels-photo-6801648.jpeg?auto=compress&cs=tinysrgb&w=900&q=75',
      startsAt: new Date(now + 2 * HOUR),
      durationMin: 60,
      priceInr: 0,
      capacity: 300,
      status: 'SCHEDULED',
      hostId: arjun,
    },
    {
      slug: 'position-sizing-1-pct-risk-workshop',
      title: 'Position Sizing & 1% Risk Workshop',
      description:
        'Practical spreadsheet-free sizing formulas for swing and delivery trades using drawdown caps.',
      topicTag: 'RISK',
      coverImageUrl:
        'https://images.pexels.com/photos/6770610/pexels-photo-6770610.jpeg?auto=compress&cs=tinysrgb&w=900&q=75',
      startsAt: new Date(now + 1 * DAY),
      durationMin: 90,
      priceInr: 299,
      capacity: 120,
      status: 'SCHEDULED',
      hostId: rohan,
    },
    {
      slug: 'swing-trade-checklist-qa',
      title: 'Weekend Swing Trade Checklist & Q&A',
      description:
        'Step-by-step Sunday prep routine: sector breadth, weekly levels, and logging your trade thesis beforehand.',
      topicTag: 'SWING',
      coverImageUrl:
        'https://images.pexels.com/photos/7567443/pexels-photo-7567443.jpeg?auto=compress&cs=tinysrgb&w=900&q=75',
      startsAt: new Date(now + 2 * DAY),
      durationMin: 60,
      priceInr: 0,
      capacity: 400,
      status: 'SCHEDULED',
      hostId: meera,
    },
    {
      slug: 'trade-journal-review-clinic',
      title: 'Live Trade Journal Teardown Clinic',
      description:
        'Review anonymised 30-day+ trade logs to spot chasing, premature exits, and oversized risk mistakes.',
      topicTag: 'JOURNAL',
      coverImageUrl:
        'https://images.pexels.com/photos/6802049/pexels-photo-6802049.jpeg?auto=compress&cs=tinysrgb&w=900&q=75',
      startsAt: new Date(now + 3 * DAY),
      durationMin: 75,
      priceInr: 199,
      capacity: 80,
      status: 'SCHEDULED',
      hostId: rohan,
    },
    {
      slug: 'demat-order-types-beginners',
      title: 'Order Types & Demat Settlement Basics',
      description:
        'Beginner open session covering limit vs SL-M orders, NSE/BSE auctions, and T+1 settlement.',
      topicTag: 'BEGINNER',
      coverImageUrl:
        'https://images.pexels.com/photos/6801874/pexels-photo-6801874.jpeg?auto=compress&cs=tinysrgb&w=900&q=75',
      startsAt: new Date(now + 4 * DAY),
      durationMin: 45,
      priceInr: 0,
      capacity: 500,
      status: 'SCHEDULED',
      hostId: arjun,
    },
    {
      slug: 'multi-timeframe-trend-alignment',
      title: 'Multi-Timeframe Trend Alignment Lab',
      description:
        'Aligning weekly bias, daily pullbacks, and 15-minute execution triggers on historical bank stocks.',
      topicTag: 'TECHNICAL',
      coverImageUrl:
        'https://images.pexels.com/photos/6771985/pexels-photo-6771985.jpeg?auto=compress&cs=tinysrgb&w=900&q=75',
      startsAt: new Date(now + 5 * DAY),
      durationMin: 90,
      priceInr: 399,
      capacity: 100,
      status: 'SCHEDULED',
      hostId: meera,
    },
    {
      slug: 'trading-psychology-drawdown-recovery',
      title: 'Psychology After a Losing Streak',
      description:
        'Evidence-based review habits to stop revenge trading and rebuild rule adherence after drawdowns.',
      topicTag: 'PSYCHOLOGY',
      coverImageUrl:
        'https://images.pexels.com/photos/7567565/pexels-photo-7567565.jpeg?auto=compress&cs=tinysrgb&w=900&q=75',
      startsAt: new Date(now + 6 * DAY),
      durationMin: 60,
      priceInr: 0,
      capacity: 300,
      status: 'SCHEDULED',
      hostId: rohan,
    },
    {
      slug: 'fundamental-screening-indian-equities',
      title: 'Quality Screening for Delivery Investors',
      description:
        'Reading ROCE, debt-to-equity, and cash conversion to build a watchlist of durable Indian businesses.',
      topicTag: 'FUNDAMENTAL',
      coverImageUrl:
        'https://images.pexels.com/photos/6770775/pexels-photo-6770775.jpeg?auto=compress&cs=tinysrgb&w=900&q=75',
      startsAt: new Date(now + 8 * DAY),
      durationMin: 75,
      priceInr: 249,
      capacity: 150,
      status: 'SCHEDULED',
      hostId: arjun,
    },
    {
      slug: 'bank-nifty-gap-mechanics-study',
      title: 'Historical Gap Mechanics & Opening Ranges',
      description:
        'Study 30-day+ opening range failures vs continuation days without risking live capital.',
      topicTag: 'INTRADAY',
      coverImageUrl:
        'https://images.pexels.com/photos/7567434/pexels-photo-7567434.jpeg?auto=compress&cs=tinysrgb&w=900&q=75',
      startsAt: new Date(now + 10 * DAY),
      durationMin: 60,
      priceInr: 499,
      capacity: 100,
      status: 'SCHEDULED',
      hostId: meera,
    },
  ];

  for (const item of items) {
    const endsAt = new Date(item.startsAt.getTime() + item.durationMin * 60 * 1000);
    const livekitRoomName = `pd-webinar-${item.slug}`;
    await prisma.webinar.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        description: item.description,
        topicTag: item.topicTag,
        coverImageUrl: item.coverImageUrl,
        startsAt: item.startsAt,
        durationMin: item.durationMin,
        endsAt,
        priceInr: item.priceInr,
        capacity: item.capacity,
        status: item.status,
        hostId: item.hostId,
        deletedAt: null,
      },
      create: {
        slug: item.slug,
        title: item.title,
        description: item.description,
        topicTag: item.topicTag,
        coverImageUrl: item.coverImageUrl,
        startsAt: item.startsAt,
        durationMin: item.durationMin,
        endsAt,
        priceInr: item.priceInr,
        capacity: item.capacity,
        livekitRoomName,
        status: item.status,
        hostId: item.hostId,
      },
    });
  }

  console.log(`Seeded ${items.length} upcoming/live webinars (mix of Free and Paid).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
