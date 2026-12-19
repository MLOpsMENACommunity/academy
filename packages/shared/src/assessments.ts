import { z } from 'zod';
import {
  ASSESSMENT_STATUSES,
  ASSESSMENT_TYPES,
  QUIZ_QUESTION_KINDS,
  REVEAL_POLICIES,
  SCORING_POLICIES,
  SUBMISSION_KINDS,
  type AssessmentStatus,
  type AssessmentType,
  type QuizQuestionKind,
  type RepoCheck,
  type RevealPolicy,
  type ScoringPolicy,
  type SubmissionKind,
} from './enums';

/**
 * Assessments: quizzes (auto-graded on the server), labs and assignments
 * (graded by the course team). The rules here are pure so the API, the web
 * app and the tests all use the same ones.
 */

// ------------------------------------------------------------------ limits

/** Questions per quiz (and per spreadsheet upload). */
export const MAX_QUESTIONS = 200;
export const MAX_OPTIONS = 10;
/** Seconds a quiz answer may arrive after the time limit (network, clock drift). */
export const QUIZ_GRACE_SECONDS = 60;
/** Per-question timer (Assessment.secondsPerQuestion): the shortest and longest time a question may get. */
export const MIN_SECONDS_PER_QUESTION = 10;
export const MAX_SECONDS_PER_QUESTION = 600;
/** Seconds an answer to a timed question may arrive after its countdown (network, clock drift). */
export const PACED_GRACE_SECONDS = 3;

// ------------------------------------------------------------------ URLs

/**
 * `https://github.com/<owner>/<repo>` (www., a trailing slash, `.git` and deeper
 * paths such as /tree/main are tolerated) → `{ owner, repo }`; anything else → null.
 */
export function parseGithubRepoUrl(value: string): { owner: string; repo: string } | null {
  let u: URL;
  try {
    u = new URL(value.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  if (u.hostname !== 'github.com' && u.hostname !== 'www.github.com') return null;
  const [owner, rawRepo] = u.pathname.split('/').filter(Boolean);
  if (!owner || !rawRepo) return null;
  const repo = rawRepo.replace(/\.git$/i, '');
  // GitHub's own rules: owners are alphanumeric with single inner dashes (≤39); repos [\w.-] (≤100).
  if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(owner)) return null;
  if (!/^[\w.-]{1,100}$/.test(repo) || repo === '.' || repo === '..') return null;
  return { owner, repo };
}

/** The canonical form of a GitHub repository link. */
export function githubRepoUrl(r: { owner: string; repo: string }): string {
  return `https://github.com/${r.owner}/${r.repo}`;
}

/** A Google Drive or Docs link (https). Sharing can't be checked without the owner's sign-in. */
export function isDriveUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' && !u.username && !u.password && (u.hostname === 'drive.google.com' || u.hostname === 'docs.google.com');
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ true / false

/** True/false questions store these English labels, "True" first; the student UI shows them in its own language. */
export const TRUE_FALSE_LABELS = ['True', 'False'] as const;

/**
 * 'true' or 'false' for an option of a true/false question whose label is the standard
 * one (in either language), by its position: "True" comes first. Null for custom wording,
 * which is shown as written.
 */
export function trueFalseKey(kind: QuizQuestionKind, labelEn: string, index: number): 'true' | 'false' | null {
  if (kind !== 'TRUE_FALSE' || index > 1) return null;
  const l = labelEn.trim().toLowerCase();
  return ['true', 'false', 'صح', 'صحيح', 'خطأ', 'خطا'].includes(l) ? (index === 0 ? 'true' : 'false') : null;
}

// ------------------------------------------------------------------ scoring

export interface GradableOption {
  id: string;
  correct: boolean;
}
export interface GradableQuestion {
  id: string;
  kind: QuizQuestionKind;
  weight: number;
  options: GradableOption[];
}
/** { [questionId]: optionId[] } */
export type QuizAnswers = Record<string, string[]>;

export interface QuizGrade {
  /** Points out of `maxPoints`, rounded to 2 decimals. */
  score: number;
  earnedWeight: number;
  totalWeight: number;
  /** Per question: was it answered exactly right. */
  correct: Record<string, boolean>;
}

export const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * score = (sum of the weights of correctly answered questions ÷ total weight) × maxPoints.
 * A question is right only when the chosen options are exactly the correct ones, so a
 * multiple-choice question is all-or-nothing. Unknown option ids never count.
 */
export function gradeQuiz(questions: GradableQuestion[], answers: QuizAnswers, maxPoints: number): QuizGrade {
  let earned = 0;
  let total = 0;
  const correct: Record<string, boolean> = {};
  for (const q of questions) {
    total += q.weight;
    const chosen = new Set(answers[q.id] ?? []);
    const right = new Set(q.options.filter((o) => o.correct).map((o) => o.id));
    const ok = right.size > 0 && chosen.size === right.size && [...chosen].every((id) => right.has(id));
    correct[q.id] = ok;
    if (ok) earned += q.weight;
  }
  return { score: total > 0 ? round2((earned / total) * maxPoints) : 0, earnedWeight: earned, totalWeight: total, correct };
}

export function percentOf(score: number | null, max: number): number | null {
  if (score === null || max <= 0) return null;
  return Math.round((score / max) * 1000) / 10;
}

export function hasPassed(score: number | null, max: number, passPercent: number): boolean {
  const p = percentOf(score, max);
  return p !== null && p + 1e-9 >= passPercent;
}

export interface ScoredAttempt {
  attempt: number;
  submittedAt: Date | string | null;
  score: number | null;
}

/** The attempt that counts: the highest graded score (BEST) or the latest graded attempt (LAST). */
export function countedAttempt<T extends ScoredAttempt>(attempts: T[], policy: ScoringPolicy): T | null {
  const graded = attempts.filter((a) => a.submittedAt !== null && a.score !== null);
  if (!graded.length) return null;
  if (policy === 'LAST') return graded.reduce((a, b) => (b.attempt > a.attempt ? b : a));
  return graded.reduce((a, b) => (b.score! > a.score! || (b.score === a.score && b.attempt < a.attempt) ? b : a));
}

// ------------------------------------------------------------------ attempts, due dates, reveal

/** Attempts left; null = unlimited (attemptsAllowed 0). Started attempts count. */
export function attemptsLeft(attemptsAllowed: number, used: number): number | null {
  return attemptsAllowed === 0 ? null : Math.max(0, attemptsAllowed - used);
}

export function isLate(dueAt: Date | string | null | undefined, at: Date): boolean {
  return Boolean(dueAt) && at.getTime() > new Date(dueAt!).getTime();
}

/**
 * May this student see the answer key (correct options and explanations)?
 * - NEVER: no.
 * - AFTER_SUBMIT: once they submitted every allowed attempt (with unlimited
 *   attempts, after each one: a practice quiz).
 * - AFTER_DUE: once they submitted and the due date has passed, plus the grace period
 *   (QUIZ_GRACE_SECONDS) in which an attempt opened before the due date can still be
 *   submitted: otherwise the key would be out while others are still answering.
 * Never while an attempt is open.
 */
export function answersRevealed(a: {
  revealAnswers: RevealPolicy;
  attemptsAllowed: number;
  dueAt: Date | string | null;
  submitted: number;
  inProgress: boolean;
  now?: Date;
}): boolean {
  if (a.submitted < 1 || a.inProgress) return false;
  const now = a.now ?? new Date();
  switch (a.revealAnswers) {
    case 'NEVER':
      return false;
    case 'AFTER_SUBMIT':
      return a.attemptsAllowed === 0 || a.submitted >= a.attemptsAllowed;
    case 'AFTER_DUE':
      return Boolean(a.dueAt) && now.getTime() > new Date(a.dueAt!).getTime() + QUIZ_GRACE_SECONDS * 1000;
  }
}

/**
 * When a quiz attempt must end: the time limit from its start, or the due date when late
 * work isn't accepted, whichever comes first. Null = no end.
 */
export function attemptEnd(
  a: { timeLimitMin: number | null; dueAt: Date | string | null; allowLate: boolean; secondsPerQuestion?: number | null },
  startedAt: Date,
  /** Questions in the attempt: with a per-question timer the attempt ends after the last one's slot. */
  questionCount = 0,
): Date | null {
  const ends = [
    a.timeLimitMin ? startedAt.getTime() + a.timeLimitMin * 60_000 : null,
    a.secondsPerQuestion && questionCount > 0 ? startedAt.getTime() + questionCount * pacedSlotMs(a.secondsPerQuestion) : null,
    a.dueAt && !a.allowLate ? new Date(a.dueAt).getTime() : null,
  ].filter((x): x is number => x !== null);
  return ends.length ? new Date(Math.min(...ends)) : null;
}

/** Why a student can't start (or submit) now; null = they can. */
export type ClosedReason = 'NOT_PUBLISHED' | 'PAST_DUE' | 'NO_ATTEMPTS' | 'ANSWERS_REVEALED' | 'GRADED';

export function quizClosedReason(a: {
  status: AssessmentStatus;
  dueAt: Date | string | null;
  allowLate: boolean;
  attemptsAllowed: number;
  revealAnswers: RevealPolicy;
  /** Attempts started, including one in progress. */
  started: number;
  submitted: number;
  now?: Date;
}): ClosedReason | null {
  const now = a.now ?? new Date();
  if (a.status !== 'PUBLISHED') return 'NOT_PUBLISHED';
  if (!a.allowLate && isLate(a.dueAt, now)) return 'PAST_DUE';
  if (attemptsLeft(a.attemptsAllowed, a.started) === 0) return 'NO_ATTEMPTS';
  // Practice quizzes (unlimited attempts, answers after each one) stay open.
  if (a.revealAnswers === 'AFTER_DUE' && answersRevealed({ ...a, inProgress: false, now })) return 'ANSWERS_REVEALED';
  return null;
}

/**
 * Labs and assignments: students can resubmit until the due date or until graded.
 * After the due date, only a first (late) submission is accepted, when late work is allowed.
 */
export function workClosedReason(a: {
  status: AssessmentStatus;
  dueAt: Date | string | null;
  allowLate: boolean;
  hasSubmission: boolean;
  graded: boolean;
  now?: Date;
}): ClosedReason | null {
  const now = a.now ?? new Date();
  if (a.status !== 'PUBLISHED') return 'NOT_PUBLISHED';
  if (a.graded) return 'GRADED';
  if (isLate(a.dueAt, now) && (!a.allowLate || a.hasSubmission)) return 'PAST_DUE';
  return null;
}

/** Deterministic shuffle (the same order every time for the same seed, e.g. an attempt id). */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// ------------------------------------------------------------------ question bank: topics, draws, per-topic scores

/** Characters in a question's topic. */
export const TOPIC_MAX = 60;
/** Questions one attempt may draw from the bank. */
export const MAX_DRAW_COUNT = 500;
/** What students and staff see for questions without a topic. */
export const GENERAL_TOPIC = { en: 'General', ar: 'عام', fr: 'Général' } as const;

/** A topic as stored: trimmed, inner spaces collapsed, empty → null. */
export function normalizeTopic(value: string | null | undefined): string | null {
  const v = (value ?? '').trim().replace(/\s+/g, ' ');
  return v ? v : null;
}

/** Topics are grouped regardless of case ("Pods" and "pods" are one topic); null = General. */
const topicKey = (topic: string | null | undefined): string => normalizeTopic(topic)?.toLowerCase() ?? '';

export interface DrawableQuestion {
  id: string;
  topic?: string | null;
}

/**
 * The questions one attempt draws from the bank: `drawCount` of them, the same ones every time
 * for the same seed (the API stores the result on the attempt, so a reload never draws again).
 * Null or a count at least the bank's size → every question. With `balanceByTopic`, each topic
 * gets a share in proportion to its size (largest remainder), and at least one question when the
 * count allows; the questions inside each topic are drawn at random. Returned in the bank's order.
 */
export function drawQuestions<T extends DrawableQuestion>(questions: readonly T[], drawCount: number | null, seed: string, opts: { balanceByTopic?: boolean } = {}): T[] {
  if (drawCount === null || drawCount >= questions.length) return [...questions];
  const n = Math.max(0, Math.floor(drawCount));
  const position = new Map(questions.map((q, i) => [q.id, i]));
  let picked: T[];
  if (!opts.balanceByTopic) {
    picked = seededShuffle(questions, seed).slice(0, n);
  } else {
    const groups = new Map<string, T[]>();
    for (const q of questions) {
      const k = topicKey(q.topic);
      const g = groups.get(k);
      if (g) g.push(q);
      else groups.set(k, [q]);
    }
    // A seeded topic order breaks ties, so no topic is always the one left short.
    const keys = seededShuffle([...groups.keys()], `${seed}:topics`);
    const exact = new Map(keys.map((k) => [k, (n * groups.get(k)!.length) / questions.length]));
    const quota = new Map(keys.map((k) => [k, Math.floor(exact.get(k)!)]));
    let left = n - keys.reduce((sum, k) => sum + quota.get(k)!, 0);
    const byRemainder = [...keys].sort((a, b) => exact.get(b)! - quota.get(b)! - (exact.get(a)! - quota.get(a)!));
    for (const k of byRemainder) {
      if (left <= 0) break;
      quota.set(k, quota.get(k)! + 1);
      left--;
    }
    // Every topic at least once when there are enough draws: taken from the largest share.
    if (n >= keys.length) {
      for (const k of keys) {
        if (quota.get(k)! > 0) continue;
        const donor = keys.reduce((a, b) => (quota.get(b)! > quota.get(a)! ? b : a));
        quota.set(donor, quota.get(donor)! - 1);
        quota.set(k, 1);
      }
    }
    picked = keys.flatMap((k) => seededShuffle(groups.get(k)!, `${seed}:${k}`).slice(0, quota.get(k)!));
  }
  return picked.sort((a, b) => position.get(a.id)! - position.get(b.id)!);
}

export interface TopicScore {
  /** Null: questions without a topic (shown as GENERAL_TOPIC). */
  topic: string | null;
  /** Weights of the questions answered right / of all the attempt's questions in this topic. */
  earned: number;
  possible: number;
  percent: number;
}

/**
 * One attempt's score per topic, in weights: topics in the order they first appear, General
 * last. `correct` is gradeQuiz's per-question result.
 */
export function topicScores(questions: readonly { id: string; weight: number; topic?: string | null }[], correct: Record<string, boolean>): TopicScore[] {
  const rows = new Map<string, TopicScore>();
  for (const q of questions) {
    const k = topicKey(q.topic);
    const row = rows.get(k) ?? { topic: normalizeTopic(q.topic), earned: 0, possible: 0, percent: 0 };
    row.possible += q.weight;
    if (correct[q.id]) row.earned += q.weight;
    rows.set(k, row);
  }
  const out = [...rows.entries()].sort(([a], [b]) => Number(a === '') - Number(b === '')).map(([, r]) => r);
  for (const r of out) r.percent = r.possible ? Math.round((r.earned / r.possible) * 1000) / 10 : 0;
  return out;
}

/** Topics of a question list with how many questions each has (the editor's summary). */
export function topicCounts(questions: readonly { topic?: string | null }[]): { topic: string | null; count: number }[] {
  const rows = new Map<string, { topic: string | null; count: number }>();
  for (const q of questions) {
    const k = topicKey(q.topic);
    const row = rows.get(k) ?? { topic: normalizeTopic(q.topic), count: 0 };
    row.count++;
    rows.set(k, row);
  }
  return [...rows.entries()].sort(([a], [b]) => Number(a === '') - Number(b === '')).map(([, r]) => r);
}

/**
 * The "Practice exam" preset of the assessment form: unlimited attempts, the answers after each
 * one, the best attempt counts, never toward the certificate; each attempt draws 20 questions
 * balanced across topics, with a 30-minute timer (mock-exam mode). Count and timer stay editable.
 */
export const PRACTICE_EXAM_PRESET = {
  attemptsAllowed: 0,
  countsForCertificate: false,
  scoring: 'BEST',
  revealAnswers: 'AFTER_SUBMIT',
  drawCount: 20,
  balanceByTopic: true,
  timeLimitMin: 30,
} as const satisfies {
  attemptsAllowed: number;
  countsForCertificate: boolean;
  scoring: ScoringPolicy;
  revealAnswers: RevealPolicy;
  drawCount: number;
  balanceByTopic: boolean;
  timeLimitMin: number;
};

/** Students see "Practice exam": a quiz that draws from a bank and doesn't count toward the certificate. */
export function isPracticeExam(a: { type: AssessmentType; drawCount: number | null; countsForCertificate: boolean }): boolean {
  return a.type === 'QUIZ' && a.drawCount !== null && !a.countsForCertificate;
}

// ------------------------------------------------------------------ results (shared with certificates and points)

export interface ResultAssessment {
  id: string;
  type: AssessmentType;
  titleEn: string;
  titleAr: string;
  maxPoints: number;
  passPercent: number;
  countsForCertificate: boolean;
  scoring: ScoringPolicy;
}
export interface ResultSubmission extends ScoredAttempt {
  late: boolean;
}

export interface AssessmentResult {
  assessmentId: string;
  type: AssessmentType;
  titleEn: string;
  titleAr: string;
  countsForCertificate: boolean;
  maxPoints: number;
  passPercent: number;
  /** Submitted attempts (labs and assignments: 0 or 1). */
  attempts: number;
  /** Highest graded score, if any. */
  best: number | null;
  /** Latest graded score, if any. */
  last: number | null;
  /** The score that counts under the assessment's scoring rule (BEST or LAST). */
  score: number | null;
  percent: number | null;
  passed: boolean;
  /** Submitted but not graded yet. */
  pending: boolean;
  /** The counted (or only) submission arrived after the due date. */
  late: boolean;
}

export interface CourseResults {
  userId: string;
  courseId: string;
  /** Published assessments, in course order. */
  assessments: AssessmentResult[];
  /** Points earned over the points available across published assessments. */
  total: { earned: number; possible: number; percent: number };
  /** Assessments marked "counts toward certificate". */
  certificate: { required: number; passed: number; allPassed: boolean };
}

export function assessmentResult(a: ResultAssessment, submissions: ResultSubmission[]): AssessmentResult {
  const submitted = submissions.filter((s) => s.submittedAt !== null);
  const graded = submitted.filter((s) => s.score !== null);
  const best = graded.length ? Math.max(...graded.map((s) => s.score!)) : null;
  const lastGraded = graded.length ? graded.reduce((x, y) => (y.attempt > x.attempt ? y : x)) : null;
  const counted = countedAttempt(submitted, a.scoring);
  const score = counted?.score ?? null;
  const latest = submitted.length ? submitted.reduce((x, y) => (y.attempt > x.attempt ? y : x)) : null;
  return {
    assessmentId: a.id,
    type: a.type,
    titleEn: a.titleEn,
    titleAr: a.titleAr,
    countsForCertificate: a.countsForCertificate,
    maxPoints: a.maxPoints,
    passPercent: a.passPercent,
    attempts: submitted.length,
    best,
    last: lastGraded?.score ?? null,
    score,
    percent: percentOf(score, a.maxPoints),
    passed: hasPassed(score, a.maxPoints, a.passPercent),
    pending: submitted.some((s) => s.score === null),
    late: (counted ?? latest)?.late ?? false,
  };
}

export function summarizeResults(userId: string, courseId: string, results: AssessmentResult[]): CourseResults {
  const earned = round2(results.reduce((n, r) => n + (r.score ?? 0), 0));
  const possible = results.reduce((n, r) => n + r.maxPoints, 0);
  const required = results.filter((r) => r.countsForCertificate);
  const passed = required.filter((r) => r.passed).length;
  return {
    userId,
    courseId,
    assessments: results,
    total: { earned, possible, percent: possible ? Math.round((earned / possible) * 1000) / 10 : 0 },
    certificate: { required: required.length, passed, allPassed: passed === required.length },
  };
}

// ------------------------------------------------------------------ admin input

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);
/**
 * Arabic wording is optional: the admin editor is English-only and sends none. Absent
 * (undefined) means "keep what is stored", so editing never wipes Arabic text written
 * before; new rows store ''. Students see English wherever the Arabic is empty.
 */
const keptText = (max: number) => z.string().trim().max(max).optional();
const keptOptionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v === undefined ? undefined : v || null));

export const quizOptionInputSchema = z.object({
  id: z.string().max(40).optional(),
  labelEn: text(500).min(1),
  labelAr: keptText(500),
  correct: z.boolean(),
});
export type QuizOptionInput = z.infer<typeof quizOptionInputSchema>;

export const quizQuestionInputSchema = z
  .object({
    id: z.string().max(40).optional(),
    kind: z.enum(QUIZ_QUESTION_KINDS),
    promptEn: text(2000).min(1),
    promptAr: keptText(2000),
    weight: z.coerce.number().int().min(1).max(100),
    explanationEn: optionalText(2000),
    explanationAr: keptOptionalText(2000),
    /** Absent keeps the stored topic (new rows: none); empty clears it. */
    topic: z
      .string()
      .max(TOPIC_MAX * 2)
      .nullish()
      .transform((v) => (v === undefined ? undefined : normalizeTopic(v)))
      .refine((v) => v === undefined || v === null || v.length <= TOPIC_MAX, { message: `At most ${TOPIC_MAX} characters` }),
    options: z.array(quizOptionInputSchema).min(2).max(MAX_OPTIONS),
  })
  .superRefine((q, ctx) => {
    const right = q.options.filter((o) => o.correct).length;
    if (q.kind === 'TRUE_FALSE' && q.options.length !== 2) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'A true/false question has exactly two options' });
    }
    if (q.kind === 'MULTIPLE' ? right < 1 : right !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: q.kind === 'MULTIPLE' ? 'Mark at least one correct option' : 'Mark exactly one correct option',
      });
    }
  });
export type QuizQuestionInput = z.infer<typeof quizQuestionInputSchema>;

export const assessmentInputSchema = z
  .object({
    type: z.enum(ASSESSMENT_TYPES),
    status: z.enum(ASSESSMENT_STATUSES).default('DRAFT'),
    sessionId: z
      .string()
      .max(40)
      .nullish()
      .transform((v) => v || null),
    /** Position in the course's list (lower first). Absent: new ones go last, edits keep theirs. */
    order: z.coerce.number().int().min(0).max(999).optional(),
    titleEn: text(200).min(2),
    titleAr: keptText(200),
    instructionsEn: text(20_000).default(''),
    instructionsAr: keptText(20_000),
    dueAt: z.coerce.date().nullish().or(z.literal('').transform(() => null)).transform((v) => v ?? null),
    allowLate: z.boolean().default(true),
    maxPoints: z.coerce.number().int().min(1).max(1000).default(100),
    passPercent: z.coerce.number().int().min(0).max(100).default(70),
    countsForCertificate: z.boolean().default(false),
    submissionKind: z.enum(SUBMISSION_KINDS).nullish().transform((v) => v ?? null),
    attemptsAllowed: z.coerce.number().int().min(0).max(20).default(1),
    scoring: z.enum(SCORING_POLICIES).default('BEST'),
    revealAnswers: z.enum(REVEAL_POLICIES).default('AFTER_SUBMIT'),
    timeLimitMin: z.coerce.number().int().min(1).max(600).nullish().transform((v) => v ?? null),
    /** Quizzes: a countdown per question, one question at a time, no going back (null = off). */
    secondsPerQuestion: z.coerce
      .number()
      .int()
      .min(MIN_SECONDS_PER_QUESTION)
      .max(MAX_SECONDS_PER_QUESTION)
      .nullish()
      .transform((v) => v ?? null),
    shuffle: z.boolean().default(false),
    /** Quizzes: each attempt draws this many of the questions (null = all of them). */
    drawCount: z.coerce.number().int().min(1).max(MAX_DRAW_COUNT).nullish().transform((v) => v ?? null),
    balanceByTopic: z.boolean().default(false),
    /** Quizzes: its single-choice and true/false questions feed the course's quiz games. */
    useInGames: z.boolean().default(false),
    questions: z.array(quizQuestionInputSchema).max(MAX_QUESTIONS).default([]),
  })
  .superRefine((a, ctx) => {
    if (a.useInGames && a.countsForCertificate) {
      // The games show each answer right away, so a certificate quiz would give its key away.
      ctx.addIssue({ code: 'custom', path: ['useInGames'], message: 'A quiz that counts for the certificate can’t be used in games' });
    }
    if (a.type === 'QUIZ') {
      if (a.status === 'PUBLISHED' && a.questions.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['questions'], message: 'Add at least one question before publishing' });
      }
      if (a.revealAnswers === 'AFTER_DUE' && !a.dueAt) {
        ctx.addIssue({ code: 'custom', path: ['dueAt'], message: 'Set a due date to reveal answers after it' });
      }
      // Answers go out at the due date: late attempts would be taken with the key in hand.
      if (a.revealAnswers === 'AFTER_DUE' && a.allowLate) {
        ctx.addIssue({ code: 'custom', path: ['allowLate'], message: 'Late work cannot be accepted when answers are shown after the due date' });
      }
      // Unlimited attempts with the key after each one is practice: it can't count toward a certificate.
      if (a.attemptsAllowed === 0 && a.revealAnswers === 'AFTER_SUBMIT' && a.countsForCertificate) {
        ctx.addIssue({ code: 'custom', path: ['countsForCertificate'], message: 'A practice quiz (unlimited attempts, answers after each) cannot count toward the certificate' });
      }
      // A draft may set the count before its questions are added; once there are questions it must fit.
      if (a.drawCount !== null && a.questions.length > 0 && a.drawCount > a.questions.length) {
        ctx.addIssue({ code: 'custom', path: ['drawCount'], message: `Draw at most ${a.questions.length} questions: the quiz has ${a.questions.length}` });
      }
    } else if (!a.submissionKind) {
      ctx.addIssue({ code: 'custom', path: ['submissionKind'], message: 'Choose how students submit' });
    }
  });
export type AssessmentInput = z.infer<typeof assessmentInputSchema>;

/** The admin list's ↑/↓ buttons: every assessment id of the course, in the new order. */
export const assessmentOrderSchema = z.object({
  ids: z
    .array(z.string().min(1).max(40))
    .min(1)
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, 'Each assessment once'),
});
export type AssessmentOrderInput = z.infer<typeof assessmentOrderSchema>;
export type AssessmentInputRaw = z.input<typeof assessmentInputSchema>;

export const gradeInputSchema = z.object({
  score: z.coerce.number().min(0).max(1000),
  feedback: optionalText(5000),
  rubricNotes: optionalText(5000),
  /** The version being graded (its submittedAt): a resubmission in between makes the grade fail instead of landing on new work. */
  submittedAt: z.string().max(40).optional(),
});
export type GradeInput = z.infer<typeof gradeInputSchema>;

export const SUBMISSION_FILTERS = ['all', 'submitted', 'graded', 'late', 'missing'] as const;
export type SubmissionFilter = (typeof SUBMISSION_FILTERS)[number];
export const submissionFilterSchema = z.object({ filter: z.enum(SUBMISSION_FILTERS).default('all') });

// ------------------------------------------------------------------ student input

export const quizAnswersSchema = z.object({
  answers: z.record(z.string().max(40), z.array(z.string().max(40)).max(MAX_OPTIONS)).refine((a) => Object.keys(a).length <= MAX_QUESTIONS, 'Too many answers'),
});

/** Link submissions. The server re-checks the URL against the assessment's submission kind. */
export const workSubmissionSchema = z.object({
  url: z.string().trim().max(500).regex(/^https:\/\//i, 'Use an https:// link'),
  /** "My repository is public" / "Sharing is set to 'Anyone with the link can view'". */
  attested: z.boolean().default(false),
  note: optionalText(2000),
});
export type WorkSubmissionInput = z.infer<typeof workSubmissionSchema>;

// ------------------------------------------------------------------ DTOs (student)

export type AssessmentState = 'NOT_STARTED' | 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED' | 'MISSED';
/** Mandatory (must be passed) or optional for the course certificate, as students are told (see certificateTag). */
export type CertificateTag = 'REQUIRED' | 'OPTIONAL';

export interface AssessmentSummaryDto {
  id: string;
  sessionId: string | null;
  type: AssessmentType;
  titleEn: string;
  titleAr: string;
  order: number;
  dueAt: string | null;
  allowLate: boolean;
  maxPoints: number;
  passPercent: number;
  countsForCertificate: boolean;
  /** The badge students see; null when the course's certificate doesn't require assessments (no badge). */
  certificateTag: CertificateTag | null;
  submissionKind: SubmissionKind | null;
  attemptsAllowed: number;
  timeLimitMin: number | null;
  /** Quizzes with a countdown per question (one at a time, no going back); null = off. */
  secondsPerQuestion: number | null;
  /** Questions in one attempt (a quiz that draws from a bank: the draw count). */
  questionCount: number;
  /** Quizzes drawing from a bank: questions per attempt (null = every question). */
  drawCount: number | null;
  /** Draws from a bank and doesn't count toward the certificate: shown as "Practice exam". */
  practice: boolean;
  state: AssessmentState;
  /** The counted score once graded. */
  score: number | null;
  percent: number | null;
  passed: boolean;
  late: boolean;
  attemptsUsed: number;
  /** Open, not yet submitted and not past a hard due date: counts toward the "due" badge. */
  due: boolean;
}

export interface MySubmissionDto {
  id: string;
  attempt: number;
  startedAt: string;
  submittedAt: string | null;
  late: boolean;
  score: number | null;
  maxScore: number;
  gradedAt: string | null;
  feedback: string | null;
  rubricNotes: string | null;
  url: string | null;
  fileName: string | null;
  hasFile: boolean;
  note: string | null;
  repoCheck: RepoCheck | null;
}

export interface QuizQuestionDto {
  id: string;
  kind: QuizQuestionKind;
  promptEn: string;
  promptAr: string;
  weight: number;
  topic: string | null;
  options: { id: string; labelEn: string; labelAr: string }[];
}

/** An open quiz attempt. Never contains the answer key. */
export interface QuizAttemptDto {
  submissionId: string;
  attempt: number;
  startedAt: string;
  /** When the attempt ends (ISO): the time limit, or a due date that takes no late work; null = open. */
  deadline: string | null;
  /** The server's clock when this was sent (ISO), so the countdown ignores a wrong device clock. */
  serverNow: string;
  /** Timed questions: only the question on screen now (empty once all are over). */
  questions: QuizQuestionDto[];
  /** The student's name and email, drawn across the questions so a leaked screenshot shows who took it. */
  watermark: string;
  /** A per-question countdown (one question at a time, no going back); null = all questions at once. */
  paced: { index: number; total: number; secondsPerQuestion: number; questionDeadline: string } | null;
}

/** The reply to a timed question's answer: the next question, or the result after the last one. */
export interface PacedAnswerResultDto {
  attempt: QuizAttemptDto | null;
  result: QuizResultDto | null;
}

export interface QuizReviewDto {
  attempt: number;
  /** The attempt's score per topic, in question weights (one row, General, when no question has a topic). */
  topics: TopicScore[];
  questions: (Omit<QuizQuestionDto, 'options'> & {
    explanationEn: string | null;
    explanationAr: string | null;
    correct: boolean;
    options: { id: string; labelEn: string; labelAr: string; correct: boolean; chosen: boolean }[];
  })[];
}

export interface AssessmentDetailDto extends AssessmentSummaryDto {
  instructionsEn: string;
  instructionsAr: string;
  scoring: ScoringPolicy;
  revealAnswers: RevealPolicy;
  shuffle: boolean;
  attemptsLeft: number | null;
  /** Why the student can't start or submit now; null = open. */
  closed: ClosedReason | null;
  inProgress: QuizAttemptDto | null;
  submissions: MySubmissionDto[];
  /** Only once the reveal rule allows it. */
  review: QuizReviewDto | null;
}

export interface QuizResultDto {
  submissionId: string;
  attempt: number;
  score: number;
  maxScore: number;
  percent: number;
  passed: boolean;
  late: boolean;
  attemptsLeft: number | null;
  review: QuizReviewDto | null;
}

// ------------------------------------------------------------------ DTOs (admin)

export interface AdminAssessmentRow {
  id: string;
  sessionId: string | null;
  type: AssessmentType;
  status: AssessmentStatus;
  order: number;
  titleEn: string;
  titleAr: string;
  dueAt: string | null;
  maxPoints: number;
  countsForCertificate: boolean;
  submissionKind: SubmissionKind | null;
  questionCount: number;
  /** Questions per attempt when the quiz draws from its bank. */
  drawCount: number | null;
  /** Students with a submitted attempt / waiting to be graded. */
  submitted: number;
  toGrade: number;
  /** Who saved it last (an admin's or a teaching speaker's name), when known. */
  updatedBy: string | null;
}

export interface AdminAssessmentDto extends Omit<AssessmentInput, 'dueAt' | 'order' | 'titleAr' | 'instructionsAr' | 'questions'> {
  id: string;
  courseId: string;
  order: number;
  /** Stored Arabic wording ('' when none). The admin editor doesn't show or send it. */
  titleAr: string;
  instructionsAr: string;
  dueAt: string | null;
  questions: (Omit<QuizQuestionInput, 'promptAr' | 'explanationAr' | 'topic' | 'options'> & {
    id: string;
    promptAr: string;
    explanationAr: string | null;
    topic: string | null;
    options: (Omit<QuizOptionInput, 'labelAr'> & { id: string; labelAr: string })[];
  })[];
  submissionCount: number;
  /** Who saved it last, when known. */
  updatedBy: string | null;
}

export interface GradebookRow {
  userId: string;
  name: string | null;
  email: string;
  state: 'MISSING' | 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED';
  /** The counted submission (or the latest one). */
  submissionId: string | null;
  attempts: number;
  submittedAt: string | null;
  late: boolean;
  score: number | null;
  maxScore: number;
  repoCheck: RepoCheck | null;
  url: string | null;
  hasFile: boolean;
  /** Who graded the counted submission (an admin's or a teaching speaker's name). */
  gradedBy: string | null;
  /** Quizzes: possible-cheating signals, all attempts together (null for labs and assignments). */
  integrity: QuizIntegrityCounts | null;
}

export interface AdminSubmissionDto {
  id: string;
  assessmentId: string;
  type: AssessmentType;
  submissionKind: SubmissionKind | null;
  student: { id: string; name: string | null; email: string };
  attempt: number;
  attempts: { id: string; attempt: number; submittedAt: string | null; score: number | null; late: boolean }[];
  startedAt: string;
  submittedAt: string | null;
  late: boolean;
  url: string | null;
  fileName: string | null;
  hasFile: boolean;
  note: string | null;
  attested: boolean;
  repoCheck: RepoCheck | null;
  score: number | null;
  maxScore: number;
  gradedAt: string | null;
  gradedBy: string | null;
  feedback: string | null;
  rubricNotes: string | null;
  /** Quizzes: each question with the student's choice and the key. */
  review: QuizReviewDto | null;
}

// ------------------------------------------------------------------ timed questions

/** One question's slot: its countdown plus the grace for a late answer. */
export function pacedSlotMs(secondsPerQuestion: number): number {
  return (secondsPerQuestion + PACED_GRACE_SECONDS) * 1000;
}

export interface PacedPosition {
  /** The question on screen now (0-based); equal to the question count once every question is over. */
  index: number;
  /** When that question was shown. */
  questionStartedAt: Date;
  /** When its countdown ends (the grace comes after). */
  deadline: Date;
  /** Every question has been answered or has run out. */
  finished: boolean;
}

/**
 * Where a timed attempt (a per-question countdown, one question at a time) stands now. Questions
 * whose slot ran out while the student was away are skipped (no answer), so leaving the page or
 * reloading never stops the clock. Pure: the server stores the index and when it was shown.
 */
export function pacedPosition(secondsPerQuestion: number, stored: { index: number; questionStartedAt: Date }, total: number, now: Date): PacedPosition {
  const slot = pacedSlotMs(secondsPerQuestion);
  let index = stored.index;
  let start = stored.questionStartedAt.getTime();
  if (index < total && now.getTime() - start > slot) {
    const skipped = Math.floor((now.getTime() - start) / slot);
    index = Math.min(total, index + skipped);
    start += skipped * slot;
  }
  return { index, questionStartedAt: new Date(start), deadline: new Date(start + secondsPerQuestion * 1000), finished: index >= total };
}

// ------------------------------------------------------------------ quiz integrity

/**
 * Possible-cheating signals during a quiz attempt, shown to the course team in the gradebook. The
 * browser reports them, so they are signals, not proof, and they never block anyone by themselves.
 *   PAGE_LEFT   switched tab, app or window (the questions are hidden meanwhile)
 *   COPY        tried to copy, cut, drag or right-click a question
 *   SCREENSHOT  pressed a screenshot key (Print Screen, or Cmd/Win + Shift)
 */
export const QUIZ_INTEGRITY_KINDS = ['PAGE_LEFT', 'COPY', 'SCREENSHOT'] as const;
export type QuizIntegrityKind = (typeof QUIZ_INTEGRITY_KINDS)[number];

/** POST /learn/:slug/assessments/:id/integrity */
export const quizIntegritySchema = z.object({ kind: z.enum(QUIZ_INTEGRITY_KINDS) }).strict();

/** Per attempt, in the gradebook and the submission view. */
export type QuizIntegrityCounts = Record<QuizIntegrityKind, number>;

/** POST /learn/:slug/assessments/:id/answer: a timed question's answer (empty = none). */
export const pacedAnswerSchema = z
  .object({
    questionId: z.string().min(1).max(64),
    answer: z.array(z.string().min(1).max(64)).max(MAX_OPTIONS),
  })
  .strict();
export type PacedAnswerInput = z.infer<typeof pacedAnswerSchema>;
