import { fetchSeoConfigStrict } from '../lib/seo';

export const dynamic = 'force-dynamic';

/**
 * Dynamic robots.txt strictly driven by CMS `seo:global` (zero hardcoded domains or fallback rules).
 */
export default async function robots() {
  const seo = await fetchSeoConfigStrict();
  if (!seo) {
    return { rules: [] };
  }

  if (!seo.robotsIndex) {
    return {
      rules: [
        {
          userAgent: '*',
          disallow: '/',
        },
      ],
    };
  }

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        ...(seo.robotsDisallowPaths?.length ? { disallow: seo.robotsDisallowPaths } : {}),
      },
    ],
    ...(seo.sitemapEnabled ? { sitemap: `${seo.siteUrl}/sitemap.xml` } : {}),
  };
}

