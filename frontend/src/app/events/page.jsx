import EventsClient from './EventsClient';
import { buildPageSeoMetadata } from '../../lib/seo';

export const dynamic = 'force-dynamic';

const SERVER_API_BASE =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:4000/api/v1';

async function fetchUpcomingEvents() {
  try {
    const res = await fetch(`${SERVER_API_BASE}/webinars/upcoming?limit=20`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      return { webinars: [], error: body?.error?.message || `Events unavailable (${res.status}).` };
    }
    return { webinars: Array.isArray(body?.webinars) ? body.webinars : [], error: '' };
  } catch (err) {
    return { webinars: [], error: err?.message || 'Could not load upcoming live events.' };
  }
}

export async function generateMetadata() {
  return buildPageSeoMetadata('/events', {
    title: 'Live Events & Webinars — LearnNEarn',
    description:
      'Join interactive live trading education sessions, chart walkthroughs, and Q&A webinars hosted by verified LearnNEarn mentors. 30d+ historical charts only.',
  });
}

export default async function EventsPage() {
  const { webinars, error } = await fetchUpcomingEvents();
  return <EventsClient initialWebinars={webinars} initialError={error} />;
}
