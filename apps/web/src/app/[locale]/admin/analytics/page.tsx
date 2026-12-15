import { Suspense } from 'react';
import { SiteAnalytics } from './SiteAnalytics';

export default function Page() {
  return (
    <Suspense>
      <SiteAnalytics />
    </Suspense>
  );
}
