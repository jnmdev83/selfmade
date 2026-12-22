import 'dotenv/config';
import { prisma } from '../config/db.js';
import { SITE_CONFIG_KEY, siteConfigSchema } from '../modules/public/home-site-config.service.js';

const LOOP_BAR_SEED = {
  ariaLabel: 'Study loop progress',
  steps: [
    { key: 'learn', num: '1', label: 'Learn', meta: 'Lessons & notes', href: '/my-learning' },
    { key: 'practise', num: '2', label: 'Practise', meta: '30d+ chart drills', href: '/practice' },
    { key: 'review', num: '3', label: 'Review', meta: 'Journal & feedback', href: '/journal' },
    { key: 'improve', num: '4', label: 'Improve', meta: '7-skill mastery', href: '/performance' },
  ],
};

async function main() {
  const row = await prisma.platformSetting.findUnique({ where: { key: SITE_CONFIG_KEY } });
  if (!row || !row.valueJson || typeof row.valueJson !== 'object') {
    throw new Error('site:global row missing in PostgreSQL settings. Run seed-home-and-site.js first.');
  }
  const merged = siteConfigSchema.parse({
    ...row.valueJson,
    loopBar: row.valueJson.loopBar || LOOP_BAR_SEED,
  });
  await prisma.platformSetting.update({
    where: { key: SITE_CONFIG_KEY },
    data: { valueJson: merged },
  });
  console.log("Updated 'site:global' with CMS-driven loopBar steps.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
