import { describe, expect, it } from 'vitest';
import {
  answerPoints,
  dayStreak,
  gameDayKey,
  livePoints,
  pickQuestions,
  previousDayKey,
} from './games';

describe('quiz games', () => {
  it('scores a right answer by speed, with a streak bonus, and late or wrong as 0', () => {
    expect(answerPoints(true, 0, 20_000, 0)).toBe(1000);
    expect(answerPoints(true, 20_000, 20_000, 0)).toBe(500);
    expect(answerPoints(true, 10_000, 20_000, 2)).toBe(950);
    expect(answerPoints(true, 0, 20_000, 9)).toBe(1500);
    expect(answerPoints(false, 0, 20_000, 3)).toBe(0);
    expect(answerPoints(true, 25_000, 20_000, 0)).toBe(0);
  });

  it('changes day at Cairo midnight', () => {
    expect(gameDayKey(new Date('2026-12-18T21:59:00Z'))).toBe('2026-12-18');
    expect(gameDayKey(new Date('2026-12-18T22:01:00Z'))).toBe('2026-12-19');
    expect(previousDayKey('2026-03-01')).toBe('2026-02-28');
  });

  it('counts days in a row ending today or yesterday', () => {
    expect(dayStreak(['2026-12-17', '2026-12-18', '2026-12-19'], '2026-12-19')).toBe(3);
    expect(dayStreak(['2026-12-17', '2026-12-18'], '2026-12-19')).toBe(2);
    expect(dayStreak(['2026-12-15', '2026-12-17'], '2026-12-19')).toBe(0);
  });

  it('picks the same questions for the same seed, and never more than asked', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `q${i}`);
    expect(pickQuestions(ids, 5, 'c:2026-12-19')).toEqual(
      pickQuestions([...ids].reverse(), 5, 'c:2026-12-19'),
    );
    expect(new Set(pickQuestions(ids, 10)).size).toBe(10);
    expect(pickQuestions(ids.slice(0, 3), 10)).toHaveLength(3);
  });

  it('gives live game points per right answer plus the podium bonus', () => {
    expect(livePoints(4, 1)).toBe(14);
    expect(livePoints(4, 3)).toBe(7);
    expect(livePoints(4, 4)).toBe(4);
    expect(livePoints(0, null)).toBe(0);
  });
});
