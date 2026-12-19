import { z } from 'zod';
import { COURSE_TIMEZONE } from './points';

/**
 * Quiz games: a solo speed round, a daily challenge (the same questions for everyone in the
 * course that day) and live games a host runs in a session (players join with a PIN, like
 * Kahoot). Questions come from the course's quizzes marked "Use in games" (single choice and
 * true/false only). The rules here are pure so the API, the web app and the tests share them.
 */

export const GAME_MODES = ['SPEED', 'DAILY', 'CUP'] as const;
export type GameMode = (typeof GAME_MODES)[number];
export const LIVE_GAME_STATUSES = ['LOBBY', 'QUESTION', 'REVEAL', 'ENDED'] as const;
export type LiveGameStatus = (typeof LIVE_GAME_STATUSES)[number];

export const GAME_RULES = {
  SPEED: { questions: 10, seconds: 20 },
  DAILY: { questions: 5, seconds: 30 },
  CUP: { questions: 15, seconds: 20 },
} as const satisfies Record<GameMode, { questions: number; seconds: number }>;

/**
 * The Friday Cup: once a week (Friday, Cairo time) every student of the course plays the same
 * 15 questions, one try. When Friday is over, the top three get course points (on top of the
 * usual points for right answers).
 */
export const CUP_WEEKDAY = 5;
export const CUP_PRIZES = [15, 10, 5] as const;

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
/** Team mode: 0 = everyone for themselves, or 2-4 teams (players go to the smallest team). */
export const LIVE_GAME_TEAMS = [0, 2, 3, 4] as const;
/** Quick polls and word clouds between questions: no points, just the room's view. */
export const LIVE_POLL_KINDS = ['POLL', 'WORDS'] as const;
export type LivePollKind = (typeof LIVE_POLL_KINDS)[number];
export const LIVE_POLL_LIMITS = {
  prompt: 140,
  option: 60,
  options: 4,
  word: 30,
  cloud: 40,
} as const;
/** Up to 9 options can be ticked in a multiple-select question. */
export const MAX_PICKS = 9;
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

/** The day after a YYYY-MM-DD key. */
export function nextDayKey(key: string): string {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Whether a YYYY-MM-DD key is a Friday (the Cup's day). */
export function isCupDay(key: string): boolean {
  return new Date(`${key}T12:00:00Z`).getUTCDay() === CUP_WEEKDAY;
}

/** This week's Cup day: today when it is Friday, else the coming Friday. */
export function nextCupDay(today: string): string {
  let d = today;
  while (!isCupDay(d)) d = nextDayKey(d);
  return d;
}

/** The last Cup that is over: the latest Friday before today. */
export function lastCupDay(today: string): string {
  let d = previousDayKey(today);
  while (!isCupDay(d)) d = previousDayKey(d);
  return d;
}

/** Cup prizes for a final board (sorted best first): equal scores share the place and the prize. */
export function cupPrizes(rows: readonly { userId: string; score: number }[]): { userId: string; points: number }[] {
  const out: { userId: string; points: number }[] = [];
  let rank = 0;
  let last: number | null = null;
  rows.forEach((r, i) => {
    if (r.score !== last) rank = i + 1;
    last = r.score;
    const points = r.score > 0 ? CUP_PRIZES[rank - 1] : undefined;
    if (points) out.push({ userId: r.userId, points });
  });
  return out;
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

/**
 * One option (single choice, true/false), several (multiple select: right only when exactly the
 * right set is ticked), or `none` when the time ran out.
 */
const picks = {
  optionId: z.string().min(1).max(40).optional(),
  optionIds: z.array(z.string().min(1).max(40)).min(1).max(MAX_PICKS).optional(),
};
const onePick = (v: { optionId?: string; optionIds?: string[] }) =>
  Boolean(v.optionId) !== Boolean(v.optionIds);
const pickMessage = { message: 'Send optionId or optionIds' };

/** The options a request picked, without duplicates. */
export function pickedIds(v: { optionId?: string; optionIds?: string[] }): string[] {
  return [...new Set(v.optionIds ?? (v.optionId ? [v.optionId] : []))];
}

/** Multiple select is right only when exactly the right options are ticked. */
export function isRightPick(picked: readonly string[], right: readonly string[]): boolean {
  return picked.length === right.length && right.every((id) => picked.includes(id));
}

export const gameAnswerSchema = z.object(picks).refine(onePick, pickMessage);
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
  teams: z
    .number()
    .int()
    .refine((n) => (LIVE_GAME_TEAMS as readonly number[]).includes(n), 'Pick 0, 2, 3 or 4 teams')
    .default(0),
});
export type LiveGameCreateInput = z.infer<typeof liveGameCreateSchema>;

export const liveGameJoinSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, 'Enter the 6-digit PIN'),
});
export type LiveGameJoinInput = z.infer<typeof liveGameJoinSchema>;

export const liveGameAnswerSchema = z
  .object({ index: z.number().int().min(0).max(LIVE_GAME_QUESTIONS.max), ...picks })
  .refine(onePick, pickMessage);
export type LiveGameAnswerInput = z.infer<typeof liveGameAnswerSchema>;

export const LIVE_HOST_ACTIONS = ['START', 'NEXT', 'REVEAL', 'END'] as const;
export const liveGameActionSchema = z.object({ action: z.enum(LIVE_HOST_ACTIONS) });
export type LiveGameAction = z.infer<typeof liveGameActionSchema>['action'];

const pollText = (max: number) => z.string().trim().min(1).max(max);
/** The host opens a quick poll (2-4 options) or a word cloud. */
export const livePollCreateSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('POLL'),
    prompt: pollText(LIVE_POLL_LIMITS.prompt),
    options: z.array(pollText(LIVE_POLL_LIMITS.option)).min(2).max(LIVE_POLL_LIMITS.options),
  }),
  z.object({ kind: z.literal('WORDS'), prompt: pollText(LIVE_POLL_LIMITS.prompt) }),
]);
export type LivePollCreateInput = z.infer<typeof livePollCreateSchema>;

export const LIVE_POLL_ACTIONS = ['CLOSE', 'CLEAR', 'HIDE_WORD'] as const;
export const livePollActionSchema = z.object({
  action: z.enum(LIVE_POLL_ACTIONS),
  word: z.string().max(LIVE_POLL_LIMITS.word).optional(),
});
export type LivePollActionInput = z.infer<typeof livePollActionSchema>;

/** A player's poll answer: the option's number, or a word or short phrase for a word cloud. */
export const livePollAnswerSchema = z
  .object({
    option: z
      .number()
      .int()
      .min(0)
      .max(LIVE_POLL_LIMITS.options - 1)
      .optional(),
    text: pollText(LIVE_POLL_LIMITS.word).optional(),
  })
  .refine((v) => (v.option === undefined) !== (v.text === undefined), {
    message: 'Send option or text',
  });
export type LivePollAnswerInput = z.infer<typeof livePollAnswerSchema>;

/** How a word-cloud answer is counted: lower case, single spaces, no edge punctuation. */
export function cloudWord(text: string): string {
  return text
    .toLocaleLowerCase()
    .replace(/[\s\u200f\u200e]+/g, ' ')
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '')
    .slice(0, LIVE_POLL_LIMITS.word);
}

/** Team scores are the average of the members' scores, so a big team doesn't win by size alone. */
export function teamScores(
  teams: number,
  players: readonly { team: number | null; score: number }[],
): { team: number; score: number; players: number }[] {
  const out = Array.from({ length: teams }, (_, team) => ({ team, score: 0, players: 0 }));
  for (const p of players) {
    if (p.team === null || p.team >= teams) continue;
    out[p.team]!.score += p.score;
    out[p.team]!.players += 1;
  }
  return out
    .map((t) => ({ ...t, score: t.players ? Math.round(t.score / t.players) : 0 }))
    .sort((a, b) => b.score - a.score || a.team - b.team);
}

/** The team a new player joins: the smallest, the first on a tie. */
export function smallestTeam(teams: number, sizes: readonly number[]): number {
  let best = 0;
  for (let t = 1; t < teams; t++) if ((sizes[t] ?? 0) < (sizes[best] ?? 0)) best = t;
  return best;
}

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
  /** MULTIPLE: tick every right option, then send. */
  kind: 'SINGLE' | 'TRUE_FALSE' | 'MULTIPLE';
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
  cup: {
    /** Today is Friday: the Cup is on. */
    open: boolean;
    /** Today when open, else the coming Friday. */
    dayKey: string;
    seconds: number;
    questions: number;
    prizes: number[];
    /** This Friday's round, if started. */
    round: { id: string; finished: boolean; score: number; correctCount: number } | null;
    /** Today's board while open. */
    board: GameBoardRowDto[];
    /** The last Cup's top of the board. */
    last: { dayKey: string; board: GameBoardRowDto[] } | null;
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
  /** Team mode: number of teams (0 = none) and, after a question and at the end, their scores. */
  teams: number;
  teamBoard: { team: number; score: number; players: number }[];
  /** A quick poll or word cloud the host opened (no points). */
  poll: LivePollDto | null;
}

export interface LivePollDto {
  id: string;
  kind: LivePollKind;
  prompt: string;
  options: string[];
  closed: boolean;
  answered: number;
  /** POLL: votes per option, in order. */
  counts: number[];
  /** WORDS: the most given answers (hidden ones left out). */
  words: { word: string; count: number }[];
}

/** One question in the host's end-of-game report, hardest first. */
export interface LiveReportRowDto {
  index: number;
  promptEn: string;
  promptAr: string;
  answered: number;
  right: number;
  /** The wrong option picked most, if anyone picked a wrong one. */
  topWrong: { labelEn: string; labelAr: string; count: number } | null;
}

export interface LivePlayerDto {
  name: string;
  score: number;
  rank: number;
  streak: number;
  correct: number;
  /** Team mode: this player's team (0-based). */
  team: number | null;
  /** Whether this player answered the open poll. */
  pollAnswered: boolean;
  /** This player's answer to the current question, if any. */
  answer: {
    index: number;
    optionIds: string[];
    correct: boolean | null;
    points: number | null;
  } | null;
}

export interface LiveHostDto extends LiveGameStateDto {
  /** Lobby: everyone who joined (newest first, up to 100). */
  names: { name: string; team: number | null }[];
  poolSize: number;
  /** When ended: every question, the most missed first. */
  report: LiveReportRowDto[] | null;
}

/** Teaching → Games: the course's recent live games. */
export interface LiveGameSummaryDto {
  id: string;
  createdAt: string;
  endedAt: string | null;
  status: LiveGameStatus;
  players: number;
  questions: number;
  teams: number;
}
