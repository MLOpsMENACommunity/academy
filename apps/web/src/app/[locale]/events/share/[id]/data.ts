import 'server-only';
import { isEventShareId, type PublicEventShareDto } from '@academy/shared';
import { headers } from 'next/headers';
import { cache } from 'react';
import { allowLookup } from '@/lib/lookup-limiter';
import { forwardedIp, serverGetFresh } from '@/lib/server-api';

export type ShareLookup = { kind: 'found'; card: PublicEventShareDto } | { kind: 'missing' } | { kind: 'limited' };

/** One lookup per request (the page and its metadata share it), never cached: a deleted card disappears at once. */
export const lookupShareCard = cache(async (id: string): Promise<ShareLookup> => {
  if (!isEventShareId(id)) return { kind: 'missing' };
  if (!allowLookup(forwardedIp(await headers()))) return { kind: 'limited' };
  const card = await serverGetFresh<PublicEventShareDto>(`/event-share/cards/${id}`);
  return card ? { kind: 'found', card } : { kind: 'missing' };
});
