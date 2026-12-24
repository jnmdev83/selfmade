import { logger } from './logger';

const SERVER_API_BASE =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:4000/api/v1';

/**
 * Resolves a relative asset/route path against the CMS-configured canonical origin.
 */
function toAbsoluteUrl(siteUrl, pathOrUrl) {
  if (!pathOrUrl) return undefined;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  if (!siteUrl) return pathOrUrl;
  const normalizedBase = siteUrl.replace(/\/+$/, '');
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${normalizedBase}${normalizedPath}`;
}

/**
 * Strictly fetches `seo:global` from PostgreSQL via the backend API.
 * Returns `null` on missing/invalid config — zero hardcoded fallbacks.
 */
export async function fetchSeoConfigStrict() {
  try {
    const res = await fetch(`${SERVER_API_BASE}/public/seo`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.config) {
      logger.warn('SSR seo:global fetch failed', {
        status: res.status,
        error: body?.error?.message,
      });
      return null;
    }
    return body.config;
  } catch (err) {
    if (err?.digest !== 'DYNAMIC_SERVER_USAGE') {
      logger.warn('SSR seo:global unreachable', { error: err?.message });
    }
    return null;
  }
}

/**
 * Fetches dynamic sitemap entries strictly from `GET /api/v1/public/seo/sitemap`.
 */
export async function fetchSitemapPayloadStrict() {
  try {
    const res = await fetch(`${SERVER_API_BASE}/public/seo/sitemap`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) {
      logger.warn('SSR sitemap fetch failed', { status: res.status });
      return null;
    }
    return body;
  } catch (err) {
    if (err?.digest !== 'DYNAMIC_SERVER_USAGE') {
      logger.warn('SSR sitemap unreachable', { error: err?.message });
    }
    return null;
  }
}

/**
 * Builds root Next.js Metadata strictly from `seo:global` (zero static/fallback strings).
 */
export async function buildRootSeoMetadata() {
  const seo = await fetchSeoConfigStrict();
  if (!seo) return {};

  let metadataBase;
  try {
    metadataBase = new URL(seo.siteUrl);
  } catch {
    metadataBase = undefined;
  }

  const ogImage = toAbsoluteUrl(seo.siteUrl, seo.defaultOgImageUrl);
  const titleConfig = seo.titleTemplate
    ? { default: seo.defaultTitle, template: seo.titleTemplate }
    : seo.defaultTitle;

  return {
    ...(metadataBase ? { metadataBase } : {}),
    title: titleConfig,
    description: seo.defaultDescription,
    ...(seo.defaultKeywords?.length ? { keywords: seo.defaultKeywords } : {}),
    openGraph: {
      type: seo.ogType,
      locale: seo.locale,
      siteName: seo.siteName,
      title: seo.defaultTitle,
      description: seo.defaultDescription,
      url: seo.siteUrl,
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
    twitter: {
      card: seo.twitterCard,
      title: seo.defaultTitle,
      description: seo.defaultDescription,
      ...(seo.twitterHandle ? { site: seo.twitterHandle, creator: seo.twitterHandle } : {}),
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    robots: {
      index: seo.robotsIndex,
      follow: seo.robotsFollow,
      googleBot: {
        index: seo.robotsIndex,
        follow: seo.robotsFollow,
      },
    },
    ...(seo.googleSiteVerification
      ? { verification: { google: seo.googleSiteVerification } }
      : {}),
  };
}

/**
 * Builds per-route Next.js Metadata strictly from `seo:global` page overrides
 * and optional live database record fields (`title`, `description`, `ogImageUrl`, `keywords`, `noIndex`).
 * Returns `{}` when `seo:global` is unavailable or has no matching entry/override.
 */
export async function buildPageSeoMetadata(pagePath, dynamicOverride = null) {
  const seo = await fetchSeoConfigStrict();
  if (!seo) return {};

  const normalizedPath =
    pagePath && pagePath.length > 1 ? pagePath.replace(/\/+$/, '') : pagePath || '/';
  const entry = (seo.pages || []).find((p) => p.path === normalizedPath) || null;

  const title = dynamicOverride?.title || entry?.title;
  const description = dynamicOverride?.description || entry?.description;
  if (!title && !description) return {};

  const rawOgImage = dynamicOverride?.ogImageUrl || entry?.ogImageUrl || seo.defaultOgImageUrl;
  const ogImage = toAbsoluteUrl(seo.siteUrl, rawOgImage);
  const canonical = toAbsoluteUrl(
    seo.siteUrl,
    dynamicOverride?.canonicalUrl || entry?.canonicalUrl || normalizedPath
  );
  const keywords =
    dynamicOverride?.keywords?.length
      ? dynamicOverride.keywords
      : entry?.keywords?.length
        ? entry.keywords
        : seo.defaultKeywords;
  const shouldNoIndex = Boolean(!seo.robotsIndex || entry?.noIndex || dynamicOverride?.noIndex);
  const isHome = normalizedPath === '/';

  return {
    ...(title
      ? isHome
        ? { title: { absolute: title } }
        : { title }
      : {}),
    ...(description ? { description } : {}),
    ...(keywords?.length ? { keywords } : {}),
    ...(canonical ? { alternates: { canonical } } : {}),
    openGraph: {
      type: dynamicOverride?.ogType || seo.ogType,
      locale: seo.locale,
      siteName: seo.siteName,
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      ...(canonical ? { url: canonical } : {}),
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
    twitter: {
      card: seo.twitterCard,
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      ...(seo.twitterHandle ? { site: seo.twitterHandle, creator: seo.twitterHandle } : {}),
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    ...(shouldNoIndex
      ? {
          robots: {
            index: false,
            follow: seo.robotsFollow,
          },
        }
      : {}),
  };
}

/**
 * Generates an Organization JSON-LD object when `enableStructuredData` is enabled in `seo:global`.
 */
export function buildOrganizationJsonLd(seo) {
  if (!seo?.enableStructuredData || !seo.siteUrl || !seo.siteName) return null;
  const logo = toAbsoluteUrl(seo.siteUrl, seo.organizationLogoUrl);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: seo.siteName,
    url: seo.siteUrl,
    ...(logo ? { logo } : {}),
    ...(seo.defaultDescription ? { description: seo.defaultDescription } : {}),
  };
}

/**
 * Safely serializes JSON-LD to avoid breaking `<script>` tags on `</script>`.
 */
export function serializeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

