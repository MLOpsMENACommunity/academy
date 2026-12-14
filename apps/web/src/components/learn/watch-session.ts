import { WATCH_MAX_RATE, WATCH_SKIP_TOLERANCE_SEC } from '@academy/shared';
import { createPositionTracker, type SavePosition } from './position-tracker';
import { PLAYER_STATE, type PlayerInfo } from './youtube-messages';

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

export interface WatchHandlers {
  onEnded?: () => void;
  onPosition?: SavePosition;
  trackWatched?: boolean;
  guard?: WatchGuard | null;
  checkpoints?: CheckpointWatch | null;
  /** Once, the first time the video plays (analytics: lesson video started). */
  onFirstPlay?: () => void;
}

/** How a session drives one kind of player (YouTube embed through postMessage, or a <video>). */
export interface PlayerDriver {
  play: () => void;
  pause: () => void;
  seek: (sec: number) => void;
  setRate: (rate: number) => void;
  /** Leaves full screen (the question shows under the player). */
  exitFullscreen: () => void;
}

/**
 * The rules of a lesson video, whatever plays it: the player reports what it knows (`onInfo`,
 * as PlayerInfo) and the session saves the position (position-tracker.ts), sends back seeks past
 * what was watched, caps the speed, pauses at video questions and when the student leaves the
 * page. `handlers()` gives the lesson's current handlers (they change on every render).
 * `start()` adds the page listeners and returns what removes them (and saves a last time).
 */
export function createWatchSession(driver: PlayerDriver, handlers: () => WatchHandlers) {
  const tracker = createPositionTracker((body, opts) => handlers().onPosition?.(body, opts), undefined, undefined, Boolean(handlers().trackWatched));
  let playing = false;
  // After a wrong answer: the furthest second they may be at while rewatching (it moves on as they play).
  let lock: number | null = null;
  // Set by play/rewatch until the page has closed the question (and, for a rewatch, the player
  // reports the earlier second): reports already on their way must not reopen it.
  let released = false;
  let seekingTo: number | null = null;

  const controls: PlayerControls = {
    play: () => {
      lock = null;
      released = true;
      driver.play();
    },
    rewatch: (fromSec) => {
      lock = fromSec;
      released = true;
      seekingTo = fromSec;
      driver.seek(fromSec);
      driver.play();
    },
  };

  const pauseAway = () => {
    const guard = handlers().guard;
    if (!guard || !playing) return;
    driver.pause();
    playing = false;
    guard.onAway();
  };

  let playReported = false;
  const onInfo = (info: PlayerInfo) => {
    tracker.update(info);
    if (info.playerState !== undefined) playing = info.playerState === PLAYER_STATE.PLAYING;
    if (playing && !playReported) {
      playReported = true;
      handlers().onFirstPlay?.();
    }
    const { guard, checkpoints: cps } = handlers();
    if (guard) {
      const frontier = lock ?? Math.max(guard.maxReachedSec, tracker.furthest());
      if (seekingTo === null && info.currentTime !== undefined && info.currentTime > frontier + WATCH_SKIP_TOLERANCE_SEC) {
        driver.seek(frontier);
        guard.onSkipBlocked();
        // The skipped-to second isn't where they are: no question is due because of it.
        return;
      } else if (lock !== null && info.currentTime !== undefined && playing && info.currentTime <= lock + 3) {
        // Played on (2x at most between two reports): small seeks ahead don't move it.
        lock = Math.max(lock, info.currentTime);
      }
      if (info.playbackRate !== undefined && info.playbackRate > WATCH_MAX_RATE) driver.setRate(WATCH_MAX_RATE);
    }
    if (cps && released && cps.open === null && (seekingTo === null || (info.currentTime !== undefined && info.currentTime <= seekingTo + 2))) {
      released = false;
      seekingTo = null;
    }
    if (cps && !released) {
      if (cps.open !== null) {
        if (playing) {
          driver.pause();
          playing = false;
        }
      } else if (info.currentTime !== undefined) {
        const due = cps.pending.find((c) => info.currentTime! >= c.atSec);
        if (due) {
          driver.pause();
          playing = false;
          driver.exitFullscreen();
          cps.onReach(due.id);
          return;
        }
      }
    }
    if (info.playerState === PLAYER_STATE.ENDED) handlers().onEnded?.();
  };

  const start = () => {
    // Leaving the page (or hiding it: on phones that is often the last event a page gets).
    const onPageHide = () => tracker.flush(true);
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return;
      pauseAway();
      tracker.flush(true);
    };
    // Another window or app took the focus. A click into an embedded player blurs the page too,
    // but then hasFocus() stays true (the iframe is part of it). Once the focus is inside an iframe
    // the page gets no blur when they switch app, so it is also checked every second while playing.
    const onBlur = () => setTimeout(() => !document.hasFocus() && pauseAway(), 0);
    const focusCheck = setInterval(() => playing && !document.hasFocus() && pauseAway(), 1000);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      // Another lesson, or another page of the app: the page stays, so a normal request will do.
      tracker.flush(false);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('blur', onBlur);
      clearInterval(focusCheck);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  };

  return { controls, onInfo, start };
}
