import { RESUME_MAX_SEC, RESUME_SAVE_EVERY_SEC, WATCH_MAX_RATE, mergeRanges, type LessonPositionInput, type WatchRange } from '@academy/shared';
import { PLAYER_STATE, type PlayerInfo } from './youtube-messages';

/** keepalive: the page is going away (pagehide, hidden tab), so the request must outlive it. */
export type SavePosition = (body: LessonPositionInput, opts: { keepalive: boolean }) => void;

/**
 * Decides when the player saves where the student is in the video: at most every 15 s while it
 * plays, at once on pause and at the end, and on flush() (leaving the page or the lesson).
 * Nothing is saved before the student has played the video in this visit, so opening a lesson
 * and leaving never overwrites where they stopped last time. An unchanged second isn't sent twice.
 *
 * With `trackWatched` (self-paced lessons) it also collects the stretches really played: two
 * reports while playing count as watched only when the video moved forward no faster than
 * WATCH_MAX_RATE allows for the time between them (a seek or a jump is never a stretch). Each save
 * sends the stretches collected since the previous one (`watched`), and `furthest()` is the
 * furthest second reached by playing in this visit.
 */
export function createPositionTracker(
  save: SavePosition,
  now: () => number = Date.now,
  everyMs = RESUME_SAVE_EVERY_SEC * 1000,
  trackWatched = false,
) {
  let time: number | null = null;
  let duration: number | null = null;
  let state: number | null = null;
  let played = false;
  let lastSaveAt = 0;
  let lastSaved: number | null = null;
  // Stretches played since the last save, and the previous report while playing.
  let pending: WatchRange[] = [];
  let sample: { t: number; at: number } | null = null;
  let furthest = 0;

  const watchedSinceLastSave = (): WatchRange[] => {
    const ranges = mergeRanges(pending.map(([a, b]) => [Math.round(a), Math.min(RESUME_MAX_SEC, Math.round(b))] as WatchRange)).slice(-50);
    pending = [];
    return ranges;
  };

  const flush = (keepalive = false): void => {
    if (!played || time === null) return;
    const positionSec = Math.min(RESUME_MAX_SEC, Math.max(0, Math.floor(time)));
    if (positionSec === lastSaved && !pending.length) return;
    lastSaved = positionSec;
    lastSaveAt = now();
    const d = duration === null ? 0 : Math.round(duration);
    const body: LessonPositionInput = d >= 1 && d <= RESUME_MAX_SEC ? { positionSec, durationSec: d } : { positionSec };
    const watched = trackWatched ? watchedSinceLastSave() : [];
    save(watched.length ? { ...body, watched } : body, { keepalive });
  };

  /** Counts the move from the previous report to this one when it was plain playback. */
  const record = (t: number): void => {
    const at = now();
    if (state === PLAYER_STATE.PLAYING && sample) {
      const moved = t - sample.t;
      const allowed = (WATCH_MAX_RATE * (at - sample.at)) / 1000 + 1.5;
      if (moved > 0 && moved <= allowed) {
        const last = pending[pending.length - 1];
        if (last && last[1] === sample.t) last[1] = t;
        else pending.push([sample.t, t]);
        furthest = Math.max(furthest, t);
      }
    }
    sample = state === PLAYER_STATE.PLAYING ? { t, at } : null;
  };

  return {
    furthest: (): number => furthest,
    update(info: PlayerInfo): void {
      if (info.currentTime !== undefined) time = info.currentTime;
      if (info.duration !== undefined && info.duration > 0) duration = info.duration;
      const changed = info.playerState !== undefined && info.playerState !== state;
      if (info.playerState !== undefined) state = info.playerState;
      if (trackWatched && info.currentTime !== undefined) record(info.currentTime);
      else if (trackWatched && changed) sample = state === PLAYER_STATE.PLAYING && time !== null ? { t: time, at: now() } : null;
      if (state === PLAYER_STATE.PLAYING && !played) {
        // The 15 s start from the first play, not from when the page opened.
        played = true;
        lastSaveAt = now();
        return;
      }
      if (!played) return;
      if (changed && (state === PLAYER_STATE.PAUSED || state === PLAYER_STATE.ENDED)) {
        // At the end the player may still report a second short of the duration: save the end.
        if (state === PLAYER_STATE.ENDED && duration !== null) time = Math.max(time ?? 0, duration);
        return flush();
      }
      if (state === PLAYER_STATE.PLAYING && now() - lastSaveAt >= everyMs) flush();
    },
    flush,
  };
}
