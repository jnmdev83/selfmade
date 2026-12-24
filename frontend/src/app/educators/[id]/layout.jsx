import { buildPageSeoMetadata } from '../../../lib/seo';

const SERVER_API_BASE =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:4000/api/v1';

async function fetchEducatorForSeo(id) {
  if (!id) return null;
  try {
    const res = await fetch(`${SERVER_API_BASE}/educators/${encodeURIComponent(id)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const body = await res.json().catch(() => null);
    return body?.educator || null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }) {
  const resolved = await params;
  const id = resolved?.id || '';
  const educator = await fetchEducatorForSeo(id);
  if (!educator) return {};
  return buildPageSeoMetadata(`/educators/${id}`, {
    title: educator.fullName,
    description: educator.headline || educator.biography?.slice(0, 155) || undefined,
    ogImageUrl: educator.photoUrl || undefined,
    ogType: 'article',
  });
}

export default function EducatorDetailLayout({ children }) {
  return children;
}
