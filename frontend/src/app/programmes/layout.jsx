import { buildPageSeoMetadata } from '../../lib/seo';

export async function generateMetadata() {
  return buildPageSeoMetadata('/programmes');
}

export default function ProgrammesLayout({ children }) {
  return children;
}

