import { PageContentSkeleton } from '../../components/Skeleton';
import cms from '../../styles/cms.module.css';

/**
 * Matches the `/webinars` table layout instead of falling back to the root dashboard skeleton.
 */
export default function WebinarsLoading() {
  return (
    <div className={cms.container}>
      <PageContentSkeleton variant="table" />
    </div>
  );
}
