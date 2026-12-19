import type { Metadata } from 'next';
import { Suspense } from 'react';
import { JoinGame } from '@/components/games/JoinGame';
import { Container } from '@/components/ui/Container';

export const metadata: Metadata = {
  title: 'Join a live game',
  robots: { index: false, follow: false },
};

/** /play: join a live quiz game with the PIN on the host's screen. */
export default function Page() {
  return (
    <Container>
      <Suspense>
        <JoinGame />
      </Suspense>
    </Container>
  );
}
