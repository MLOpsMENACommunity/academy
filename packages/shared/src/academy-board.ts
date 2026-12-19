import { z } from 'zod';
import { zonedTimeToUtc } from './speakers';
import { DEFAULT_TIMEZONE } from './time';

/**
 * The academy-wide leaderboard: course points from every course added together.
 * "This month" counts points earned in the Cairo calendar month; "all time" counts them all.
 * Separate consent from the course boards: a student is named here only if they turned
 * "Show me on the academy leaderboard" on (off by default).
 */
export const ACADEMY_BOARD_SCOPES = ['month', 'all'] as const;
export type AcademyBoardScope = (typeof ACADEMY_BOARD_SCOPES)[number];
/** Rows on the board. */
export const ACADEMY_BOARD_SIZE = 25;

export const academyBoardQuerySchema = z.object({ scope: z.enum(ACADEMY_BOARD_SCOPES).default('month') });
export type AcademyBoardQuery = z.infer<typeof academyBoardQuerySchema>;
export const academyBoardOptInSchema = z.object({ show: z.boolean() });

/** The Cairo calendar month an instant falls in, as UTC instants [start, end). */
export function cairoMonthRange(at: Date, timeZone = DEFAULT_TIMEZONE): { start: Date; end: Date } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric' }).formatToParts(at);
  const y = Number(parts.find((p) => p.type === 'year')?.value);
  const m = Number(parts.find((p) => p.type === 'month')?.value);
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  return { start: zonedTimeToUtc(y, m, 1, 0, 0, timeZone), end: zonedTimeToUtc(next.y, next.m, 1, 0, 0, timeZone) };
}

export interface AcademyBoardRowDto {
  rank: number;
  /** First name + last initial. */
  name: string;
  points: number;
  /** How many courses the points came from. */
  courses: number;
  me: boolean;
}

export interface AcademyBoardDto {
  scope: AcademyBoardScope;
  /** The month counted (month scope), else null. */
  month: { start: string; end: string } | null;
  rows: AcademyBoardRowDto[];
  /** Only the requester sees this: their points and where they stand (or would stand). */
  me: { rank: number | null; points: number; show: boolean };
  /** Students who chose to be shown. */
  participants: number;
}
