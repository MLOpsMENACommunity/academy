import type { Metadata } from 'next';
import { GamesHome } from '@/components/games/GamesHome';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <GamesHome slug={slug} />;
}
