import HomeClient from '../components/HomeClient';
import { logger } from '../lib/logger';
import { buildPageSeoMetadata } from '../lib/seo';

export async function generateMetadata() {
  return buildPageSeoMetadata('/');
}

const SERVER_API_BASE =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:4000/api/v1';

async function fetchJsonStrict(path) {
  try {
    const res = await fetch(`${SERVER_API_BASE}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const error = body?.error?.message || `API request failed for ${path} (${res.status}).`;
      logger.warn('SSR homepage fetch failed', { path, status: res.status, error });
      return { data: null, error };
    }
    return { data: body, error: '' };
  } catch (err) {
    if (err?.digest !== 'DYNAMIC_SERVER_USAGE') {
      logger.warn('SSR homepage fetch unreachable', { path, error: err?.message });
    }
    return { data: null, error: err?.message || `Could not reach ${path}.` };
  }
}

/**
 * Server Component homepage: fetches live CMS `page:home`, categories, and published courses
 * directly from PostgreSQL on every request (`cache: 'no-store'`) with zero hardcoded fallbacks.
 */
export default async function HomePage() {
  const [homeRes, catRes, courseRes, webinarRes] = await Promise.all([
    fetchJsonStrict('/public/pages/home'),
    fetchJsonStrict('/categories'),
    fetchJsonStrict('/courses?limit=30&sort=featured'),
    fetchJsonStrict('/webinars/upcoming?limit=10'),
  ]);

  return (
    <HomeClient
      initialHomeConfig={homeRes.data?.config || null}
      initialHomeConfigError={homeRes.error || ''}
      initialCategories={catRes.data?.categories || []}
      initialCourses={courseRes.data?.courses || []}
      initialWebinars={webinarRes.data?.webinars || []}
    />
  );
}
