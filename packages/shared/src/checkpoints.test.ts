import { describe, expect, it } from 'vitest';
import {
  CHECKPOINT_SHEET_EXAMPLE,
  checkpointImportSchema,
  parseCheckpointSheet,
  parseVideoTime,
  rewatchFrom,
} from './checkpoints';

const header = ['lesson', 'at', 'question', 'option1', 'option2', 'option3', 'correct', 'explanation'];

describe('parseVideoTime', () => {
  it('reads minutes:seconds, hours and plain seconds', () => {
    expect(parseVideoTime('12:30')).toBe(750);
    expect(parseVideoTime('1:02:03')).toBe(3723);
    expect(parseVideoTime('750')).toBe(750);
    expect(parseVideoTime('750.0')).toBe(750);
    expect(parseVideoTime(' 0:45 ')).toBe(45);
  });
  it('refuses what is not a time', () => {
    for (const v of ['', 'soon', '12:75', '1:2:3:4', '-5', '12.5']) expect(parseVideoTime(v)).toBeNull();
  });
  it('reads an Excel time cell: without seconds it was minutes:seconds', () => {
    expect(parseVideoTime('1899-12-30T04:30:00.000Z')).toBe(270);
    expect(parseVideoTime('1899-12-30T01:02:03.000Z')).toBe(3723);
  });
  it('reads an Excel time past 24 hours (30:15 typed as minutes:seconds)', () => {
    expect(parseVideoTime('1899-12-31T06:15:00.000Z')).toBe(1815);
    expect(parseVideoTime('1900-01-01T11:00:00.000Z')).toBe(3540);
    expect(parseVideoTime('2026-12-14T10:00:00.000Z')).toBeNull();
  });
});

describe('rewatchFrom', () => {
  it('goes back to the previous question, at most five minutes', () => {
    expect(rewatchFrom(200, [200, 600])).toBe(0);
    expect(rewatchFrom(600, [200, 600])).toBe(300);
    expect(rewatchFrom(600, [450, 600])).toBe(450);
  });
});

describe('parseCheckpointSheet', () => {
  it('reads the template', () => {
    const r = parseCheckpointSheet(CHECKPOINT_SHEET_EXAMPLE);
    expect(r.errors).toEqual([]);
    expect(r.count).toBe(5);
    expect(r.lessons.map((l) => [l.lesson, l.checkpoints.length])).toEqual([
      [1, 2],
      [2, 3],
    ]);
    expect(r.lessons[0]!.checkpoints[0]).toEqual({
      atSec: 270,
      prompt: 'What does MLflow track for each run?',
      options: [
        { label: 'Only the code', correct: false },
        { label: 'Parameters, metrics and artifacts', correct: true },
        { label: 'The GPU temperature', correct: false },
      ],
      explanation: 'Each run logs its parameters, metrics and files.',
    });
    expect(checkpointImportSchema.safeParse({ lessons: r.lessons }).success).toBe(true);
  });

  it('sorts each lesson by time and accepts letters and other header names', () => {
    const r = parseCheckpointSheet([
      ['Lesson #', 'Time', 'Question', 'Choice A', 'Choice B', 'Answer'],
      ['Lesson 3', '10:00', 'Second?', 'x', 'y', 'b'],
      ['3', '120', 'First?', 'x', 'y', 'A'],
    ]);
    expect(r.errors).toEqual([]);
    expect(r.lessons[0]!.lesson).toBe(3);
    expect(r.lessons[0]!.checkpoints.map((c) => [c.atSec, c.prompt, c.options.findIndex((o) => o.correct)])).toEqual([
      [120, 'First?', 0],
      [600, 'Second?', 1],
    ]);
  });

  it('reports each bad row with its row number', () => {
    const r = parseCheckpointSheet([
      header,
      ['x', '1:00', 'Q', 'a', 'b', '', '1'],
      ['1', 'soon', 'Q', 'a', 'b', '', '1'],
      ['1', '1:00', '', 'a', 'b', '', '1'],
      ['1', '1:00', 'Q', 'a', '', '', '1'],
      ['1', '1:00', 'Q', 'a', 'b', '', ''],
      ['1', '1:00', 'Q', 'a', 'b', '', '1,2'],
      ['1', '1:00', 'Q', 'a', 'b', '', '3'],
    ]);
    expect(r.errors.map((e) => [e.row, e.code])).toEqual([
      [2, 'BAD_LESSON'],
      [3, 'BAD_TIME'],
      [4, 'NO_QUESTION'],
      [5, 'TOO_FEW_OPTIONS'],
      [6, 'NO_CORRECT'],
      [7, 'BAD_CORRECT'],
      [8, 'CORRECT_NOT_AN_OPTION'],
    ]);
  });

  it('needs the main columns', () => {
    const r = parseCheckpointSheet([['lesson', 'question', 'option1', 'option2']]);
    expect(r.errors.map((e) => e.params?.column)).toEqual(['at', 'correct']);
  });

  it('refuses questions too close together, and too many in a lesson', () => {
    const close = parseCheckpointSheet([header, ['1', '1:00', 'A', 'a', 'b', '', '1'], ['1', '1:20', 'B', 'a', 'b', '', '1']]);
    expect(close.errors.map((e) => [e.row, e.code])).toEqual([[3, 'TOO_CLOSE']]);
    expect(close.lessons).toEqual([]);
    const many = parseCheckpointSheet([header, ...Array.from({ length: 21 }, (_, i) => ['2', String(60 * (i + 1)), `Q${i}`, 'a', 'b', '', '1'])]);
    expect(many.errors.map((e) => e.code)).toEqual(['TOO_MANY_IN_LESSON']);
  });

  it('an empty file or header only is an error', () => {
    expect(parseCheckpointSheet([]).errors[0]!.code).toBe('EMPTY');
    expect(parseCheckpointSheet([header]).errors[0]!.code).toBe('EMPTY');
  });
});

describe('checkpointImportSchema', () => {
  const cp = (atSec: number) => ({ atSec, prompt: 'Q', options: [{ label: 'a', correct: true }, { label: 'b', correct: false }] });
  it('needs exactly one right option', () => {
    expect(checkpointImportSchema.safeParse({ lessons: [{ lesson: 1, checkpoints: [{ ...cp(60), options: [{ label: 'a', correct: true }, { label: 'b', correct: true }] }] }] }).success).toBe(false);
  });
  it('refuses a lesson twice and questions closer than 30 s', () => {
    expect(checkpointImportSchema.safeParse({ lessons: [{ lesson: 1, checkpoints: [cp(60)] }, { lesson: 1, checkpoints: [cp(60)] }] }).success).toBe(false);
    expect(checkpointImportSchema.safeParse({ lessons: [{ lesson: 1, checkpoints: [cp(60), cp(80)] }] }).success).toBe(false);
    expect(checkpointImportSchema.safeParse({ lessons: [{ lesson: 1, checkpoints: [] }] }).success).toBe(true);
  });
});
