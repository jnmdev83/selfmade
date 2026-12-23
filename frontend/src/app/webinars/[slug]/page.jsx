import { cache } from 'react';
import WebinarRoomClient from './WebinarRoomClient';

const SERVER_API_BASE =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:4000/api/v1';

const fetchWebinar = cache(async (slug) => {
  try {
    const res = await fetch(`${SERVER_API_BASE}/webinars/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      return { webinar: null, error: body?.error?.message || `Webinar unavailable (${res.status}).` };
    }
    return { webinar: body?.webinar || null, error: '' };
  } catch (err) {
    return { webinar: null, error: err?.message || 'Could not reach webinar API.' };
  }
});

export async function generateMetadata({ params }) {
  const resolved = await params;
  const { webinar } = await fetchWebinar(resolved?.slug || '');
  if (!webinar) return { title: 'Live Webinar' };
  return {
    title: `${webinar.title} — Live Webinar`,
    description: webinar.description?.slice(0, 155),
  };
}

export default async function WebinarPage({ params }) {
  const resolved = await params;
  const slug = resolved?.slug || '';
  const { webinar, error } = await fetchWebinar(slug);

  return (
    <WebinarRoomClient slug={slug} initialWebinar={webinar} initialError={error} />
  );
}
