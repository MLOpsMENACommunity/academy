import type { VideoClip } from '@academy/shared';
import type { PlayerDriver } from './watch-session';
import { PLAYER_STATE, type PlayerInfo } from './youtube-messages';

/** How close to the part's end counts as its end (players stop a fraction of a second early). */
const END_MARGIN_SEC = 0.5;
/** How far before the part's start a playing video may be before it is brought back to the start. */
const BEFORE_START_TOLERANCE_SEC = 1;

/**
 * A lesson that plays only part of its video (video-clip.ts): the watch session (watch-session.ts)
 * sees the part as if it were the whole video, second 0 being the part's start. What the player
 * reports is shifted and cut to the part (`map`), and seeks asked of it are shifted back (`driver`).
 * Playing before the part's start is brought to the start; reaching its end pauses the video and
 * is reported once as the video's end. Without a clip both are passed through unchanged.
 */
export function clipPlayer(driver: PlayerDriver, clip: VideoClip | null): { driver: PlayerDriver; map: (info: PlayerInfo) => PlayerInfo } {
  if (!clip) return { driver, map: (info) => info };
  const start = clip.startSec;
  const end = clip.endSec;
  let ended = false;
  let playing = false;

  const clipped: PlayerDriver = {
    ...driver,
    seek: (sec) => {
      if (end === null || start + sec < end - END_MARGIN_SEC) ended = false;
      driver.seek(start + Math.max(0, sec));
    },
    play: () => {
      // Played again after the part's end: from the part's start, not on past its end.
      if (ended) {
        ended = false;
        driver.seek(start);
      }
      driver.play();
    },
  };

  const map = (info: PlayerInfo): PlayerInfo => {
    const out: PlayerInfo = { ...info };
    if (info.playerState !== undefined) playing = info.playerState === PLAYER_STATE.PLAYING;
    if (info.duration !== undefined && info.duration > 0) {
      out.duration = Math.max(0, (end === null ? info.duration : Math.min(end, info.duration)) - start);
    }
    let reachedEnd = info.playerState === PLAYER_STATE.ENDED;
    if (info.currentTime !== undefined) {
      const t = info.currentTime;
      if (end !== null && t >= end - END_MARGIN_SEC) {
        reachedEnd = true;
        out.currentTime = end - start;
      } else if (t < start - BEFORE_START_TOLERANCE_SEC) {
        // Only while playing: a seek on a video not started yet would start it by itself.
        if (playing) driver.seek(start);
        out.currentTime = 0;
      } else {
        out.currentTime = Math.max(0, t - start);
        if (ended && t < (end ?? Infinity) - 1) ended = false;
      }
    }
    if (reachedEnd) {
      if (!ended) {
        ended = true;
        if (playing) driver.pause();
        playing = false;
        out.playerState = PLAYER_STATE.ENDED;
      } else if (out.playerState !== undefined) {
        // Already reported: later reports of the stopped player are just "paused".
        out.playerState = PLAYER_STATE.PAUSED;
      }
    }
    return out;
  };

  return { driver: clipped, map };
}
