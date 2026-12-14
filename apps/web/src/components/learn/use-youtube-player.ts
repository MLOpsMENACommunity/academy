'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { createPositionTracker, type SavePosition } from './position-tracker';
import { WATCH_MAX_RATE, WATCH_SKIP_TOLERANCE_SEC } from '@academy/shared';
import { parsePlayerMessage, PLAYER_STATE, YOUTUBE_EMBED_ORIGIN, YOUTUBE_SUBSCRIBE_MESSAGES, youtubeCommand } from './youtube-messages';

/** The player can take a few seconds to start listening; stop asking after this many tries. */
const MAX_SUBSCRIBE_TRIES = 15;

/**
 * Self-paced lessons not completed yet: the player keeps the student honest. `maxReachedSec` is the
 * furthest second they have played before (from the server); a seek further than that is sent
 * back, speeds above 2x are brought down to 2x, and the video pauses when they leave the page.
 */
export interface WatchGuard {
  maxReachedSec: number;
  /** The video was paused because they switched tab, app or window. */
  onAway: () => void;
  /** A seek past what they have watched was sent back. */
  onSkipBlocked: () => void;
}

/**
 * Self-paced lessons with video questions: when the video reaches the first unanswered one
 * (`pending`, sorted by time), it pauses, leaves full screen (the question is under the player) and
 * `onReach` names it. While `open` is set, any play is paused again until the question is done.
 */
export interface CheckpointWatch {
  pending: { id: string; atSec: number }[];
  open: string | null;
  onReach: (id: string) => void;
}

/** What the lesson can ask of the player: go on, or rewatch a part (no skipping ahead of it meanwhile). */
export interface PlayerControls {
  play: () => void;
  rewatch: (fromSec: number) => void;
}

/**
 * Listens to an embedded YouTube player through postMessage (no YouTube API script, so the CSP
 * doesn't change): reports the end of the video and, with `onPosition`, saves where the student
 * is (position-tracker.ts), including when they leave the page (keepalive) or the lesson. With
 * `trackWatched` the saves carry the stretches really played; with `guard` see WatchGuard.
 * Active while `active` is true and the iframe is mounted; `key` restarts it (another video).
 */
export function useYouTubePlayer(
  frame: RefObject<HTMLIFrameElement | null>,
  key: string,
  active: boolean,
  handlers: { onEnded?: () => void; onPosition?: SavePosition; trackWatched?: boolean; guard?: WatchGuard | null; checkpoints?: CheckpointWatch | null; onFirstPlay?: () => void },
): RefObject<PlayerControls | null> {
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
    const tracker = createPositionTracker((body, opts) => latest.current.onPosition?.(body, opts), undefined, undefined, Boolean(latest.current.trackWatched));
    const command = (func: Parameters<typeof youtubeCommand>[0], args: unknown[] = []) => el.contentWindow?.postMessage(youtubeCommand(func, args), YOUTUBE_EMBED_ORIGIN);
    let playing = false;
    // After a wrong answer: the furthest second they may be at while rewatching (it moves on as they play).
    let lock: number | null = null;
    // Set by play/rewatch until the page has closed the question (and, for a rewatch, the player
    // reports the earlier second): messages already on their way must not reopen it.
    let released = false;
    let seekingTo: number | null = null;
    controls.current = {
      play: () => {
        lock = null;
        released = true;
        command('playVideo');
      },
      rewatch: (fromSec) => {
        lock = fromSec;
        released = true;
        seekingTo = fromSec;
        command('seekTo', [fromSec, true]);
        command('playVideo');
      },
    };
    const pauseAway = () => {
      const guard = latest.current.guard;
      if (!guard || !playing) return;
      command('pauseVideo');
      playing = false;
      guard.onAway();
    };
    let playReported = false;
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
      if (!info) return;
      tracker.update(info);
      if (info.playerState === PLAYER_STATE.PLAYING && !playReported) {
        playReported = true;
        latest.current.onFirstPlay?.();
      }
      if (info.playerState !== undefined) playing = info.playerState === PLAYER_STATE.PLAYING;
      const guard = latest.current.guard;
      if (guard) {
        const frontier = lock ?? Math.max(guard.maxReachedSec, tracker.furthest());
        if (seekingTo === null && info.currentTime !== undefined && info.currentTime > frontier + WATCH_SKIP_TOLERANCE_SEC) {
          command('seekTo', [frontier, true]);
          guard.onSkipBlocked();
        } else if (lock !== null && info.currentTime !== undefined && playing && info.currentTime <= lock + 3) {
          // Played on (2x at most between two reports): small seeks ahead don't move it.
          lock = Math.max(lock, info.currentTime);
        }
        if (info.playbackRate !== undefined && info.playbackRate > WATCH_MAX_RATE) command('setPlaybackRate', [WATCH_MAX_RATE]);
      }
      const cps = latest.current.checkpoints;
      if (cps && released && cps.open === null && (seekingTo === null || (info.currentTime !== undefined && info.currentTime <= seekingTo + 2))) {
        released = false;
        seekingTo = null;
      }
      if (cps && !released) {
        if (cps.open !== null) {
          if (playing) {
            command('pauseVideo');
            playing = false;
          }
        } else if (info.currentTime !== undefined) {
          const due = cps.pending.find((c) => info.currentTime! >= c.atSec);
          if (due) {
            command('pauseVideo');
            playing = false;
            if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
            cps.onReach(due.id);
            return;
          }
        }
      }
      if (info.playerState === PLAYER_STATE.ENDED) latest.current.onEnded?.();
    };
    // Leaving the page (or hiding it: on phones that is often the last event a page gets).
    const onPageHide = () => tracker.flush(true);
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return;
      pauseAway();
      tracker.flush(true);
    };
    // Another window or app took the focus. A click into the video blurs the page too, but then
    // hasFocus() stays true (the iframe is part of it). Once the focus is inside the iframe the
    // page gets no blur when they switch app, so it is also checked every second while playing.
    const onBlur = () => setTimeout(() => !document.hasFocus() && pauseAway(), 0);
    const focusCheck = setInterval(() => playing && !document.hasFocus() && pauseAway(), 1000);
    el.addEventListener('load', onLoad);
    window.addEventListener('message', onMessage);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      // Another lesson, or another page of the app: the page stays, so a normal request will do.
      tracker.flush(false);
      el.removeEventListener('load', onLoad);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('blur', onBlur);
      clearInterval(focusCheck);
      document.removeEventListener('visibilitychange', onVisibility);
      controls.current = null;
    };
  }, [frame, key, active]);
  return controls;
}
