'use client';

import type { VideoClip } from '@academy/shared';
import { useEffect, useRef, type RefObject } from 'react';
import { clipPlayer } from './clip-player';
import { createWatchSession, type PlayerControls, type WatchHandlers } from './watch-session';
import { parsePlayerMessage, YOUTUBE_EMBED_ORIGIN, YOUTUBE_SUBSCRIBE_MESSAGES, youtubeCommand } from './youtube-messages';

export type { CheckpointWatch, PlayerControls, WatchGuard } from './watch-session';

/** The player can take a few seconds to start listening; stop asking after this many tries. */
const MAX_SUBSCRIBE_TRIES = 15;

/**
 * Listens to an embedded YouTube player through postMessage (no YouTube API script, so the CSP
 * doesn't change) and applies the lesson's rules to it (watch-session.ts): reports the end of the
 * video and, with `onPosition`, saves where the student is, including when they leave the page
 * (keepalive) or the lesson. With `trackWatched` the saves carry the stretches really played; with
 * `guard` and `checkpoints` see WatchGuard and CheckpointWatch.
 * Active while `active` is true and the iframe is mounted; `key` restarts it (another video).
 */
export function useYouTubePlayer(
  frame: RefObject<HTMLIFrameElement | null>,
  key: string,
  active: boolean,
  handlers: WatchHandlers,
  /** Only this part of the video is the lesson (clip-player.ts); null: the whole video. */
  clip: VideoClip | null = null,
): RefObject<PlayerControls | null> {
  const clipStart = clip?.startSec ?? null;
  const clipEnd = clip?.endSec ?? null;
  const latest = useRef(handlers);
  const controls = useRef<PlayerControls | null>(null);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const el = frame.current;
    if (!active || !el) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    let tries = 0;
    const command = (func: Parameters<typeof youtubeCommand>[0], args: unknown[] = []) => el.contentWindow?.postMessage(youtubeCommand(func, args), YOUTUBE_EMBED_ORIGIN);
    const part = clipPlayer(
      {
        play: () => command('playVideo'),
        pause: () => command('pauseVideo'),
        seek: (sec) => command('seekTo', [sec, true]),
        setRate: (rate) => command('setPlaybackRate', [rate]),
        exitFullscreen: () => {
          if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
        },
      },
      clipStart === null ? null : { startSec: clipStart, endSec: clipEnd },
    );
    const session = createWatchSession(part.driver, () => latest.current);
    controls.current = session.controls;
    const subscribe = () => YOUTUBE_SUBSCRIBE_MESSAGES.forEach((m) => el.contentWindow?.postMessage(m, YOUTUBE_EMBED_ORIGIN));
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
    };
    const onLoad = () => {
      subscribe();
      stop();
      timer = setInterval(() => {
        if (++tries >= MAX_SUBSCRIBE_TRIES) stop();
        else subscribe();
      }, 1000);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YOUTUBE_EMBED_ORIGIN || e.source !== el.contentWindow) return;
      stop();
      const info = parsePlayerMessage(e.data);
      if (info) session.onInfo(part.map(info));
    };
    const end = session.start();
    el.addEventListener('load', onLoad);
    window.addEventListener('message', onMessage);
    return () => {
      stop();
      end();
      el.removeEventListener('load', onLoad);
      window.removeEventListener('message', onMessage);
      controls.current = null;
    };
  }, [frame, key, active, clipStart, clipEnd]);
  return controls;
}
