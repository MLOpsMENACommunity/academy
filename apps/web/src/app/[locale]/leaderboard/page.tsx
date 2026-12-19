import type { Metadata } from 'next';
import { AcademyBoard } from '@/components/points/AcademyBoard';
import { Container } from '@/components/ui/Container';

export const metadata: Metadata = {
  title: 'Academy leaderboard',
  robots: { index: false, follow: false },
};

/** /leaderboard: the academy-wide board (signed-in students). */
export default function Page() {
  return (
    <Container>
      <AcademyBoard />
    </Container>
  );
}
