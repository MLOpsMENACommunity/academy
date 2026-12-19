import { describe, expect, it } from 'vitest';
import { questionsToReview, reviewDoneSchema, type ReviewEvent } from './review';

const at = (d: number) => new Date(Date.UTC(2026, 11, d));
const ev = (questionId: string, correct: boolean, d: number, source: ReviewEvent['source'] = 'QUIZ'): ReviewEvent => ({ questionId, correct, at: at(d), source });

describe('questionsToReview', () => {
  it('keeps questions whose last answer was wrong, newest first', () => {
    const out = questionsToReview([ev('a', false, 1), ev('b', false, 3), ev('c', true, 2)]);
    expect(out.map((m) => m.questionId)).toEqual(['b', 'a']);
  });

  it('drops a question answered right later, and counts wrong answers and sources', () => {
    expect(questionsToReview([ev('a', false, 1), ev('a', true, 2)])).toEqual([]);
    const [m] = questionsToReview([ev('a', false, 1), ev('a', true, 2), ev('a', false, 3, 'GAME')]);
    expect(m).toMatchObject({ questionId: 'a', wrong: 2, sources: ['QUIZ', 'GAME'] });
    expect(m!.lastWrongAt).toEqual(at(3));
  });

  it('hides a question ticked "Got it" until it is answered wrong again', () => {
    const events = [ev('a', false, 2)];
    expect(questionsToReview(events, { a: at(3) })).toEqual([]);
    expect(questionsToReview([...events, ev('a', false, 4, 'GAME')], { a: at(3) })).toHaveLength(1);
  });

  it('order of the events does not matter', () => {
    expect(questionsToReview([ev('a', true, 5), ev('a', false, 1)])).toEqual([]);
  });
});

describe('reviewDoneSchema', () => {
  it('defaults to done and caps the id', () => {
    expect(reviewDoneSchema.parse({ questionId: 'q1' })).toEqual({ questionId: 'q1', done: true });
    expect(reviewDoneSchema.safeParse({ questionId: 'x'.repeat(41) }).success).toBe(false);
  });
});
