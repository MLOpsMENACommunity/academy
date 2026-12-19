import type { Metadata } from 'next';
import { RoundPlayer } from '@/components/games/RoundPlayer';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return <RoundPlayer slug={slug} roundId={id} />;
}
