import { RESUME_MAX_SEC } from './resume';

/**
 * "Really watched" for self-paced lessons: the player reports the stretches of the video the
 * student played (a seek is never one), the server merges them per student and lesson, and the
 * lesson completes on its own once WATCH_REQUIRED_RATIO of the video has been played.
 */

/** Share of a video that must have been played for its lesson to complete. */
export const WATCH_REQUIRED_RATIO = 0.95;
/** The fastest playback speed that counts (YouTube offers up to 2x). */
export const WATCH_MAX_RATE = 2;
/** A save may credit at most this many seconds more than WATCH_MAX_RATE × the wall time since the last one. */
export const WATCH_CREDIT_SLACK_SEC = 30;
/** Ahead of the furthest point watched, a seek this far or more is sent back. */
export const WATCH_SKIP_TOLERANCE_SEC = 5;
/** Stretches kept per student and lesson; past it the closest ones are joined. */
export const WATCH_MAX_RANGES = 200;

/** A played stretch, [from, to) in whole seconds. */
export type WatchRange = [number, number];

/** Sorted, overlapping or touching stretches joined. Invalid ones dropped. */
export function mergeRanges(ranges: ReadonlyArray<readonly [number, number]>): WatchRange[] {
  const sorted = ranges
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a)
    .map(([a, b]) => [Math.max(0, Math.floor(a)), Math.ceil(b)] as WatchRange)
    .sort((x, y) => x[0] - y[0]);
  const out: WatchRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  while (out.length > WATCH_MAX_RANGES) {
    // Join the two stretches with the smallest gap between them.
    const gap = (i: number) => out[i]![0] - out[i - 1]![1];
    let best = 1;
    for (let i = 2; i < out.length; i++) if (gap(i) < gap(best)) best = i;
    out[best - 1]![1] = out[best]![1];
    out.splice(best, 1);
  }
  return out;
}

/** Seconds covered by merged stretches. */
export function rangesTotal(ranges: ReadonlyArray<readonly [number, number]>): number {
  return ranges.reduce((sum, [a, b]) => sum + (b - a), 0);
}

/** The stretches cut to [0, end). */
function clip(ranges: ReadonlyArray<readonly [number, number]>, end: number): WatchRange[] {
  return ranges.filter(([a]) => a < end).map(([a, b]) => [a, Math.min(b, end)] as WatchRange);
}

/** Reads a stored JSON value back as stretches; anything unexpected is ignored. */
export function parseStoredRanges(value: unknown): WatchRange[] {
  if (!Array.isArray(value)) return [];
  return mergeRanges(value.filter((r): r is [number, number] => Array.isArray(r) && r.length === 2 && typeof r[0] === 'number' && typeof r[1] === 'number'));
}

export interface WatchState {
  ranges: WatchRange[];
  /** Seconds of the video played (the merged stretches). */
  watchedSec: number;
  /** The furthest second reached by playing: the player sends a seek past it back here. */
  maxReachedSec: number;
}

/**
 * Adds what a save reports to what is stored. The new stretches are only kept when they add no
 * more than the time that passed could have played (WATCH_MAX_RATE × elapsed + slack): a forged
 * request can't complete a lesson faster than watching it. `elapsedSec` is null for the first save.
 */
export function addWatched(
  stored: WatchRange[],
  added: ReadonlyArray<readonly [number, number]>,
  durationSec: number | null,
  elapsedSec: number | null,
): WatchState & { accepted: boolean } {
  const end = durationSec && durationSec > 0 ? durationSec : RESUME_MAX_SEC;
  const before = clip(mergeRanges(stored), end);
  const after = clip(mergeRanges([...before, ...added]), end);
  const gained = rangesTotal(after) - rangesTotal(before);
  const allowance = WATCH_MAX_RATE * Math.max(0, elapsedSec ?? 0) + WATCH_CREDIT_SLACK_SEC;
  const accepted = gained <= allowance;
  const ranges = accepted ? after : before;
  return { ranges, watchedSec: rangesTotal(ranges), maxReachedSec: ranges.reduce((m, [, b]) => Math.max(m, b), 0), accepted };
}

/** Whether enough of the video has been played for the lesson to complete. */
export function watchedEnough(watchedSec: number, durationSec: number | null | undefined): boolean {
  return Boolean(durationSec && durationSec > 0 && watchedSec >= WATCH_REQUIRED_RATIO * durationSec);
}

/** Percent of the video played, 0 to 100 (0 when the length isn't known). */
export function watchedPercent(watchedSec: number, durationSec: number | null | undefined): number {
  if (!durationSec || durationSec <= 0) return 0;
  return Math.min(100, Math.floor((100 * watchedSec) / durationSec));
}
