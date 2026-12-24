import { fetchSitemapPayloadStrict } from '../lib/seo';

export const dynamic = 'force-dynamic';

/**
 * Dynamic sitemap.xml strictly generated from CMS `seo:global` and live published DB records.
 */
export default async function sitemap() {
  const payload = await fetchSitemapPayloadStrict();
  if (!payload?.enabled || !Array.isArray(payload.entries)) {
    return [];
  }
  return payload.entries.map((entry) => ({
    url: entry.url,
    lastModified: entry.lastModified ? new Date(entry.lastModified) : undefined,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));
}

