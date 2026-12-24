import HostWebinarClient from './HostWebinarClient';
import { buildPageSeoMetadata } from '../../lib/seo';

export async function generateMetadata() {
  return buildPageSeoMetadata('/host-webinar');
}

export default function HostWebinarPage() {
  return <HostWebinarClient />;
}
