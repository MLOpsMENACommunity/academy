import { COURSE_TIMEZONE } from './points';
import { addDays, localIsoDate, weekdayOf } from './study-plan';

/**
 * Learning streak (FEATURES.md 8.2): the number of days in a row a student learned something.
 * Pure and derived: the API collects the instants of the student's own learning actions (a lesson
 * completed, a quiz or assignment submitted, a live session attended, a game played) and this
 * turns them into a streak. Nothing is stored, so there is nothing to back-fill or clean up.
 *
 * Rules:
 *   - Days are calendar days in the academy's time zone (Cairo), like course weeks.
 *   - Today counts once something is done today; until then the streak still stands from yesterday.
 *   - Freeze: one missed day per week (weeks run Sunday to Saturday) is covered automatically and
 *     keeps the streak alive without adding to it. A second missed day in the same week ends it.
 *     Freezes are free and never sold.
 *   - Milestones (7, 30, 100 days) award a badge once per student.
 */

export const STREAK_TIMEZONE = COURSE_TIMEZONE;
/** How far back the API looks for learning days. Longer streaks are shown as this many days at most. */
export const STREAK_LOOKBACK_DAYS = 400;
/** Missed days a week that a freeze covers. */
export const STREAK_FREEZES_PER_WEEK = 1;
/** Streak lengths that award a badge, with the badge's code. */
export const STREAK_MILESTONES = [
  { days: 7, code: 'streak-7' },
  { days: 30, code: 'streak-30' },
  { days: 100, code: 'streak-100' },
] as const;
/** Ledger source types written by quiz games: playing a game counts as a learning day. */
export const STREAK_POINTS_SOURCES = ['GAME_DAY', 'LIVE_GAME'] as const;

export type StreakDayState = 'done' | 'frozen' | 'missed' | 'today';

export interface StreakDayDto {
  /** YYYY-MM-DD in the academy's time zone. */
  day: string;
  state: StreakDayState;
}

export interface StreakDto {
  /** Days in a row with learning (frozen days don't add). */
  current: number;
  /** Something was done today. */
  todayDone: boolean;
  /** A freeze is still free this week. */
  freezeAvailable: boolean;
  /** The last 7 days, oldest first, ending today. */
  week: StreakDayDto[];
  /** The next milestone to reach, or null after the last one. */
  nextMilestone: number | null;
}

/** The calendar day (YYYY-MM-DD) of an instant in the academy's time zone. */
export function streakDay(at: Date, tz = STREAK_TIMEZONE): string {
  return localIsoDate(at, tz);
}

/** The Sunday that starts the week of a day key. */
function weekStart(day: string): string {
  return addDays(day, -weekdayOf(day));
}

/**
 * The streak from the days with learning. `activeDays` are day keys (any order, duplicates fine).
 * Walks back from today: a done day adds one, a missed day is frozen if its week has a freeze left,
 * otherwise the streak ends there. Freezes before the oldest counted day are given back.
 */
export function computeStreak(activeDays: Iterable<string>, today: string, lookback = STREAK_LOOKBACK_DAYS): StreakDto {
  const done = new Set(activeDays);
  const todayDone = done.has(today);
  const frozen = new Set<string>();
  const usedPerWeek = new Map<string, number>();
  let current = 0;
  let oldestDone: string | null = null;

  for (let i = todayDone ? 0 : 1; i < lookback; i++) {
    const day = addDays(today, -i);
    if (done.has(day)) {
      current++;
      oldestDone = day;
      continue;
    }
    const wk = weekStart(day);
    const used = usedPerWeek.get(wk) ?? 0;
    if (used >= STREAK_FREEZES_PER_WEEK) break;
    usedPerWeek.set(wk, used + 1);
    frozen.add(day);
  }
  // A freeze only counts between learning days: drop the ones older than the oldest done day.
  for (const day of [...frozen]) {
    if (!oldestDone || day < oldestDone) {
      frozen.delete(day);
      const wk = weekStart(day);
      usedPerWeek.set(wk, (usedPerWeek.get(wk) ?? 1) - 1);
    }
  }
  if (current === 0) frozen.clear();

  const thisWeek = weekStart(today);
  const freezeAvailable = (usedPerWeek.get(thisWeek) ?? 0) < STREAK_FREEZES_PER_WEEK;
  const week: StreakDayDto[] = [];
  for (let i = 6; i >= 0; i--) {
    const day = addDays(today, -i);
    const state: StreakDayState = done.has(day) ? 'done' : frozen.has(day) ? 'frozen' : i === 0 ? 'today' : 'missed';
    week.push({ day, state });
  }
  const nextMilestone = STREAK_MILESTONES.find((m) => m.days > current)?.days ?? null;
  return { current, todayDone, freezeAvailable, week, nextMilestone };
}

/** The milestone badge codes a streak of this length has reached. */
export function streakMilestonesReached(current: number): string[] {
  return STREAK_MILESTONES.filter((m) => current >= m.days).map((m) => m.code);
}
