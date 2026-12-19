'use client';

import type { LiveGameStateDto } from '@academy/shared';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';

/**
 * A live game's state, pushed by the server (server-sent events): one open connection per
 * screen and no polling. If the stream drops (a network blip, the access token expired) it
 * checks the session with a normal API call, which refreshes it, then opens the stream again.
 * `offsetMs` is how far this browser's clock is ahead of the server's, for the countdown.
 */
export function useLiveStream<T extends LiveGameStateDto>(
  streamPath: string,
  probePath: string,
): { state: T | null; offsetMs: number; lost: boolean } {
  const [state, setState] = useState<T | null>(null);
  const [offsetMs, setOffset] = useState(0);
  const [lost, setLost] = useState(false);
  const ended = useRef(false);

  useEffect(() => {
    let source: EventSource | null = null;
    let retry: number | undefined;
    let stopped = false;
    const open = () => {
      if (stopped) return;
      source = new EventSource(`/api${streamPath}`, { withCredentials: true });
      source.onmessage = (e) => {
        const next = JSON.parse(e.data as string) as T;
        setOffset(Date.now() - new Date(next.serverNow).getTime());
        setState(next);
        setLost(false);
        if (next.status === 'ENDED') {
          ended.current = true;
          source?.close();
        }
      };
      source.onerror = () => {
        source?.close();
        if (ended.current || stopped) return;
        setLost(true);
        // The probe refreshes an expired session (and tells us if the game is gone).
        retry = window.setTimeout(() => {
          api<T>(probePath)
            .then((s) => {
              setState(s);
              open();
            })
            .catch(() => (retry = window.setTimeout(open, 3_000)));
        }, 1_000);
      };
    };
    open();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      source?.close();
    };
  }, [streamPath, probePath]);

  return { state, offsetMs, lost };
}
