import 'server-only';
import { handleSchema, type PublicProfileDto } from '@academy/shared';
import { headers } from 'next/headers';
import { cache } from 'react';
import { allowLookup } from '@/lib/lookup-limiter';
import { forwardedIp, RateLimitedError, serverGetFresh } from '@/lib/server-api';

/** One lookup per request (the page and its metadata share it), never cached, so turning the page off works at once. */
export const lookupProfile = cache(async (handle: string): Promise<PublicProfileDto | null> => {
  if (!handleSchema.safeParse(handle).success) return null;
  if (!allowLookup(forwardedIp(await headers()))) return null;
  try {
    return await serverGetFresh<PublicProfileDto>(`/u/${encodeURIComponent(handle)}`);
  } catch (err) {
    if (err instanceof RateLimitedError) return null;
    throw err;
  }
});
