import { cache } from 'react';
import WebinarRoomClient from './WebinarRoomClient';
import {
  buildPageSeoMetadata,
  fetchSeoConfigStrict,
  serializeJsonLd,
} from '../../../lib/seo';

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

const fetchUpcomingWebinars = cache(async () => {
  try {
    const res = await fetch(`${SERVER_API_BASE}/webinars/upcoming?limit=6`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const body = await res.json().catch(() => null);
    return Array.isArray(body?.webinars) ? body.webinars : [];
  } catch {
    return [];
  }
});

export async function generateMetadata({ params }) {
  const resolved = await params;
  const slug = resolved?.slug || '';
  const { webinar } = await fetchWebinar(slug);
  if (!webinar) return {};
  return buildPageSeoMetadata(`/webinars/${slug}`, {
    title: webinar.title,
    description: webinar.description?.slice(0, 155) || undefined,
    ogImageUrl: webinar.coverImageUrl || undefined,
    ogType: 'article',
  });
}

export default async function WebinarPage({ params }) {
  const resolved = await params;
  const slug = resolved?.slug || '';
  const [{ webinar, error }, upcoming, seoConfig] = await Promise.all([
    fetchWebinar(slug),
    fetchUpcomingWebinars(),
    fetchSeoConfigStrict(),
  ]);

  const eventJsonLd =
    seoConfig?.enableStructuredData && webinar
      ? {
          '@context': 'https://schema.org',
          '@type': 'Event',
          name: webinar.title,
          description: webinar.description?.slice(0, 300),
          url: `${seoConfig.siteUrl}/webinars/${webinar.slug}`,
          startDate: webinar.startsAt,
          endDate: webinar.endsAt,
          eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
          ...(webinar.coverImageUrl ? { image: webinar.coverImageUrl } : {}),
          organizer: {
            '@type': 'Organization',
            name: seoConfig.siteName,
            url: seoConfig.siteUrl,
          },
          offers: {
            '@type': 'Offer',
            price: Number(webinar.priceInr || 0),
            priceCurrency: 'INR',
          },
        }
      : null;

  return (
    <>
      {eventJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(eventJsonLd) }}
        />
      )}
      <WebinarRoomClient
        slug={slug}
        initialWebinar={webinar}
        initialUpcoming={upcoming}
        initialError={error}
      />
    </>
  );
}
