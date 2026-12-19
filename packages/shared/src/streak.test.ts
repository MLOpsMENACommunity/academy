import { describe, expect, it } from 'vitest';
import { computeStreak, streakDay, streakMilestonesReached } from './streak';
import { addDays } from './study-plan';

// 2026-12-16 is a Wednesday; its week runs Sunday 13 to Saturday 19 December.
const today = '2026-12-16';
const days = (...offsets: number[]) => offsets.map((o) => addDays(today, -o));

describe('computeStreak', () => {
  it('is zero with no learning', () => {
    const s = computeStreak([], today);
    expect(s.current).toBe(0);
    expect(s.todayDone).toBe(false);
    expect(s.freezeAvailable).toBe(true);
    expect(s.week.map((d) => d.state)).toEqual(['missed', 'missed', 'missed', 'missed', 'missed', 'missed', 'today']);
  });

  it('counts days in a row including today', () => {
    const s = computeStreak(days(0, 1, 2), today);
    expect(s.current).toBe(3);
    expect(s.todayDone).toBe(true);
    expect(s.nextMilestone).toBe(7);
  });

  it('keeps yesterday\'s streak while today is not done yet', () => {
    const s = computeStreak(days(1, 2), today);
    expect(s.current).toBe(2);
    expect(s.todayDone).toBe(false);
    expect(s.week.at(-1)!.state).toBe('today');
    expect(s.freezeAvailable).toBe(true);
  });

  it('covers one missed day a week with a freeze', () => {
    // Tuesday 15 missed, Monday 14 and Sunday 13 done.
    const s = computeStreak(days(0, 2, 3), today);
    expect(s.current).toBe(3);
    expect(s.week.find((d) => d.day === '2026-12-15')!.state).toBe('frozen');
    expect(s.freezeAvailable).toBe(false);
  });

  it('ends at a second missed day in the same week', () => {
    // Tuesday 15 and Monday 14 missed: one freeze only.
    const s = computeStreak(days(0, 3, 4), today);
    expect(s.current).toBe(1);
    expect(s.week.filter((d) => d.state === 'frozen')).toEqual([]);
    expect(s.freezeAvailable).toBe(true);
  });

  it('allows one freeze in each week across a week boundary', () => {
    // Today Monday 2026-12-21: Sunday 20 (new week) and Saturday 19 (old week) missed, Friday 18 done.
    const s = computeStreak(['2026-12-18', '2026-12-17'], '2026-12-21');
    expect(s.current).toBe(2);
    expect(s.week.filter((d) => d.state === 'frozen').map((d) => d.day)).toEqual(['2026-12-19', '2026-12-20']);
  });

  it('gives back a freeze that protects nothing', () => {
    const s = computeStreak(days(5), today);
    expect(s.current).toBe(0);
    expect(s.week.some((d) => d.state === 'frozen')).toBe(false);
  });

  it('ignores duplicates and order', () => {
    expect(computeStreak([...days(2, 0, 1), ...days(0, 1)], today).current).toBe(3);
  });

  it('stops at the lookback', () => {
    const many = Array.from({ length: 50 }, (_, i) => addDays(today, -i));
    expect(computeStreak(many, today, 10).current).toBe(10);
  });
});

describe('streak helpers', () => {
  it('uses Cairo calendar days', () => {
    // 23:30 UTC on 15 Dec is 01:30 on 16 Dec in Cairo.
    expect(streakDay(new Date('2026-12-15T23:30:00Z'))).toBe('2026-12-16');
  });

  it('lists the milestones reached', () => {
    expect(streakMilestonesReached(6)).toEqual([]);
    expect(streakMilestonesReached(30)).toEqual(['streak-7', 'streak-30']);
    expect(computeStreak(Array.from({ length: 120 }, (_, i) => addDays(today, -i)), today).nextMilestone).toBeNull();
  });
});
