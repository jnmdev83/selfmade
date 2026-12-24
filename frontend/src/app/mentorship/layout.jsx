import { buildPageSeoMetadata } from '../../lib/seo';

export async function generateMetadata() {
  return buildPageSeoMetadata('/mentorship');
}

export default function MentorshipLayout({ children }) {
  return children;
}

