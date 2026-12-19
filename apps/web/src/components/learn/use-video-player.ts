'use client';

import type { VideoClip } from '@academy/shared';
import { useEffect, useRef, type RefObject } from 'react';
import { clipPlayer } from './clip-player';
import { createWatchSession, type PlayerControls, type WatchHandlers } from './watch-session';
import { PLAYER_STATE, type PlayerInfo } from './youtube-messages';

/** What a <video> element knows right now, in the shape the watch session reads. */
export function videoInfo(el: Pick<HTMLVideoElement, 'currentTime' | 'duration' | 'paused' | 'ended' | 'playbackRate'>): PlayerInfo {
  return {
    currentTime: el.currentTime,
    duration: Number.isFinite(el.duration) ? el.duration : 0,
    playerState: el.ended ? PLAYER_STATE.ENDED : el.paused ? PLAYER_STATE.PAUSED : PLAYER_STATE.PLAYING,
    playbackRate: el.playbackRate,
  };
}

/** The element's events that can change what the session must know. */
const VIDEO_EVENTS = ['loadedmetadata', 'timeupdate', 'play', 'playing', 'pause', 'seeking', 'seeked', 'ratechange', 'ended'] as const;

/**
 * The same lesson rules as useYouTubePlayer (watch-session.ts), for a video the academy hosts
 * itself, played in a plain <video> element: saves the position and the stretches really played,
 * sends back seeks past what was watched, caps the speed at 2x, pauses at video questions and
 * when the student leaves the page. Active while `active` is true and the element is mounted;
 * `key` restarts it (another video).
 */
export function useVideoPlayer(
  video: RefObject<HTMLVideoElement | null>,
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
    const el = video.current;
    if (!active || !el) return;
    const part = clipPlayer(
      {
        play: () => void el.play().catch(() => undefined),
        pause: () => el.pause(),
        seek: (sec) => {
          el.currentTime = sec;
        },
        setRate: (rate) => {
          el.playbackRate = rate;
        },
        exitFullscreen: () => {
          if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
          // iPhone Safari plays a <video> full screen on its own, outside the Fullscreen API.
          const ios = el as HTMLVideoElement & { webkitDisplayingFullscreen?: boolean; webkitExitFullscreen?: () => void };
          if (ios.webkitDisplayingFullscreen) ios.webkitExitFullscreen?.();
        },
      },
      clipStart === null ? null : { startSec: clipStart, endSec: clipEnd },
    );
    const session = createWatchSession(part.driver, () => latest.current);
    controls.current = session.controls;
    const report = () => session.onInfo(part.map(videoInfo(el)));
    const end = session.start();
    VIDEO_EVENTS.forEach((e) => el.addEventListener(e, report));
    return () => {
      end();
      VIDEO_EVENTS.forEach((e) => el.removeEventListener(e, report));
      controls.current = null;
    };
  }, [video, key, active, clipStart, clipEnd]);
  return controls;
}
