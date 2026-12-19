import type { Metadata } from 'next';
import { LiveHost } from '@/components/games/LiveHost';

export const metadata: Metadata = { robots: { index: false } };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string; gameId: string }>;
}) {
  const { id, gameId } = await params;
  return <LiveHost courseId={id} gameId={gameId} />;
}
