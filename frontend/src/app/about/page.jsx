import AboutClient from './AboutClient';
import { buildPageSeoMetadata } from '../../lib/seo';

export async function generateMetadata() {
  return buildPageSeoMetadata('/about');
}

export default function AboutPage() {
  return <AboutClient />;
}
