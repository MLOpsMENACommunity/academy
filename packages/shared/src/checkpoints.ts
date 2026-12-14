import { z } from 'zod';
import { RESUME_MAX_SEC } from './resume';
import { normalizeSheetWord as norm } from './quiz-sheet';

/**
 * Video questions ("checkpoints") in self-paced lessons: at a set second of the video, the player
 * pauses and a question appears under it (never on top: YouTube's embed rules). The video goes on
 * once the right option is picked; a wrong one sends the student back to rewatch that part. A
 * lesson completes only once 95% of its video was played AND every question is answered.
 *
 * The instructor writes 2–4 questions per video (or the team drafts them from a transcript), and
 * an admin uploads them from a spreadsheet (.xlsx or .csv, read in the browser) with one row each:
 *   lesson       the lesson number (its position in the course)
 *   at           when the question appears: 12:30, 1:02:03, or seconds (750)
 *   question     the question text
 *   option1…6    the choices (two at least; leave unused ones empty)
 *   correct      the right option's number or letter: 2 or B (exactly one)
 *   explanation  optional, shown once they answer correctly
 */

/** A 3-hour session with a question every ~15 minutes needs 12; room for more. */
export const CHECKPOINT_MAX_PER_LESSON = 20;
export const CHECKPOINT_MAX_OPTIONS = 6;
/** Rows per upload. */
export const CHECKPOINT_SHEET_MAX_ROWS = 500;
/** Questions closer together than this would interrupt the video twice in a row. */
export const CHECKPOINT_MIN_GAP_SEC = 30;
/**
 * The server accepts an answer only once the student has played up to the question, give or take
 * this much (the player saves every ~15 s, so its last save can be a little behind).
 */
export const CHECKPOINT_REACH_TOLERANCE_SEC = 30;
/**
 * After a wrong answer the next try is accepted once the stretch to rewatch could have been played
 * at the top speed (WATCH_MAX_RATE), less this much for network delays.
 */
export const CHECKPOINT_RETRY_SLACK_SEC = 5;
/** After a wrong answer the student rewatches from here: the previous question, but at most this far back. */
export const CHECKPOINT_REWATCH_MAX_SEC = 300;

export const checkpointInputSchema = z
  .object({
    atSec: z.number().int().min(1).max(RESUME_MAX_SEC),
    prompt: z.string().trim().min(1).max(500),
    options: z
      .array(z.object({ label: z.string().trim().min(1).max(200), correct: z.boolean() }).strict())
      .min(2)
      .max(CHECKPOINT_MAX_OPTIONS)
      .refine((o) => o.filter((x) => x.correct).length === 1, 'Exactly one option is correct'),
    explanation: z.string().trim().max(1000).nullish(),
  })
  .strict();
export type CheckpointInput = z.infer<typeof checkpointInputSchema>;

/** One lesson's questions, in the order they appear: none closer than CHECKPOINT_MIN_GAP_SEC. */
const lessonCheckpointsSchema = z
  .array(checkpointInputSchema)
  .max(CHECKPOINT_MAX_PER_LESSON)
  .superRefine((list, ctx) => {
    const at = list.map((c) => c.atSec).sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) {
      if (at[i]! - at[i - 1]! < CHECKPOINT_MIN_GAP_SEC) {
        ctx.addIssue({ code: 'custom', message: `Questions must be at least ${CHECKPOINT_MIN_GAP_SEC} seconds apart` });
        return;
      }
    }
  });

/** PUT /admin/courses/:id/checkpoints: each lesson named here gets exactly these questions (the old ones go). */
export const checkpointImportSchema = z
  .object({
    lessons: z
      .array(z.object({ lesson: z.number().int().min(1).max(999), checkpoints: lessonCheckpointsSchema }).strict())
      .min(1)
      .max(200)
      .refine((l) => new Set(l.map((x) => x.lesson)).size === l.length, 'A lesson appears twice'),
  })
  .strict();
export type CheckpointImportInput = z.infer<typeof checkpointImportSchema>;

/** POST /learn/:slug/checkpoints/:id/answer: the picked option (0-based, in the order shown). */
export const checkpointAnswerSchema = z.object({ option: z.number().int().min(0).max(CHECKPOINT_MAX_OPTIONS - 1) }).strict();
export type CheckpointAnswerInput = z.infer<typeof checkpointAnswerSchema>;

/** A question as the student sees it: never which option is right. */
export interface LearnCheckpointDto {
  id: string;
  atSec: number;
  prompt: string;
  options: string[];
  answered: boolean;
}

export interface CheckpointAnswerDto {
  correct: boolean;
  /** Shown once they answer correctly. */
  explanation: string | null;
  /** The lesson is complete now (95% watched and every question answered). */
  lessonCompleted: boolean;
}

/** The admin's view of a lesson's questions (with answers and how students did). */
export interface AdminCheckpointDto extends CheckpointInput {
  id: string;
  /** Students who have answered it correctly. */
  answered: number;
  /** Wrong answers, all students together. */
  wrong: number;
}
export interface AdminLessonCheckpointsDto {
  sessionId: string;
  lesson: number;
  titleEn: string;
  titleAr: string;
  checkpoints: AdminCheckpointDto[];
}

/**
 * "12:30", "1:02:03", "750", "750.0" → seconds; null when it isn't a time.
 * Excel turns a time typed in a cell into hours since 30 Dec 1899, which reaches us as a date:
 * "4:30" → "1899-12-30T04:30:00…", "30:15" → "1899-12-31T06:15:00…" (30 h 15 min). With no
 * seconds it was typed as minutes:seconds (4:30 → 270 s, 30:15 → 1815 s); with seconds, as
 * hours:minutes:seconds ("1:02:03" → 3723 s). An Excel time with hours and 0 seconds (1:05:00)
 * can't be told from 1:05, so the upload help asks for such times as text or in seconds.
 */
export function parseVideoTime(value: string): number | null {
  const v = value.trim();
  const excel = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(v);
  if (excel) {
    const days = (Date.UTC(Number(excel[1]), Number(excel[2]) - 1, Number(excel[3])) - Date.UTC(1899, 11, 30)) / 86_400_000;
    if (!Number.isInteger(days) || days < 0 || days > 3) return null;
    const [h, m, sec] = [days * 24 + Number(excel[4]), Number(excel[5]), Number(excel[6])];
    return sec === 0 ? h * 60 + m : h * 3600 + m * 60 + sec;
  }
  if (/^\d+(?:\.0+)?$/.test(v)) return Number(v.split('.')[0]);
  const m = /^(?:(\d+):)?([0-5]?\d):([0-5]\d)$/.exec(v);
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/**
 * Where a student rewatches from after a wrong answer to the question at `atSec`: the previous
 * question of the lesson (or the start), but no more than CHECKPOINT_REWATCH_MAX_SEC back.
 */
export function rewatchFrom(atSec: number, allAtSec: number[]): number {
  const before = allAtSec.filter((t) => t < atSec);
  const previous = before.length ? Math.max(...before) : 0;
  return Math.max(previous, atSec - CHECKPOINT_REWATCH_MAX_SEC, 0);
}

export const CHECKPOINT_SHEET_COLUMNS = [
  'lesson',
  'at',
  'question',
  ...Array.from({ length: 4 }, (_, i) => `option${i + 1}`),
  'correct',
  'explanation',
] as const;

/** The template: two lessons, two and three questions. */
export const CHECKPOINT_SHEET_EXAMPLE: string[][] = [
  [...CHECKPOINT_SHEET_COLUMNS],
  ['1', '4:30', 'What does MLflow track for each run?', 'Only the code', 'Parameters, metrics and artifacts', 'The GPU temperature', '', '2', 'Each run logs its parameters, metrics and files.'],
  ['1', '11:15', 'Why register a model?', 'To version it and promote it between stages', 'To make training faster', '', '', 'A', ''],
  ['2', '3:00', 'Which Kubernetes object keeps a set of pods running?', 'Job', 'Deployment', 'ConfigMap', '', '2', ''],
  ['2', '9:40', 'A liveness probe that fails makes Kubernetes…', 'restart the container', 'delete the node', 'scale to zero', '', '1', ''],
  ['2', '15:20', 'Where should secrets go?', 'In the image', 'In a Secret, mounted at run time', 'In the README', '', 'B', ''],
];

export type CheckpointSheetErrorCode =
  | 'EMPTY'
  | 'MISSING_COLUMN'
  | 'TOO_MANY_ROWS'
  | 'BAD_LESSON'
  | 'BAD_TIME'
  | 'NO_QUESTION'
  | 'TOO_FEW_OPTIONS'
  | 'NO_CORRECT'
  | 'BAD_CORRECT'
  | 'CORRECT_NOT_AN_OPTION'
  | 'TOO_MANY_IN_LESSON'
  | 'TOO_CLOSE'
  | 'TOO_LONG';

export interface CheckpointSheetError {
  /** The spreadsheet row (1 = the first row, usually the header). */
  row: number;
  code: CheckpointSheetErrorCode;
  params?: Record<string, string | number>;
  /** English, for logs and tests; the web app shows its own translated text. */
  message: string;
}

export interface CheckpointSheetResult {
  lessons: CheckpointImportInput['lessons'];
  errors: CheckpointSheetError[];
  /** Questions read. */
  count: number;
}

function sheetColumn(header: string): string | null {
  const h = norm(header);
  if (['lesson', 'lessonnumber', 'lessonno', 'session', 'sessionnumber', 'video', 'videonumber'].includes(h)) return 'lesson';
  if (['at', 'time', 'timestamp', 'atsec', 'attime', 'minute', 'when', 'pauseat'].includes(h)) return 'at';
  if (['question', 'prompt', 'questiontext', 'text'].includes(h)) return 'question';
  if (['correct', 'answer', 'correctanswer', 'correctoption', 'key'].includes(h)) return 'correct';
  if (['explanation', 'explain', 'why', 'feedback'].includes(h)) return 'explanation';
  const m = /^(?:option|opt|choice)([1-9]|[a-f])$/.exec(h);
  if (m) {
    const n = /\d/.test(m[1]!) ? Number(m[1]) : 'abcdef'.indexOf(m[1]!) + 1;
    return n >= 1 && n <= CHECKPOINT_MAX_OPTIONS ? `option${n}` : null;
  }
  return null;
}

/**
 * Spreadsheet rows (as text) → each lesson's questions, sorted by time, with an error per bad row.
 * Nothing is half-imported: callers use `lessons` only when `errors` is empty.
 */
export function parseCheckpointSheet(rows: string[][]): CheckpointSheetResult {
  const errors: CheckpointSheetError[] = [];
  const add = (row: number, code: CheckpointSheetErrorCode, message: string, params?: Record<string, string | number>) =>
    errors.push(params ? { row, code, message, params } : { row, code, message });
  const blank = (r: string[] | undefined) => !r || r.every((c) => (c ?? '').trim() === '');
  const headerIndex = rows.findIndex((r) => !blank(r));
  if (headerIndex < 0) {
    add(1, 'EMPTY', 'The file is empty');
    return { lessons: [], errors, count: 0 };
  }
  const col: Record<string, number> = {};
  rows[headerIndex]!.forEach((h, i) => {
    const k = sheetColumn(h ?? '');
    if (k && col[k] === undefined) col[k] = i;
  });
  for (const required of ['lesson', 'at', 'question', 'correct'] as const) {
    if (col[required] === undefined) add(headerIndex + 1, 'MISSING_COLUMN', `The header row has no "${required}" column`, { column: required });
  }
  if (errors.length) return { lessons: [], errors, count: 0 };

  const cell = (row: string[], i: number | undefined) => (i === undefined ? '' : (row[i] ?? '').trim());
  const byLesson = new Map<number, { row: number; cp: CheckpointInput }[]>();
  let count = 0;
  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r]!;
    if (blank(row)) continue;
    const line = r + 1;
    if (++count > CHECKPOINT_SHEET_MAX_ROWS) {
      add(line, 'TOO_MANY_ROWS', `At most ${CHECKPOINT_SHEET_MAX_ROWS} questions per upload`, { max: CHECKPOINT_SHEET_MAX_ROWS });
      break;
    }
    const lessonRaw = cell(row, col.lesson);
    const lm = /^(?:lesson|session|video)?(\d+)(?:\.0+)?$/.exec(lessonRaw.toLowerCase().replace(/[\s_#:]+/g, ''));
    const lesson = lm ? Number(lm[1]) : NaN;
    if (!Number.isInteger(lesson) || lesson < 1 || lesson > 999) {
      add(line, 'BAD_LESSON', `"${lessonRaw}" is not a lesson number: use 1, 2, 3…`, { value: lessonRaw });
      continue;
    }
    const atRaw = cell(row, col.at);
    const atSec = parseVideoTime(atRaw);
    if (atSec === null || atSec < 1 || atSec > RESUME_MAX_SEC) {
      add(line, 'BAD_TIME', `"${atRaw}" is not a time in the video: use 12:30, 1:02:03 or seconds`, { value: atRaw });
      continue;
    }
    const prompt = cell(row, col.question);
    if (!prompt) {
      add(line, 'NO_QUESTION', 'The question is empty');
      continue;
    }
    const options = Array.from({ length: CHECKPOINT_MAX_OPTIONS }, (_, i) => ({ n: i + 1, label: cell(row, col[`option${i + 1}`]) })).filter((o) => o.label);
    if (options.length < 2) {
      add(line, 'TOO_FEW_OPTIONS', 'Give at least two options', { min: 2 });
      continue;
    }
    const correctRaw = cell(row, col.correct);
    if (!correctRaw) {
      add(line, 'NO_CORRECT', 'Say which option is correct in the "correct" column');
      continue;
    }
    const c = correctRaw.toLowerCase().replace(/^option\s*/, '').replace(/[.)]$/, '');
    const n = /^\d+(?:\.0+)?$/.test(c) ? Number(c.split('.')[0]) : /^[a-f]$/.test(c) ? c.charCodeAt(0) - 96 : NaN;
    if (!Number.isInteger(n) || n < 1 || n > CHECKPOINT_MAX_OPTIONS) {
      add(line, 'BAD_CORRECT', `"${correctRaw}" is not one option number or letter (e.g. 2 or B)`, { value: correctRaw });
      continue;
    }
    if (!options.some((o) => o.n === n)) {
      add(line, 'CORRECT_NOT_AN_OPTION', `The correct answer points to option ${n}, which is empty`, { n });
      continue;
    }
    const explanation = cell(row, col.explanation) || null;
    const parsed = checkpointInputSchema.safeParse({ atSec, prompt, options: options.map((o) => ({ label: o.label, correct: o.n === n })), explanation });
    if (!parsed.success) {
      const field = String(parsed.error.issues[0]?.path[0] ?? '');
      const column = field === 'prompt' ? 'question' : field === 'explanation' ? 'explanation' : 'option';
      add(line, 'TOO_LONG', `The ${column} is too long`, { column });
      continue;
    }
    const list = byLesson.get(lesson) ?? [];
    list.push({ row: line, cp: parsed.data });
    byLesson.set(lesson, list);
  }
  if (count === 0 && !errors.length) add(headerIndex + 2, 'EMPTY', 'There are no questions under the header row');

  const lessons: CheckpointImportInput['lessons'] = [];
  for (const [lesson, list] of [...byLesson].sort((a, b) => a[0] - b[0])) {
    list.sort((a, b) => a.cp.atSec - b.cp.atSec);
    if (list.length > CHECKPOINT_MAX_PER_LESSON) {
      add(list[CHECKPOINT_MAX_PER_LESSON]!.row, 'TOO_MANY_IN_LESSON', `At most ${CHECKPOINT_MAX_PER_LESSON} questions per lesson`, { max: CHECKPOINT_MAX_PER_LESSON, lesson });
      continue;
    }
    const close = list.findIndex((x, i) => i > 0 && x.cp.atSec - list[i - 1]!.cp.atSec < CHECKPOINT_MIN_GAP_SEC);
    if (close > 0) {
      add(list[close]!.row, 'TOO_CLOSE', `Questions in one lesson must be at least ${CHECKPOINT_MIN_GAP_SEC} seconds apart`, { min: CHECKPOINT_MIN_GAP_SEC, lesson });
      continue;
    }
    lessons.push({ lesson, checkpoints: list.map((x) => x.cp) });
  }
  errors.sort((a, b) => a.row - b.row);
  return { lessons, errors, count: Math.min(count, CHECKPOINT_SHEET_MAX_ROWS) };
}
