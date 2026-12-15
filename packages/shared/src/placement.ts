import { z } from 'zod';
import { normalizeTopic, quizQuestionInputSchema, TOPIC_MAX } from './assessments';
import type { Skill } from './enums';
import {
  normalizeSheetWord as norm,
  parseQuizSheet,
  QUIZ_SHEET_COLUMNS,
  QUIZ_SHEET_MAX_OPTIONS,
  type QuizSheetError,
  type QuizSheetErrorCode,
} from './quiz-sheet';
import type { Localized as LocalizedText } from './labels';

/**
 * Placement test (FEATURES.md 6.1): a student picks a domain (NLP and LLMs, MLOps…) and answers a
 * short adaptive test drawn from a question bank. The result is a level per domain, a score per
 * subtopic, and calibration feedback: how well what they think they know matches what they know.
 *
 * Everything here is pure, so the API, the web app and the tests share it. No AI at run time: the
 * bank is written once (by instructors, or drafted with Claude and reviewed) and uploaded from a
 * spreadsheet like the quiz import; levels come from the fixed rules below.
 *
 * Question difficulty and result levels use one scale:
 *   1 BEGINNER  knows the words and the basic ideas
 *   2 JUNIOR    can use the common tools for standard tasks
 *   3 MID       understands why things work and can debug them
 *   4 SENIOR    makes design trade-offs and handles production edge cases
 * A result of 0 (NEW) means not yet at the beginner level.
 */

// ------------------------------------------------------------------ domains

export const PLACEMENT_DOMAINS = [
  'PYTHON',
  'ML_FUNDAMENTALS',
  'DEEP_LEARNING',
  'NLP_LLMS',
  'MLOPS',
  'KUBERNETES',
] as const;
export type PlacementDomain = (typeof PLACEMENT_DOMAINS)[number];

export interface PlacementDomainInfo {
  label: LocalizedText;
  /** The profile skill this domain measures (the self-rating 1–5 it is compared with). */
  skill: Skill;
  /** Suggested subtopics, for the template and the admin's coverage view (others are allowed). */
  subtopics: readonly string[];
}

export const PLACEMENT_DOMAIN_INFO: Record<PlacementDomain, PlacementDomainInfo> = {
  PYTHON: {
    label: { en: 'Python', ar: 'Python', fr: 'Python' },
    skill: 'PYTHON',
    subtopics: [
      'Data structures',
      'Functions and scope',
      'OOP',
      'Iterators and generators',
      'Errors and testing',
      'Packaging and environments',
      'NumPy and pandas',
      'Concurrency',
    ],
  },
  ML_FUNDAMENTALS: {
    label: { en: 'Machine learning fundamentals', ar: 'أساسيات تعلّم الآلة', fr: 'Fondamentaux du machine learning' },
    skill: 'ML_FUNDAMENTALS',
    subtopics: [
      'Problem framing',
      'Data splits and leakage',
      'Bias and variance',
      'Metrics',
      'Linear models',
      'Trees and ensembles',
      'Feature engineering',
      'Model selection',
    ],
  },
  DEEP_LEARNING: {
    label: { en: 'Deep learning', ar: 'التعلّم العميق', fr: 'Deep learning' },
    skill: 'DEEP_LEARNING',
    subtopics: [
      'Backpropagation',
      'Optimization',
      'Regularization',
      'CNNs',
      'RNNs',
      'Training at scale',
    ],
  },
  NLP_LLMS: {
    label: { en: 'NLP and LLMs', ar: 'معالجة اللغة ونماذج اللغة الكبيرة', fr: 'NLP et LLM' },
    skill: 'LLMS_RAG',
    subtopics: [
      'Text preprocessing and tokenization',
      'Embeddings',
      'Transformers and attention',
      'Pretrained models and fine-tuning',
      'Prompting',
      'RAG',
      'LLM evaluation',
      'LLM serving and cost',
    ],
  },
  MLOPS: {
    label: { en: 'MLOps', ar: 'MLOps', fr: 'MLOps' },
    skill: 'MLOPS_TOOLING',
    subtopics: [
      'ML lifecycle',
      'Experiment tracking',
      'Data and model versioning',
      'Pipelines and orchestration',
      'Containers',
      'CI/CD for ML',
      'Model serving',
      'Monitoring and drift',
    ],
  },
  KUBERNETES: {
    label: { en: 'Kubernetes', ar: 'Kubernetes', fr: 'Kubernetes' },
    skill: 'KUBERNETES',
    subtopics: [
      'Pods and deployments',
      'Services and networking',
      'Config and secrets',
      'Storage',
      'Scaling',
      'Troubleshooting',
      'ML on Kubernetes',
    ],
  },
};

// ------------------------------------------------------------------ levels

export const PLACEMENT_LEVELS = [1, 2, 3, 4] as const;
export type PlacementQuestionLevel = (typeof PLACEMENT_LEVELS)[number];
/** A result: 0 = not yet beginner, then the question levels. */
export type PlacementResultLevel = 0 | PlacementQuestionLevel;

export const PLACEMENT_LEVEL_KEYS = ['NEW', 'BEGINNER', 'JUNIOR', 'MID', 'SENIOR'] as const;
export type PlacementLevelKey = (typeof PLACEMENT_LEVEL_KEYS)[number];

export const placementLevelLabels: Record<PlacementLevelKey, LocalizedText> = {
  NEW: { en: 'New to this', ar: 'جديد في المجال', fr: 'Débutant complet' },
  BEGINNER: { en: 'Beginner', ar: 'أساسي', fr: 'Débutant' },
  JUNIOR: { en: 'Junior', ar: 'مبتدئ (Junior)', fr: 'Junior' },
  MID: { en: 'Mid-level', ar: 'متوسط الخبرة (Mid)', fr: 'Intermédiaire' },
  SENIOR: { en: 'Senior', ar: 'خبير (Senior)', fr: 'Senior' },
};

export function placementLevelKey(level: number): PlacementLevelKey {
  return PLACEMENT_LEVEL_KEYS[Math.max(0, Math.min(4, Math.round(level)))]!;
}

/** Words a sheet may use for a level (any case; Arabic too). */
const LEVEL_WORDS: Record<string, PlacementQuestionLevel> = {
  '1': 1,
  beginner: 1,
  basic: 1,
  easy: 1,
  'مبتدئ': 1,
  'أساسي': 1,
  '2': 2,
  junior: 2,
  intermediate: 2,
  'جونيور': 2,
  '3': 3,
  mid: 3,
  midlevel: 3,
  middle: 3,
  advanced: 3,
  'متوسط': 3,
  '4': 4,
  senior: 4,
  expert: 4,
  hard: 4,
  'خبير': 4,
  'سينيور': 4,
};

export function parsePlacementLevel(value: string): PlacementQuestionLevel | null {
  const v = norm(value.trim().replace(/\.0+$/, ''));
  return LEVEL_WORDS[v] ?? null;
}

/** A domain as written in a sheet: its key (NLP_LLMS, nlp-llms) or its English name, or a short alias. */
const DOMAIN_ALIASES: Record<string, PlacementDomain> = {
  python: 'PYTHON',
  ml: 'ML_FUNDAMENTALS',
  machinelearning: 'ML_FUNDAMENTALS',
  dl: 'DEEP_LEARNING',
  nlp: 'NLP_LLMS',
  llm: 'NLP_LLMS',
  llms: 'NLP_LLMS',
  k8s: 'KUBERNETES',
};

export function parsePlacementDomain(value: string): PlacementDomain | null {
  const v = norm(value);
  if (!v) return null;
  for (const d of PLACEMENT_DOMAINS) {
    if (norm(d) === v || norm(PLACEMENT_DOMAIN_INFO[d].label.en) === v) return d;
  }
  return DOMAIN_ALIASES[v] ?? null;
}

// ------------------------------------------------------------------ the bank

/** Questions per domain in one test. */
export const PLACEMENT_TEST_LENGTH = 12;
/** A domain opens to students once every level has this many active questions. */
export const PLACEMENT_MIN_PER_LEVEL = 5;
/** Rows per upload. */
export const PLACEMENT_SHEET_MAX_ROWS = 1000;

export const placementOptionSchema = z.object({
  labelEn: z.string().trim().min(1).max(500),
  correct: z.boolean(),
});
export type PlacementOption = z.infer<typeof placementOptionSchema>;

/** One question of an upload: the quiz question rules, plus where it sits in the bank. */
export const placementQuestionInputSchema = z
  .object({
    domain: z.enum(PLACEMENT_DOMAINS),
    level: z.number().int().min(1).max(4),
    /** Off questions stay in the bank but are never drawn (the export keeps this). */
    active: z.boolean().default(true),
    question: quizQuestionInputSchema,
  })
  .superRefine((q, ctx) => {
    // What the spreadsheet can hold, so every question exports and uploads back unchanged.
    if (q.question.options.length > QUIZ_SHEET_MAX_OPTIONS) {
      ctx.addIssue({ code: 'custom', path: ['question', 'options'], message: `At most ${QUIZ_SHEET_MAX_OPTIONS} options` });
    }
    if (q.question.kind === 'TRUE_FALSE' && q.question.options.map((o) => o.labelEn).join('|') !== 'True|False') {
      ctx.addIssue({ code: 'custom', path: ['question', 'options'], message: 'A true/false question has the options True and False' });
    }
  });
export type PlacementQuestionInput = z.infer<typeof placementQuestionInputSchema>;

/**
 * POST /admin/placement/import. ADD keeps the bank and adds these; REPLACE first removes every
 * question of the domains this upload has (other domains are untouched), so an exported bank can be
 * edited in Excel and uploaded back.
 */
export const placementImportSchema = z.object({
  mode: z.enum(['ADD', 'REPLACE']),
  questions: z.array(placementQuestionInputSchema).min(1).max(PLACEMENT_SHEET_MAX_ROWS),
});
export type PlacementImportInput = z.infer<typeof placementImportSchema>;

export const placementQuestionPatchSchema = z.object({ active: z.boolean() }).strict();
export type PlacementQuestionPatch = z.infer<typeof placementQuestionPatchSchema>;

export interface AdminPlacementQuestionDto {
  id: string;
  domain: PlacementDomain;
  level: PlacementQuestionLevel;
  subtopic: string | null;
  kind: 'SINGLE' | 'MULTIPLE' | 'TRUE_FALSE';
  promptEn: string;
  explanationEn: string | null;
  options: PlacementOption[];
  active: boolean;
  createdAt: string;
}

export interface PlacementDomainCoverageDto {
  domain: PlacementDomain;
  /** Active questions per level, index 0 = level 1. */
  byLevel: [number, number, number, number];
  active: number;
  inactive: number;
  /** Students can take it (PLACEMENT_MIN_PER_LEVEL at every level). */
  ready: boolean;
}

export interface AdminPlacementOverviewDto {
  domains: PlacementDomainCoverageDto[];
}

export interface PlacementImportResultDto {
  added: number;
  removed: number;
}

export function placementDomainReady(byLevel: readonly number[]): boolean {
  return PLACEMENT_LEVELS.every((l) => (byLevel[l - 1] ?? 0) >= PLACEMENT_MIN_PER_LEVEL);
}

// ------------------------------------------------------------------ spreadsheet

/**
 * The bank as a spreadsheet: the quiz upload's columns (quiz-sheet.ts) plus
 *   domain    PYTHON, ML_FUNDAMENTALS, DEEP_LEARNING, NLP_LLMS, MLOPS, KUBERNETES (or its name)
 *   level     1–4 or beginner / junior / mid / senior
 *   subtopic  optional, up to 60 characters: the part of the domain (scores and the roadmap use it)
 *   active    optional: no (or off, false, 0) keeps the question in the bank without drawing it
 * `weight` is ignored (every placement question counts the same).
 */
export const PLACEMENT_SHEET_COLUMNS = [
  'domain',
  'level',
  'subtopic',
  ...QUIZ_SHEET_COLUMNS.filter((c) => c !== 'weight' && c !== 'topic'), 'active'] as const;

export const PLACEMENT_SHEET_EXAMPLE: string[][] = [
  [...PLACEMENT_SHEET_COLUMNS],
  [
    'NLP_LLMS',
    '1',
    'Text preprocessing and tokenization',
    'single',
    'What does a tokenizer produce from a sentence?',
    'A list of tokens (ids)',
    'A probability',
    'An image',
    '',
    '',
    '',
    '1',
    'Tokenizers split text into units and map them to ids the model reads.', 'yes',
  ],
  [
    'MLOPS',
    '3',
    'Monitoring and drift',
    'single',
    'Accuracy dropped in production while input distributions look unchanged. What is the most likely cause?',
    'Data drift',
    'Concept drift: the relation between inputs and labels changed',
    'The container ran out of memory',
    '',
    '',
    '',
    '2',
    'Same inputs, different right answers: that is concept drift.', 'yes',
  ],
  [
    'MLOPS',
    '2',
    'Containers',
    'true_false',
    'A Docker image and a running container are the same thing.',
    '',
    '',
    '',
    '',
    '',
    '',
    'false',
    'An image is the template; a container is a running instance of it.', 'yes',
  ],
];

export interface PlacementSheetResult {
  questions: PlacementQuestionInput[];
  errors: PlacementSheetError[];
  rowCount: number;
}

export type PlacementSheetErrorCode = QuizSheetErrorCode | 'BAD_DOMAIN' | 'BAD_LEVEL' | 'BAD_ACTIVE';
export interface PlacementSheetError extends Omit<QuizSheetError, 'code'> {
  code: PlacementSheetErrorCode;
}

type PlacementColumn = 'domain' | 'level' | 'subtopic' | 'active';
/** Headers the quiz parser reads as the weight column (ignored here). */
const WEIGHT_HEADERS = new Set(['weight', 'points', 'marks', 'score']);
const ON_WORDS = new Set(['', 'yes', 'y', 'true', 'on', '1', 'active', 'نعم']);
const OFF_WORDS = new Set(['no', 'n', 'false', 'off', '0', 'inactive', 'لا']);

function placementColumn(header: string): PlacementColumn | null {
  const h = norm(header);
  if (h === 'active' || h === 'on' || h === 'enabled') return 'active';
  if (h === 'domain' || h === 'track' || h === 'field') return 'domain';
  if (h === 'level' || h === 'difficulty') return 'level';
  if (h === 'subtopic' || h === 'subtopics' || h === 'topic' || h === 'skill') return 'subtopic';
  return null;
}

/**
 * Spreadsheet rows (as text) → bank questions, with an error per bad row (its row in the sheet).
 * The question columns follow the quiz upload exactly (parseQuizSheet checks each row).
 */
export function parsePlacementSheet(rows: string[][]): PlacementSheetResult {
  const errors: PlacementSheetError[] = [];
  const questions: PlacementQuestionInput[] = [];
  const blank = (r: string[] | undefined) => !r || r.every((c) => (c ?? '').trim() === '');
  const headerIndex = rows.findIndex((r) => !blank(r));
  if (headerIndex < 0)
    return {
      questions,
      errors: [{ row: 1, code: 'EMPTY', message: 'The file is empty' }],
      rowCount: 0,
    };

  const header = rows[headerIndex]!;
  const col: Partial<Record<PlacementColumn, number>> = {};
  header.forEach((h, i) => {
    const key = placementColumn(h ?? '');
    if (key && col[key] === undefined) col[key] = i;
  });
  const headerRow = headerIndex + 1;
  for (const required of ['domain', 'level'] as const) {
    if (col[required] === undefined)
      errors.push({
        row: headerRow,
        code: 'MISSING_COLUMN',
        message: `The header row has no "${required}" column`,
        params: { column: required },
      });
  }
  // The quiz parser sees our subtopic as its topic, and never our domain or level columns (its
  // header aliases include "domain" for the topic).
  const quizHeader = header.map((h, i) =>
    i === col.subtopic ? 'topic' : placementColumn(h ?? '') || WEIGHT_HEADERS.has(norm(h ?? '')) ? '' : (h ?? ''),
  );
  if (!errors.length) {
    const check = parseQuizSheet([quizHeader]);
    for (const e of check.errors)
      if (e.code === 'MISSING_COLUMN') errors.push({ ...e, row: headerRow });
  }
  if (errors.length) return { questions, errors, rowCount: 0 };

  let rowCount = 0;
  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r]!;
    if (blank(row)) continue;
    rowCount++;
    const line = r + 1;
    if (rowCount > PLACEMENT_SHEET_MAX_ROWS) {
      errors.push({
        row: line,
        code: 'TOO_MANY_QUESTIONS',
        message: `At most ${PLACEMENT_SHEET_MAX_ROWS} questions per upload`,
        params: { max: PLACEMENT_SHEET_MAX_ROWS },
      });
      break;
    }
    const domainRaw = (row[col.domain!] ?? '').trim();
    const domain = parsePlacementDomain(domainRaw);
    if (!domain) {
      errors.push({
        row: line,
        code: 'BAD_DOMAIN',
        message: `Unknown domain "${domainRaw}": use one of ${PLACEMENT_DOMAINS.join(', ')}`,
        params: { value: domainRaw },
      });
      continue;
    }
    const levelRaw = (row[col.level!] ?? '').trim();
    const level = parsePlacementLevel(levelRaw);
    if (!level) {
      errors.push({
        row: line,
        code: 'BAD_LEVEL',
        message: `The level "${levelRaw}" must be 1–4 (beginner, junior, mid, senior)`,
        params: { value: levelRaw },
      });
      continue;
    }
    const activeRaw = col.active === undefined ? '' : norm(row[col.active] ?? '');
    if (!ON_WORDS.has(activeRaw) && !OFF_WORDS.has(activeRaw)) {
      const value = row[col.active!] ?? '';
      errors.push({ row: line, code: 'BAD_ACTIVE', message: `The active value "${value}" must be yes or no`, params: { value } });
      continue;
    }
    const parsed = parseQuizSheet([quizHeader, row]);
    if (parsed.errors.length) {
      for (const e of parsed.errors) errors.push({ ...e, row: line });
      continue;
    }
    const q = parsed.questions[0]!;
    questions.push({
      domain,
      level,
      active: !OFF_WORDS.has(activeRaw),
      question: { ...q, topic: col.subtopic === undefined ? null : (q.topic ?? null) },
    });
  }
  if (rowCount === 0 && !errors.length)
    errors.push({
      row: headerRow + 1,
      code: 'EMPTY',
      message: 'There are no questions under the header row',
    });
  return { questions, errors, rowCount };
}

/** The bank → spreadsheet rows (the export, which uploads back unchanged). */
export function placementSheetRows(
  questions: readonly Pick<
    AdminPlacementQuestionDto,
    'domain' | 'level' | 'subtopic' | 'kind' | 'promptEn' | 'explanationEn' | 'options' | 'active'
  >[],
): string[][] {
  const rows: string[][] = [[...PLACEMENT_SHEET_COLUMNS]];
  const optionCount = PLACEMENT_SHEET_COLUMNS.filter((c) => c.startsWith('option')).length;
  for (const q of questions) {
    const tf = q.kind === 'TRUE_FALSE';
    const options = tf ? [] : q.options.map((o) => o.labelEn);
    const correct = tf
      ? String(q.options.find((o) => o.correct)?.labelEn.toLowerCase() === 'true')
      : q.options
          .map((o, i) => (o.correct ? String(i + 1) : ''))
          .filter(Boolean)
          .join(',');
    const type = tf ? 'true_false' : q.kind === 'MULTIPLE' ? 'multiple' : 'single';
    rows.push([
      q.domain,
      String(q.level),
      q.subtopic ?? '',
      type,
      q.promptEn,
      ...Array.from({ length: optionCount }, (_, i) => options[i] ?? ''),
      correct,
      q.explanationEn ?? '',
      q.active ? 'yes' : 'no',
    ]);
  }
  return rows;
}

// ------------------------------------------------------------------ the adaptive test

export const PLACEMENT_CONFIDENCES = ['SURE', 'THINK', 'GUESS'] as const;
export type PlacementConfidence = (typeof PLACEMENT_CONFIDENCES)[number];

export const placementConfidenceLabels: Record<PlacementConfidence, LocalizedText> = {
  SURE: { en: 'I’m sure', ar: 'متأكد', fr: 'J’en suis sûr' },
  THINK: { en: 'I think so', ar: 'أظن ذلك', fr: 'Je pense' },
  GUESS: { en: 'I’m guessing', ar: 'أخمّن', fr: 'Je devine' },
};

/** One answered question, as the rules need it. */
export interface PlacementAnswer {
  level: PlacementQuestionLevel;
  correct: boolean;
  confidence: PlacementConfidence;
  subtopic: string | null;
}

/** Right answers in a row, at one level, that move the test a level up. */
export const PLACEMENT_STEP_UP_AFTER = 2;
/** A level is reached with at least this share right among at least PLACEMENT_LEVEL_MIN_ASKED of its questions. */
export const PLACEMENT_PASS_RATE = 0.6;
export const PLACEMENT_LEVEL_MIN_ASKED = 2;

/**
 * Where the test starts: the level the self-rating (1–5) claims, read as in placementCalibration
 * (rating r matches result level r − 1: 3 → junior, 5 → senior; 1 and 2 → beginner), else junior.
 */
export function placementStartLevel(selfRating: number | null | undefined): PlacementQuestionLevel {
  if (!selfRating) return 2;
  return Math.max(1, Math.min(4, Math.round(selfRating) - 1)) as PlacementQuestionLevel;
}

/**
 * The level of the next question: start at `start`; PLACEMENT_STEP_UP_AFTER right answers in a row
 * at a level move up one, a wrong answer moves down one (within 1–4).
 */
export function placementNextLevel(
  start: PlacementQuestionLevel,
  answers: readonly Pick<PlacementAnswer, 'correct'>[],
): PlacementQuestionLevel {
  let level: number = start;
  let streak = 0;
  for (const a of answers) {
    if (a.correct) {
      streak++;
      if (streak >= PLACEMENT_STEP_UP_AFTER && level < 4) {
        level++;
        streak = 0;
      }
    } else {
      streak = 0;
      if (level > 1) level--;
    }
  }
  return level as PlacementQuestionLevel;
}

/**
 * The measured level: the highest level where the student got at least PLACEMENT_PASS_RATE right
 * (of PLACEMENT_LEVEL_MIN_ASKED questions or more), counting a level as reached only if every level
 * below it that was asked is reached too (a lucky senior answer over failed basics doesn't count).
 * When a higher level was passed but a lower one wasn't asked enough, the higher one still counts.
 */
export function placementLevel(
  answers: readonly Pick<PlacementAnswer, 'level' | 'correct'>[],
): PlacementResultLevel {
  let result: PlacementResultLevel = 0;
  for (const level of PLACEMENT_LEVELS) {
    const at = answers.filter((a) => a.level === level);
    if (at.length < PLACEMENT_LEVEL_MIN_ASKED) continue;
    const rate = at.filter((a) => a.correct).length / at.length;
    if (rate >= PLACEMENT_PASS_RATE) result = level;
    else break;
  }
  return result;
}

export type SubtopicStatus = 'STRONG' | 'OK' | 'GAP' | 'MISCONCEPTION';

export interface PlacementSubtopicScore {
  subtopic: string;
  asked: number;
  right: number;
  /** Answered "sure" and got it wrong. */
  sureWrong: number;
  status: SubtopicStatus;
}

/** "General" for questions without a subtopic. */
export const PLACEMENT_GENERAL_SUBTOPIC = 'General';

/**
 * Per subtopic: MISCONCEPTION when any answer was confidently wrong (the first thing to fix),
 * STRONG at 80% or more, OK at 50% or more, else GAP. Sorted: misconceptions, gaps, ok, strong.
 */
export function placementSubtopics(answers: readonly PlacementAnswer[]): PlacementSubtopicScore[] {
  // Grouped regardless of case (like assessment topics); the first spelling seen is the label.
  const map = new Map<string, PlacementSubtopicScore>();
  for (const a of answers) {
    const label = normalizeTopic(a.subtopic) ?? PLACEMENT_GENERAL_SUBTOPIC;
    const key = label.toLowerCase();
    const s = map.get(key) ?? {
      subtopic: label,
      asked: 0,
      right: 0,
      sureWrong: 0,
      status: 'GAP' as SubtopicStatus,
    };
    s.asked++;
    if (a.correct) s.right++;
    else if (a.confidence === 'SURE') s.sureWrong++;
    map.set(key, s);
  }
  const order: Record<SubtopicStatus, number> = { MISCONCEPTION: 0, GAP: 1, OK: 2, STRONG: 3 };
  return [...map.values()]
    .map((s) => {
      const rate = s.right / s.asked;
      const status: SubtopicStatus =
        s.sureWrong > 0 ? 'MISCONCEPTION' : rate >= 0.8 ? 'STRONG' : rate >= 0.5 ? 'OK' : 'GAP';
      return { ...s, status };
    })
    .sort((a, b) => order[a.status] - order[b.status] || a.subtopic.localeCompare(b.subtopic));
}

/** The four kinds of answer by confidence and correctness. */
export interface PlacementConfidenceMatrix {
  /** Sure (or think) and right: solid knowledge. */
  knowRight: number;
  /** Sure and wrong: a misconception. */
  sureWrong: number;
  /** Guessing (or think) and right: knows more than they believe. */
  unsureRight: number;
  /** Guessing and wrong: an honest gap. */
  unsureWrong: number;
}

export function placementConfidenceMatrix(
  answers: readonly Pick<PlacementAnswer, 'correct' | 'confidence'>[],
): PlacementConfidenceMatrix {
  const m: PlacementConfidenceMatrix = {
    knowRight: 0,
    sureWrong: 0,
    unsureRight: 0,
    unsureWrong: 0,
  };
  for (const a of answers) {
    if (a.correct) {
      if (a.confidence === 'GUESS') m.unsureRight++;
      else m.knowRight++;
    } else if (a.confidence === 'SURE') m.sureWrong++;
    else m.unsureWrong++;
  }
  return m;
}

/**
 * How the self-rating (1–5) compares with the measured level (0–4, read as 1–5 by adding one):
 *   OVER   rated two or more steps above the result
 *   ABOVE  one step above
 *   MATCH  the same
 *   UNDER  below the result (knows more than they think)
 * Null when there is no self-rating.
 */
export type PlacementCalibration = 'OVER' | 'ABOVE' | 'MATCH' | 'UNDER';

export function placementCalibration(
  selfRating: number | null | undefined,
  level: PlacementResultLevel,
): PlacementCalibration | null {
  if (!selfRating) return null;
  const gap = Math.round(selfRating) - (level + 1);
  return gap >= 2 ? 'OVER' : gap === 1 ? 'ABOVE' : gap === 0 ? 'MATCH' : 'UNDER';
}

/** Whole percent right. */
export function placementScore(answers: readonly Pick<PlacementAnswer, 'correct'>[]): number {
  if (!answers.length) return 0;
  return Math.round((answers.filter((a) => a.correct).length / answers.length) * 100);
}

/** Subtopic labels are kept as written (the topic rule: trimmed, inner spaces collapsed, ≤ 60). */
export const PLACEMENT_SUBTOPIC_MAX = TOPIC_MAX;

// ------------------------------------------------------------------ taking the test

/** A finished domain can be taken again this many days later. */
export const PLACEMENT_RETAKE_DAYS = 30;
/** An attempt not finished this many minutes after it started is closed with the answers given. */
export const PLACEMENT_TIME_LIMIT_MIN = 45;

/**
 * Integrity signals of the placement test (the same kinds as proctored lessons, integrity.ts):
 * leaving the page while a question is on screen, trying to copy a question. Recorded on the
 * attempt and shown to the student and the academy team; they never change the result.
 */
export const PLACEMENT_INTEGRITY_KINDS = ['PAGE_LEFT_QUESTION', 'COPY_QUESTION'] as const;
export type PlacementIntegrityKind = (typeof PLACEMENT_INTEGRITY_KINDS)[number];
export type PlacementIntegrityCounts = Partial<Record<PlacementIntegrityKind, number>>;

/**
 * POST /placement/attempts/:id/answer. `index` is the question number being answered (from 0), so
 * a repeated click can't answer the next question; `chosen` are option ids ("0", "1"…).
 */
export const placementAnswerInputSchema = z
  .object({
    index: z.number().int().min(0).max(PLACEMENT_TEST_LENGTH - 1),
    chosen: z
      .array(z.string().regex(/^[0-9]$/))
      .min(1)
      .max(QUIZ_SHEET_MAX_OPTIONS)
      .refine((c) => new Set(c).size === c.length, 'Each option once'),
    confidence: z.enum(PLACEMENT_CONFIDENCES),
  })
  .strict();
export type PlacementAnswerInput = z.infer<typeof placementAnswerInputSchema>;

/** POST /placement/attempts/:id/integrity */
export const placementIntegrityInputSchema = z.object({ kind: z.enum(PLACEMENT_INTEGRITY_KINDS) }).strict();
export type PlacementIntegrityInput = z.infer<typeof placementIntegrityInputSchema>;

/** When a domain finished at `finishedAt` can be taken again. */
export function placementRetakeAt(finishedAt: Date): Date {
  return new Date(finishedAt.getTime() + PLACEMENT_RETAKE_DAYS * 86_400_000);
}

/** When an attempt started at `startedAt` closes by itself. */
export function placementDeadline(startedAt: Date): Date {
  return new Date(startedAt.getTime() + PLACEMENT_TIME_LIMIT_MIN * 60_000);
}

/**
 * The level to draw the next question from: `target` when it still has unused questions, else the
 * nearest level that has some (the lower one on a tie, so a short bank never over-rates anyone).
 * Null when no level has any left (the test ends early).
 */
export function placementPickLevel(
  target: PlacementQuestionLevel,
  unused: Readonly<Record<PlacementQuestionLevel, number>>,
): PlacementQuestionLevel | null {
  for (let d = 0; d < PLACEMENT_LEVELS.length; d++) {
    for (const l of [target - d, target + d]) {
      if (l >= 1 && l <= 4 && unused[l as PlacementQuestionLevel] > 0) return l as PlacementQuestionLevel;
    }
  }
  return null;
}

/** One question as the student sees it: no answer key, options by id. */
export interface PlacementQuestionDto {
  kind: 'SINGLE' | 'MULTIPLE' | 'TRUE_FALSE';
  promptEn: string;
  options: { id: string; labelEn: string }[];
}

/** The attempt while it is running: the question to answer now. */
export interface PlacementStepDto {
  attemptId: string;
  domain: PlacementDomain;
  /** The question number, from 0. */
  index: number;
  total: number;
  deadline: string;
  serverNow: string;
  question: PlacementQuestionDto;
}

/** One answered question in the result's review. */
export interface PlacementReviewItemDto {
  level: PlacementQuestionLevel;
  subtopic: string | null;
  kind: 'SINGLE' | 'MULTIPLE' | 'TRUE_FALSE';
  promptEn: string;
  explanationEn: string | null;
  options: { id: string; labelEn: string; correct: boolean }[];
  chosen: string[];
  correct: boolean;
  confidence: PlacementConfidence;
}

export interface PlacementResultDto {
  attemptId: string;
  domain: PlacementDomain;
  level: PlacementResultLevel;
  /** Whole percent right. */
  score: number;
  answered: number;
  /** The profile's self-rating (1–5) for this domain's skill when the test started. */
  selfRating: number | null;
  calibration: PlacementCalibration | null;
  subtopics: PlacementSubtopicScore[];
  matrix: PlacementConfidenceMatrix;
  review: PlacementReviewItemDto[];
  integrity: PlacementIntegrityCounts;
  /** Closed by the time limit rather than by the last answer. */
  timedOut: boolean;
  startedAt: string;
  finishedAt: string;
  retakeAt: string;
}

export type PlacementAttemptDto =
  | { status: 'IN_PROGRESS'; step: PlacementStepDto }
  | { status: 'DONE'; result: PlacementResultDto };

/** GET /placement: every domain, whether it can be taken, and my latest result. */
export interface PlacementDomainStatusDto {
  domain: PlacementDomain;
  /** The bank has enough questions for students. */
  ready: boolean;
  /** An attempt I started and haven't finished (resume it). */
  inProgressId: string | null;
  last: { attemptId: string; level: PlacementResultLevel; score: number; finishedAt: string } | null;
  /** Set while I have to wait before taking it again. */
  retakeAt: string | null;
}

export interface PlacementHomeDto {
  domains: PlacementDomainStatusDto[];
}
