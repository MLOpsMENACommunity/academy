import { describe, expect, it } from 'vitest';
import { lessonPositionSchema } from './resume';
import { addWatched, mergeRanges, parseStoredRanges, rangesTotal, watchedEnough, watchedPercent, WATCH_MAX_RANGES } from './watch';

describe('mergeRanges', () => {
  it('sorts and joins overlapping or touching stretches', () => {
    expect(mergeRanges([[30, 40], [0, 10], [10, 20], [35, 50], [60, 61]])).toEqual([[0, 20], [30, 50], [60, 61]]);
  });
  it('drops empty or reversed stretches and rounds outwards', () => {
    expect(mergeRanges([[5, 5], [9, 3], [1.4, 2.2]])).toEqual([[1, 3]]);
  });
  it('keeps at most WATCH_MAX_RANGES, joining the closest', () => {
    const many = Array.from({ length: WATCH_MAX_RANGES + 3 }, (_, i) => [i * 10, i * 10 + 5] as [number, number]);
    expect(mergeRanges(many)).toHaveLength(WATCH_MAX_RANGES);
  });
});

describe('addWatched', () => {
  it('credits played stretches within what the time could play', () => {
    const r = addWatched([[0, 100]], [[100, 120]], 600, 15);
    expect(r).toMatchObject({ accepted: true, watchedSec: 120, maxReachedSec: 120, ranges: [[0, 120]] });
  });
  it('counts a stretch watched twice once', () => {
    expect(addWatched([[0, 100]], [[50, 90]], 600, 40).watchedSec).toBe(100);
  });
  it('refuses more than 2x the elapsed time plus slack (a forged save)', () => {
    const r = addWatched([[0, 10]], [[10, 600]], 600, 15);
    expect(r).toMatchObject({ accepted: false, watchedSec: 10, ranges: [[0, 10]] });
  });
  it('allows the slack on the first save', () => {
    expect(addWatched([], [[0, 30]], 600, null).accepted).toBe(true);
    expect(addWatched([], [[0, 31]], 600, null).accepted).toBe(false);
  });
  it('cuts stretches at the video length', () => {
    expect(addWatched([[0, 590]], [[590, 620]], 600, 15).ranges).toEqual([[0, 600]]);
  });
});

describe('watchedEnough / watchedPercent', () => {
  it('needs 95% of a known length', () => {
    expect(watchedEnough(570, 600)).toBe(true);
    expect(watchedEnough(569, 600)).toBe(false);
    expect(watchedEnough(570, null)).toBe(false);
    expect(watchedPercent(300, 600)).toBe(50);
    expect(watchedPercent(700, 600)).toBe(100);
    expect(watchedPercent(10, null)).toBe(0);
  });
});

describe('parseStoredRanges', () => {
  it('reads back stored JSON and ignores junk', () => {
    expect(parseStoredRanges([[0, 10], 'x', [5, 20], [1]])).toEqual([[0, 20]]);
    expect(parseStoredRanges(null)).toEqual([]);
    expect(rangesTotal(parseStoredRanges([[0, 10], [20, 25]]))).toBe(15);
  });
});

describe('lessonPositionSchema watched', () => {
  it('accepts stretches and refuses reversed ones', () => {
    expect(lessonPositionSchema.safeParse({ positionSec: 10, watched: [[0, 10]] }).success).toBe(true);
    expect(lessonPositionSchema.safeParse({ positionSec: 10, watched: [[10, 0]] }).success).toBe(false);
  });
});
