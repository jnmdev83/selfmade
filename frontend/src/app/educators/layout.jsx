import { buildPageSeoMetadata } from '../../lib/seo';

export async function generateMetadata() {
  return buildPageSeoMetadata('/educators');
}

export default function EducatorsLayout({ children }) {
  return children;
}

