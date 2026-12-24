import ProgrammeDetailClient from './ProgrammeDetailClient';
import {
  buildPageSeoMetadata,
  fetchSeoConfigStrict,
  serializeJsonLd,
} from '../../../lib/seo';

const SERVER_API_BASE =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:4000/api/v1';

async function fetchProgrammeBySlug(slug) {
  if (!slug) return { course: null, error: 'Programme not found.' };
  try {
    const res = await fetch(`${SERVER_API_BASE}/courses/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (res.status === 404) {
      return { course: null, error: 'Programme not found.' };
    }
    if (!res.ok) {
      return { course: null, error: `Failed to load programme (${res.status}).` };
    }
    const data = await res.json();
    return { course: data?.course || null, error: '' };
  } catch (err) {
    return { course: null, error: err?.message || 'Could not reach programme API.' };
  }
}

async function fetchProgrammeDetailConfigStrict() {
  try {
    const res = await fetch(`${SERVER_API_BASE}/public/pages/programme-detail`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.config) {
      return {
        config: null,
        error: body?.error?.message || `Failed to load page:programme-detail (${res.status}).`,
      };
    }
    return { config: body.config, error: '' };
  } catch (err) {
    return { config: null, error: err?.message || 'Could not reach programme detail config API.' };
  }
}

export async function generateMetadata({ params }) {
  const resolved = await params;
  const slug = resolved?.slug || '';
  const { course } = await fetchProgrammeBySlug(slug);
  if (!course) return {};
  return buildPageSeoMetadata(`/programmes/${slug}`, {
    title: course.title,
    description: course.subtitle || course.description?.slice(0, 155) || undefined,
    ogImageUrl: course.thumbnailUrl || undefined,
    ogType: 'article',
  });
}

/**
 * Server Component wrapper for `/programmes/[slug]` fetching both the live course record
 * and strict CMS `page:programme-detail` config from PostgreSQL (`cache: 'no-store'`).
 */
export default async function ProgrammeDetailPage({ params }) {
  const resolved = await params;
  const slug = resolved?.slug || '';
  const [{ course, error }, { config: pageConfig, error: pageConfigError }, seoConfig] =
    await Promise.all([
      fetchProgrammeBySlug(slug),
      fetchProgrammeDetailConfigStrict(),
      fetchSeoConfigStrict(),
    ]);

  const courseJsonLd =
    seoConfig?.enableStructuredData && course
      ? {
          '@context': 'https://schema.org',
          '@type': 'Course',
          name: course.title,
          description: course.subtitle || course.description?.slice(0, 300),
          url: `${seoConfig.siteUrl}/programmes/${course.slug}`,
          ...(course.thumbnailUrl ? { image: course.thumbnailUrl } : {}),
          provider: {
            '@type': 'Organization',
            name: seoConfig.siteName,
            url: seoConfig.siteUrl,
          },
          offers: {
            '@type': 'Offer',
            price: Number(course.priceInr || 0),
            priceCurrency: 'INR',
          },
        }
      : null;

  return (
    <>
      {courseJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(courseJsonLd) }}
        />
      )}
      <ProgrammeDetailClient
        slug={slug}
        initialCourse={course}
        initialError={error}
        initialPageConfig={pageConfig}
        initialPageConfigError={pageConfigError}
      />
    </>
  );
}
