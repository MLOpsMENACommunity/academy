import { describe, expect, it } from 'vitest';
import { SHARE_ID, shareCardCreateSchema, shareCourseUrl, sharePath } from './share-cards';

describe('share cards', () => {
  it('accepts the four kinds and refuses anything else', () => {
    for (const kind of ['QUIZ', 'SPEED', 'DAILY', 'LIVE']) {
      expect(shareCardCreateSchema.safeParse({ kind, sourceId: 'abc' }).success).toBe(true);
    }
    expect(shareCardCreateSchema.safeParse({ kind: 'CERT', sourceId: 'abc' }).success).toBe(false);
    expect(shareCardCreateSchema.safeParse({ kind: 'QUIZ', sourceId: '' }).success).toBe(false);
    expect(shareCardCreateSchema.safeParse({ kind: 'QUIZ', sourceId: 'x'.repeat(41) }).success).toBe(false);
  });

  it('builds the public path and a tagged course link', () => {
    expect(sharePath('ar', 'Ab3_-xYz09QwErTy')).toBe('/ar/s/Ab3_-xYz09QwErTy');
    expect(shareCourseUrl('https://academy.mlopsmena.com', 'en', 'mlops-practitioner')).toBe(
      'https://academy.mlopsmena.com/en/courses/mlops-practitioner?utm_source=share_card&utm_medium=social&utm_campaign=student_result',
    );
  });

  it('only matches 16 URL-safe characters', () => {
    expect(SHARE_ID.test('Ab3_-xYz09QwErTy')).toBe(true);
    expect(SHARE_ID.test('short')).toBe(false);
    expect(SHARE_ID.test('Ab3_-xYz09QwErT/')).toBe(false);
  });
});
