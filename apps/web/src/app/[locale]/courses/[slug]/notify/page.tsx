import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NotifyIntent } from './NotifyIntent';
import { PageSpinner } from '@/components/ui/Spinner';

export const metadata: Metadata = { robots: { index: false } };

/** The interest form ("Notify me") on its own page: from the phone bar and older sign-up links. */
export default function NotifyPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <NotifyIntent />
    </Suspense>
  );
}
