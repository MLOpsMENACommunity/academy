import type { Metadata } from 'next';
import { PlacementAttemptView } from '@/components/placement/PlacementAttemptView';
import { Container } from '@/components/ui/Container';

export const metadata: Metadata = { robots: { index: false } };

/** One placement attempt: the running test, or its result. */
export default function PlacementAttemptPage() {
  return (
    <Container className="max-w-3xl py-8 sm:py-12">
      <PlacementAttemptView />
    </Container>
  );
}
