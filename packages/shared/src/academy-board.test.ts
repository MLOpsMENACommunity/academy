import { describe, expect, it } from 'vitest';
import { academyBoardQuerySchema, cairoMonthRange } from './academy-board';

describe('cairoMonthRange', () => {
  it('starts at Cairo midnight on the 1st', () => {
    // 19 Dec 2026, Cairo is UTC+2 in winter.
    const r = cairoMonthRange(new Date('2026-12-19T10:00:00Z'));
    expect(r.start.toISOString()).toBe('2026-11-30T22:00:00.000Z');
    expect(r.end.toISOString()).toBe('2026-12-31T22:00:00.000Z');
  });

  it('puts the first Cairo hours of a month in that month', () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Cairo.
    const r = cairoMonthRange(new Date('2026-12-31T23:30:00Z'));
    expect(r.start.toISOString()).toBe('2026-12-31T22:00:00.000Z');
    expect(r.end.toISOString()).toBe('2027-01-31T22:00:00.000Z');
  });

  it('follows summer time (UTC+3)', () => {
    const r = cairoMonthRange(new Date('2026-07-15T12:00:00Z'));
    expect(r.start.toISOString()).toBe('2026-06-30T21:00:00.000Z');
  });
});

describe('academyBoardQuerySchema', () => {
  it('defaults to this month and refuses other scopes', () => {
    expect(academyBoardQuerySchema.parse({}).scope).toBe('month');
    expect(academyBoardQuerySchema.safeParse({ scope: 'year' }).success).toBe(false);
  });
});
