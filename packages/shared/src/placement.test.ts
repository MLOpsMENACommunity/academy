import { describe, expect, it } from 'vitest';
import {
  parsePlacementDomain,
  parsePlacementLevel,
  parsePlacementSheet,
  PLACEMENT_SHEET_EXAMPLE,
  placementAnswerInputSchema,
  placementCalibration,
  placementConfidenceMatrix,
  placementDeadline,
  placementDomainReady,
  placementLevel,
  placementNextLevel,
  placementPickLevel,
  placementQuestionInputSchema,
  placementRetakeAt,
  placementScore,
  placementSheetRows,
  placementStartLevel,
  placementSubtopics,
  type PlacementAnswer,
} from './placement';

const right = { correct: true } as const;
const wrong = { correct: false } as const;

describe('placement sheet', () => {
  it('reads the template', () => {
    const r = parsePlacementSheet(PLACEMENT_SHEET_EXAMPLE);
    expect(r.errors).toEqual([]);
    expect(r.questions).toHaveLength(3);
    expect(r.questions[0]).toMatchObject({
      domain: 'NLP_LLMS',
      level: 1,
      question: { kind: 'SINGLE', topic: 'Text preprocessing and tokenization' },
    });
    expect(r.questions[2]).toMatchObject({
      domain: 'MLOPS',
      level: 2,
      question: { kind: 'TRUE_FALSE' },
    });
    expect(r.questions[2]!.question.options.find((o) => o.correct)?.labelEn).toBe('False');
  });

  it('needs domain and level columns', () => {
    const r = parsePlacementSheet([['question', 'option1', 'option2', 'correct']]);
    expect(r.errors.map((e) => e.params?.column)).toEqual(['domain', 'level']);
  });

  it('reports bad domains, levels and question rows with their sheet row', () => {
    const r = parsePlacementSheet([
      ['Domain', 'Level', 'Subtopic', 'Question', 'Option 1', 'Option 2', 'Correct'],
      ['nlp', 'senior', 'RAG', 'Q1', 'a', 'b', '1'],
      ['vision', '2', '', 'Q2', 'a', 'b', '1'],
      ['MLOps', '7', '', 'Q3', 'a', 'b', '1'],
      ['k8s', 'junior', '', 'Q4', 'a', '', '1'],
    ]);
    expect(r.questions).toHaveLength(1);
    expect(r.questions[0]).toMatchObject({
      domain: 'NLP_LLMS',
      level: 4,
      question: { topic: 'RAG' },
    });
    expect(r.errors.map((e) => [e.row, e.code])).toEqual([
      [3, 'BAD_DOMAIN'],
      [4, 'BAD_LEVEL'],
      [5, 'TOO_FEW_OPTIONS'],
    ]);
  });

  it('ignores weight and round-trips the export', () => {
    const first = parsePlacementSheet([
      [
        'domain',
        'level',
        'subtopic',
        'type',
        'question',
        'option1',
        'option2',
        'option3',
        'correct',
        'weight',
        'explanation',
      ],
      [
        'PYTHON',
        '1',
        'Data structures',
        'multiple',
        'Which are mutable?',
        'list',
        'tuple',
        'dict',
        '1,3',
        'abc',
        'Lists and dicts change in place.',
      ],
    ]);
    expect(first.errors).toEqual([]);
    const q = first.questions[0]!;
    const rows = placementSheetRows([
      {
        domain: q.domain,
        level: 1,
        active: false,
        subtopic: q.question.topic ?? null,
        kind: q.question.kind,
        promptEn: q.question.promptEn,
        explanationEn: q.question.explanationEn ?? null,
        options: q.question.options.map((o) => ({ labelEn: o.labelEn, correct: o.correct })),
      },
      {
        domain: 'MLOPS',
        level: 2,
        active: true,
        subtopic: null,
        kind: 'TRUE_FALSE',
        promptEn: 'Images are containers.',
        explanationEn: null,
        options: [
          { labelEn: 'True', correct: false },
          { labelEn: 'False', correct: true },
        ],
      },
    ]);
    const again = parsePlacementSheet(rows);
    expect(again.errors).toEqual([]);
    expect(again.questions[0]).toMatchObject({
      domain: 'PYTHON',
      level: 1,
      question: {
        kind: 'MULTIPLE',
        topic: 'Data structures',
        explanationEn: 'Lists and dicts change in place.',
      },
    });
    expect(again.questions[0]!.active).toBe(false);
    expect(again.questions[1]).toMatchObject({ active: true });
    expect(again.questions[1]!.question.options.map((o) => o.correct)).toEqual([false, true]);
  });

  it('reads the active column, ignores any weight column and rejects what cannot export', () => {
    const r = parsePlacementSheet([
      ['domain', 'level', 'question', 'option1', 'option2', 'correct', 'points', 'active'],
      ['MLOPS', '1', 'Q1', 'a', 'b', '1', 'n/a', 'no'],
      ['MLOPS', '1', 'Q2', 'a', 'b', '1', '', ''],
      ['MLOPS', '1', 'Q3', 'a', 'b', '1', '', 'maybe'],
    ]);
    expect(r.questions.map((q) => q.active)).toEqual([false, true]);
    expect(r.errors.map((e) => [e.row, e.code])).toEqual([[4, 'BAD_ACTIVE']]);
    const base = { kind: 'SINGLE', promptEn: 'Q', weight: 1 } as const;
    const many = Array.from({ length: 7 }, (_, i) => ({ labelEn: `o${i}`, correct: i === 0 }));
    expect(placementQuestionInputSchema.safeParse({ domain: 'MLOPS', level: 1, question: { ...base, options: many } }).success).toBe(false);
    const tf = { kind: 'TRUE_FALSE', promptEn: 'Q', weight: 1, options: [{ labelEn: 'Yes', correct: true }, { labelEn: 'No', correct: false }] };
    expect(placementQuestionInputSchema.safeParse({ domain: 'MLOPS', level: 1, question: tf }).success).toBe(false);
  });

  it('reads domain and level words', () => {
    expect(parsePlacementDomain('NLP and LLMs')).toBe('NLP_LLMS');
    expect(parsePlacementDomain('ml-fundamentals')).toBe('ML_FUNDAMENTALS');
    expect(parsePlacementDomain('cooking')).toBeNull();
    expect(parsePlacementLevel('Mid')).toBe(3);
    expect(parsePlacementLevel('3.0')).toBe(3);
    expect(parsePlacementLevel('مبتدئ')).toBe(1);
    expect(parsePlacementLevel('خبير')).toBe(4);
    expect(parsePlacementLevel('5')).toBeNull();
  });
});

describe('placement rules', () => {
  it('starts at the self-rating, junior without one', () => {
    expect(placementStartLevel(null)).toBe(2);
    expect(placementStartLevel(1)).toBe(1);
    expect(placementStartLevel(2)).toBe(1);
    expect(placementStartLevel(3)).toBe(2);
    expect(placementStartLevel(5)).toBe(4);
  });

  it('steps up after two right in a row and down after a wrong answer', () => {
    expect(placementNextLevel(2, [])).toBe(2);
    expect(placementNextLevel(2, [right])).toBe(2);
    expect(placementNextLevel(2, [right, right])).toBe(3);
    expect(placementNextLevel(2, [right, wrong, right])).toBe(1);
    expect(placementNextLevel(2, [wrong, right, right])).toBe(2);
    expect(placementNextLevel(4, [right, right, right, right])).toBe(4);
    expect(placementNextLevel(1, [wrong, wrong])).toBe(1);
    expect(placementNextLevel(4, [wrong, wrong])).toBe(2);
  });

  it('the level is the highest one passed without failing a lower one', () => {
    const at = (level: 1 | 2 | 3 | 4, correct: boolean) => ({ level, correct });
    expect(placementLevel([])).toBe(0);
    expect(placementLevel([at(1, true), at(1, true), at(2, true), at(2, false), at(2, true)])).toBe(
      2,
    );
    // Failed junior: a lucky senior answer doesn't count.
    expect(
      placementLevel([
        at(1, true),
        at(1, true),
        at(2, false),
        at(2, false),
        at(4, true),
        at(4, true),
      ]),
    ).toBe(1);
    // Beginner not asked enough (started higher), mid passed.
    expect(
      placementLevel([at(3, true), at(3, true), at(3, false), at(4, false), at(4, false)]),
    ).toBe(3);
    expect(placementLevel([at(1, false), at(1, false), at(1, true)])).toBe(0);
  });

  it('scores subtopics and flags confident mistakes first', () => {
    const a = (
      subtopic: string | null,
      correct: boolean,
      confidence: PlacementAnswer['confidence'] = 'THINK',
    ): PlacementAnswer => ({ level: 2, correct, confidence, subtopic });
    const s = placementSubtopics([
      a('RAG', true),
      a('rag', true),
      a('Embeddings', false, 'SURE'),
      a('Embeddings', true),
      a(null, false),
      a('Prompting', true),
      a('Prompting', false),
    ]);
    expect(s.map((x) => [x.subtopic, x.status])).toEqual([
      ['Embeddings', 'MISCONCEPTION'],
      ['General', 'GAP'],
      ['Prompting', 'OK'],
      ['RAG', 'STRONG'],
    ]);
    expect(s[0]).toMatchObject({ asked: 2, right: 1, sureWrong: 1 });
  });

  it('counts the confidence matrix, the score and the calibration', () => {
    expect(
      placementConfidenceMatrix([
        { correct: true, confidence: 'SURE' },
        { correct: true, confidence: 'THINK' },
        { correct: true, confidence: 'GUESS' },
        { correct: false, confidence: 'SURE' },
        { correct: false, confidence: 'GUESS' },
        { correct: false, confidence: 'THINK' },
      ]),
    ).toEqual({ knowRight: 2, unsureRight: 1, sureWrong: 1, unsureWrong: 2 });
    expect(placementScore([right, right, wrong])).toBe(67);
    expect(placementScore([])).toBe(0);
    expect(placementCalibration(null, 2)).toBeNull();
    expect(placementCalibration(5, 2)).toBe('OVER');
    expect(placementCalibration(4, 2)).toBe('ABOVE');
    expect(placementCalibration(3, 2)).toBe('MATCH');
    expect(placementCalibration(1, 2)).toBe('UNDER');
  });

  it('a domain is ready with enough questions at every level', () => {
    expect(placementDomainReady([5, 5, 5, 5])).toBe(true);
    expect(placementDomainReady([9, 9, 9, 4])).toBe(false);
  });
});

describe('taking the placement test', () => {
  it('draws from the target level, else the nearest level with questions (lower first)', () => {
    expect(placementPickLevel(3, { 1: 5, 2: 5, 3: 5, 4: 5 })).toBe(3);
    expect(placementPickLevel(3, { 1: 5, 2: 5, 3: 0, 4: 5 })).toBe(2);
    expect(placementPickLevel(3, { 1: 5, 2: 0, 3: 0, 4: 5 })).toBe(4);
    expect(placementPickLevel(1, { 1: 0, 2: 0, 3: 0, 4: 1 })).toBe(4);
    expect(placementPickLevel(2, { 1: 0, 2: 0, 3: 0, 4: 0 })).toBeNull();
  });

  it('opens a retake 30 days after finishing and closes an attempt after 45 minutes', () => {
    const at = new Date('2026-12-01T10:00:00Z');
    expect(placementRetakeAt(at).toISOString()).toBe('2026-12-31T10:00:00.000Z');
    expect(placementDeadline(at).toISOString()).toBe('2026-12-01T10:45:00.000Z');
  });

  it('accepts an answer with option ids and a confidence, nothing else', () => {
    expect(placementAnswerInputSchema.safeParse({ index: 0, chosen: ['1'], confidence: 'SURE' }).success).toBe(true);
    expect(placementAnswerInputSchema.safeParse({ index: 0, chosen: [], confidence: 'SURE' }).success).toBe(false);
    expect(placementAnswerInputSchema.safeParse({ index: 0, chosen: ['1', '1'], confidence: 'SURE' }).success).toBe(false);
    expect(placementAnswerInputSchema.safeParse({ index: 0, chosen: ['x'], confidence: 'SURE' }).success).toBe(false);
    expect(placementAnswerInputSchema.safeParse({ index: 12, chosen: ['1'], confidence: 'SURE' }).success).toBe(false);
    expect(placementAnswerInputSchema.safeParse({ index: 0, chosen: ['1'], confidence: 'MAYBE' }).success).toBe(false);
    expect(placementAnswerInputSchema.safeParse({ index: 0, chosen: ['1'], confidence: 'SURE', correct: true }).success).toBe(false);
  });
});
