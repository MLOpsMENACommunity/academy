import 'server-only';
import { SHARE_ID, type ShareCardDto } from '@academy/shared';
import { headers } from 'next/headers';
import { cache } from 'react';
import { allowLookup } from '@/lib/lookup-limiter';
import { forwardedIp, RateLimitedError, serverGetFresh } from '@/lib/server-api';

/** One lookup per request (the page, its metadata and its picture share it), never cached, so "Stop sharing" works at once. */
export const lookupShare = cache(async (id: string): Promise<ShareCardDto | null> => {
  if (!SHARE_ID.test(id)) return null;
  if (!allowLookup(forwardedIp(await headers()))) return null;
  try {
    return await serverGetFresh<ShareCardDto>(`/share-cards/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof RateLimitedError) return null;
    throw err;
  }
});
