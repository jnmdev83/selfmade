import { PageContentSkeleton } from '../../../components/Skeleton';
import cms from '../../../styles/cms.module.css';

export default function Loading() {
  return (
    <div className={cms.container}>
      <PageContentSkeleton variant="builder" />
    </div>
  );
}
