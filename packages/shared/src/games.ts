import { z } from 'zod';
import { COURSE_TIMEZONE } from './points';

/**
 * Quiz games: a solo speed round, a daily challenge (the same questions for everyone in the
 * course that day) and live games a host runs in a session (players join with a PIN, like
 * Kahoot). Questions come from the course's quizzes marked "Use in games" (single choice and
 * true/false only). The rules here are pure so the API, the web app and the tests share them.
 */

export const GAME_MODES = ['SPEED', 'DAILY'] as const;
export type GameMode = (typeof GAME_MODES)[number];
export const LIVE_GAME_STATUSES = ['LOBBY', 'QUESTION', 'REVEAL', 'ENDED'] as const;
export type LiveGameStatus = (typeof LIVE_GAME_STATUSES)[number];

export const GAME_RULES = {
  SPEED: { questions: 10, seconds: 20 },
  DAILY: { questions: 5, seconds: 30 },
} as const satisfies Record<GameMode, { questions: number; seconds: number }>;

/** Fewer questions than this in the course's game pool: the games stay closed. */
export const GAME_MIN_QUESTIONS = 5;
/** Course points from solo games (speed rounds and the daily challenge together) per Cairo day. */
export const GAME_DAILY_POINTS_CAP = 20;
/** Speed rounds a student may start per course per Cairo day (the rest are refused, 429). */
export const SPEED_ROUNDS_PER_DAY = 20;
/** Live game course points: one per right answer, plus a podium bonus. */
export const LIVE_PODIUM_BONUS = [10, 6, 3] as const;
export const LIVE_GAME_QUESTIONS = { min: 3, max: 30, default: 10 } as const;
export const LIVE_GAME_SECONDS = { min: 10, max: 60, default: 20 } as const;
export const LIVE_GAME_MAX_PLAYERS = 500;
/** A live game left without a move for this long ends by itself. */
export const LIVE_GAME_IDLE_MIN = 60;
/** Answers this late after the deadline still count (slow networks). */
export const ANSWER_GRACE_MS = 1_500;

/**
 * Points for one answer, the Kahoot way: up to 1,000 for a right answer, less the longer it
 * took (never under 500), plus 100 for each answer in a row before it (at most 500). Wrong or
 * late: 0.
 */
export function answerPoints(
  correct: boolean,
  ms: number,
  limitMs: number,
  streakBefore: number,
): number {
  if (!correct || ms > limitMs + ANSWER_GRACE_MS) return 0;
  const used = Math.min(1, Math.max(0, ms) / limitMs);
  return Math.round(1000 * (1 - used / 2)) + Math.min(500, Math.max(0, streakBefore) * 100);
}

/** The Cairo calendar date of an instant, YYYY-MM-DD: the daily challenge changes at Cairo midnight. */
export function gameDayKey(at: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: COURSE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The day before a YYYY-MM-DD key. */
export function previousDayKey(key: string): string {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** How many days in a row end at `today` (or yesterday, while today isn't played yet). */
export function dayStreak(playedKeys: readonly string[], today: string): number {
  const set = new Set(playedKeys);
  let day = set.has(today) ? today : previousDayKey(today);
  let n = 0;
  while (set.has(day)) {
    n++;
    day = previousDayKey(day);
  }
  return n;
}

/** A small, fast seeded generator (mulberry32) from a string. */
function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * `n` ids picked from `ids` in a shuffled order. With a seed the pick is the same every time
 * (the daily challenge: same course and day, same questions); without one it is random.
 */
export function pickQuestions(ids: readonly string[], n: number, seed?: string): string[] {
  const rand = seed === undefined ? Math.random : seeded(seed);
  const out = [...ids].sort();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out.slice(0, Math.max(0, n));
}

/** Course points a live game player earns: one per right answer, plus the podium bonus. */
export function livePoints(correct: number, rank: number | null): number {
  return (
    correct +
    (rank !== null && rank >= 1 && rank <= LIVE_PODIUM_BONUS.length
      ? LIVE_PODIUM_BONUS[rank - 1]!
      : 0)
  );
}

// ------------------------------------------------------------------ requests

export const gameAnswerSchema = z.object({ optionId: z.string().min(1).max(40) });
export type GameAnswerInput = z.infer<typeof gameAnswerSchema>;

export const liveGameCreateSchema = z.object({
  questions: z
    .number()
    .int()
    .min(LIVE_GAME_QUESTIONS.min)
    .max(LIVE_GAME_QUESTIONS.max)
    .default(LIVE_GAME_QUESTIONS.default),
  seconds: z
    .number()
    .int()
    .min(LIVE_GAME_SECONDS.min)
    .max(LIVE_GAME_SECONDS.max)
    .default(LIVE_GAME_SECONDS.default),
});
export type LiveGameCreateInput = z.infer<typeof liveGameCreateSchema>;

export const liveGameJoinSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, 'Enter the 6-digit PIN'),
});
export type LiveGameJoinInput = z.infer<typeof liveGameJoinSchema>;

export const liveGameAnswerSchema = z.object({
  index: z.number().int().min(0).max(LIVE_GAME_QUESTIONS.max),
  optionId: z.string().min(1).max(40),
});
export type LiveGameAnswerInput = z.infer<typeof liveGameAnswerSchema>;

export const LIVE_HOST_ACTIONS = ['START', 'NEXT', 'REVEAL', 'END'] as const;
export const liveGameActionSchema = z.object({ action: z.enum(LIVE_HOST_ACTIONS) });
export type LiveGameAction = z.infer<typeof liveGameActionSchema>['action'];

// ------------------------------------------------------------------ responses

export interface GameOptionDto {
  id: string;
  labelEn: string;
  labelAr: string;
}

/** A question as a player sees it: never the answer. */
export interface GameQuestionDto {
  promptEn: string;
  promptAr: string;
  kind: 'SINGLE' | 'TRUE_FALSE';
  options: GameOptionDto[];
}

export interface GameAnswerResultDto {
  correct: boolean;
  /** Late answers count as wrong. */
  late: boolean;
  points: number;
  correctOptionIds: string[];
  explanationEn: string | null;
  explanationAr: string | null;
  score: number;
  streak: number;
  finished: boolean;
  /** Course points the finished round added (after the daily cap); null until finished. */
  pointsEarned: number | null;
}

export interface GameBoardRowDto {
  rank: number;
  name: string;
  score: number;
  me: boolean;
}

export interface GameRoundDto {
  id: string;
  mode: GameMode;
  /** 0-based; equals total when finished. */
  index: number;
  total: number;
  seconds: number;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  finished: boolean;
  /** The current question while the round runs. */
  question: GameQuestionDto | null;
  /** Milliseconds left on the current question by the server's clock. */
  msLeft: number | null;
}

export interface GamesHomeDto {
  course: { slug: string; titleEn: string; titleAr: string };
  poolSize: number;
  enabled: boolean;
  /** Students who may play (not a previewing admin). */
  canPlay: boolean;
  speed: {
    seconds: number;
    questions: number;
    best: number | null;
    roundsToday: number;
    board: GameBoardRowDto[];
  };
  daily: {
    dayKey: string;
    seconds: number;
    questions: number;
    /** Today's round, if started. */
    round: { id: string; finished: boolean; score: number; correctCount: number } | null;
    streak: number;
    board: GameBoardRowDto[];
  };
  pointsToday: number;
  pointsCap: number;
  /** An open live game of this course to join, if any. */
  liveGame: { pin: string; status: LiveGameStatus } | null;
}

export interface LiveRevealDto {
  correctOptionIds: string[];
  /** How many picked each option, by option id. */
  counts: Record<string, number>;
  explanationEn: string | null;
  explanationAr: string | null;
}

/** What every screen of a live game shows (pushed over server-sent events). */
export interface LiveGameStateDto {
  id: string;
  pin: string;
  course: { slug: string; titleEn: string; titleAr: string };
  status: LiveGameStatus;
  index: number;
  total: number;
  seconds: number;
  /** ISO: when the current question closes. */
  deadline: string | null;
  serverNow: string;
  question: GameQuestionDto | null;
  reveal: LiveRevealDto | null;
  players: number;
  answered: number;
  /** Top 5 (the podium when ended). */
  board: { rank: number; name: string; score: number }[];
}

export interface LivePlayerDto {
  name: string;
  score: number;
  rank: number;
  streak: number;
  correct: number;
  /** This player's answer to the current question, if any. */
  answer: {
    index: number;
    optionId: string;
    correct: boolean | null;
    points: number | null;
  } | null;
}

export interface LiveHostDto extends LiveGameStateDto {
  /** Lobby: everyone who joined (newest first, up to 100). */
  names: string[];
  poolSize: number;
}
