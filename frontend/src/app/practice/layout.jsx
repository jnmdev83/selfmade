import { buildPageSeoMetadata } from '../../lib/seo';

export async function generateMetadata() {
  return buildPageSeoMetadata('/practice');
}

export default function PracticeLayout({ children }) {
  return children;
}

