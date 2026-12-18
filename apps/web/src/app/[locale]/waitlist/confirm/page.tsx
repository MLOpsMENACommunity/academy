import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ReservedSpace } from '@/components/ui/Spinner';
import { ConfirmWaitlist } from './ConfirmWaitlist';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The link in the "confirm your email" message a visitor gets from the interest form. */
export default function ConfirmWaitlistPage() {
  return (
    <Suspense fallback={<ReservedSpace className="min-h-[24rem]" />}>
      <ConfirmWaitlist />
    </Suspense>
  );
}
