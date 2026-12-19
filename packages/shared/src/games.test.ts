import { describe, expect, it } from 'vitest';
import {
  answerPoints,
  cloudWord,
  dayStreak,
  gameAnswerSchema,
  gameDayKey,
  isRightPick,
  liveGameAnswerSchema,
  liveGameCreateSchema,
  livePoints,
  livePollAnswerSchema,
  livePollCreateSchema,
  pickedIds,
  pickQuestions,
  previousDayKey,
  smallestTeam,
  teamScores,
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

describe('live game extras', () => {
  it('multiple select is right only with exactly the right options', () => {
    expect(isRightPick(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(isRightPick(['a'], ['a', 'b'])).toBe(false);
    expect(isRightPick(['a', 'b', 'c'], ['a', 'b'])).toBe(false);
    expect(isRightPick([], ['a'])).toBe(false);
  });

  it('reads one or several picks, without duplicates', () => {
    expect(pickedIds({ optionId: 'a' })).toEqual(['a']);
    expect(pickedIds({ optionIds: ['a', 'b', 'a'] })).toEqual(['a', 'b']);
    expect(gameAnswerSchema.safeParse({ optionId: 'a', optionIds: ['b'] }).success).toBe(false);
    expect(gameAnswerSchema.safeParse({}).success).toBe(false);
    expect(liveGameAnswerSchema.safeParse({ index: 0, optionIds: ['a', 'b'] }).success).toBe(true);
  });

  it('puts a new player in the smallest team', () => {
    expect(smallestTeam(3, [2, 1, 1])).toBe(1);
    expect(smallestTeam(2, [0, 0])).toBe(0);
    expect(smallestTeam(4, [1, 1, 1])).toBe(3);
  });

  it('scores teams by their average', () => {
    const board = teamScores(2, [
      { team: 0, score: 1000 },
      { team: 0, score: 0 },
      { team: 1, score: 800 },
      { team: null, score: 5000 },
    ]);
    expect(board).toEqual([
      { team: 1, score: 800, players: 1 },
      { team: 0, score: 500, players: 2 },
    ]);
  });

  it('counts word-cloud answers the same however they are typed', () => {
    expect(cloudWord('  Feature   Store!! ')).toBe('feature store');
    expect(cloudWord('MLflow')).toBe('mlflow');
    expect(cloudWord('«الـ Pipeline»')).toBe('الـ pipeline');
  });

  it('checks polls and team counts', () => {
    expect(
      livePollCreateSchema.safeParse({ kind: 'POLL', prompt: 'Which?', options: ['A'] }).success,
    ).toBe(false);
    expect(livePollCreateSchema.safeParse({ kind: 'WORDS', prompt: 'One word' }).success).toBe(
      true,
    );
    expect(livePollAnswerSchema.safeParse({ option: 1, text: 'x' }).success).toBe(false);
    expect(liveGameCreateSchema.parse({}).teams).toBe(0);
    expect(liveGameCreateSchema.safeParse({ teams: 1 }).success).toBe(false);
  });
});

describe('Friday Cup', () => {
  it('knows Fridays and the next and last Cup day', async () => {
    const { isCupDay, nextCupDay, lastCupDay, nextDayKey } = await import('./games');
    expect(isCupDay('2026-12-18')).toBe(true); // a Friday
    expect(isCupDay('2026-12-19')).toBe(false);
    expect(nextCupDay('2026-12-18')).toBe('2026-12-18');
    expect(nextCupDay('2026-12-19')).toBe('2026-12-25');
    expect(lastCupDay('2026-12-18')).toBe('2026-12-11');
    expect(lastCupDay('2026-12-19')).toBe('2026-12-18');
    expect(nextDayKey('2026-12-31')).toBe('2027-01-01');
  });

  it('gives 15/10/5, shares ties and never rewards a zero score', async () => {
    const { cupPrizes } = await import('./games');
    expect(cupPrizes([{ userId: 'a', score: 900 }, { userId: 'b', score: 900 }, { userId: 'c', score: 500 }, { userId: 'd', score: 100 }])).toEqual([
      { userId: 'a', points: 15 },
      { userId: 'b', points: 15 },
      { userId: 'c', points: 5 },
    ]);
    expect(cupPrizes([{ userId: 'a', score: 0 }])).toEqual([]);
  });
});
