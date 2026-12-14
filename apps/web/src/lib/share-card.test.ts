import { describe, expect, it } from 'vitest';
import { cardDate, cardPlace, fitText, hasArabic, truncate, wrap, type Measure } from './share-card';

/** Every character is half the font size wide. */
const measure: Measure = (text, size) => Array.from(text).length * size * 0.5;

describe('fitText', () => {
  it('keeps the largest size when a short name fits on one line', () => {
    expect(fitText('Mona Ali', { max: 60, min: 30, maxWidth: 600, maxLines: 1, measure })).toEqual({ size: 60, lines: ['Mona Ali'] });
  });

  it('shrinks a long name until it fits', () => {
    const name = 'Abdelrahman Mohamed Abdelaziz Elsayed';
    const r = fitText(name, { max: 60, min: 30, maxWidth: 600, maxLines: 1, measure });
    expect(r.lines).toEqual([name]);
    expect(r.size).toBeLessThan(60);
    expect(measure(name, r.size)).toBeLessThanOrEqual(600);
  });

  it('wraps onto more lines before going below the minimum', () => {
    const r = fitText('I attended GDG Assiut with MLOps MENA', { max: 60, min: 40, maxWidth: 500, maxLines: 3, measure });
    expect(r.lines.length).toBeGreaterThan(1);
    expect(r.lines.length).toBeLessThanOrEqual(3);
    for (const l of r.lines) expect(measure(l, r.size)).toBeLessThanOrEqual(500);
  });

  it('cuts with an ellipsis when even the minimum size does not fit', () => {
    const r = fitText('word '.repeat(80), { max: 40, min: 20, maxWidth: 200, maxLines: 2, measure });
    expect(r.size).toBe(20);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[1]!.endsWith('…')).toBe(true);
    for (const l of r.lines) expect(measure(l, 20)).toBeLessThanOrEqual(200);
  });

  it('cuts a single word longer than the line', () => {
    const r = fitText('Supercalifragilisticexpialidocious', { max: 40, min: 20, maxWidth: 100, maxLines: 1, measure });
    expect(r.lines[0]!.endsWith('…')).toBe(true);
    expect(measure(r.lines[0]!, 20)).toBeLessThanOrEqual(100);
  });

  it('handles empty text and Arabic names', () => {
    expect(fitText('  ', { max: 40, min: 20, maxWidth: 100, maxLines: 1, measure }).lines).toEqual([]);
    const r = fitText('منى علي عبد الرحمن', { max: 60, min: 30, maxWidth: 600, maxLines: 1, measure });
    expect(r.lines).toEqual(['منى علي عبد الرحمن']);
  });
});

describe('helpers', () => {
  it('wraps greedily and truncates', () => {
    expect(wrap('a bb ccc', 10, 15, measure)).toEqual(['a', 'bb', 'ccc']);
    expect(wrap('a bb ccc', 10, 20, measure)).toEqual(['a bb', 'ccc']);
    expect(truncate('abcdefgh', 10, 20, measure)).toBe('abc…');
    expect(truncate('abc', 10, 20, measure)).toBe('abc');
  });

  it('detects Arabic', () => {
    expect(hasArabic('منى')).toBe(true);
    expect(hasArabic('Mona')).toBe(false);
    expect(hasArabic('Mona منى')).toBe(true);
  });

  it('formats the date in Cairo time and the place without repeating the city', () => {
    expect(cardDate('2026-12-10T08:00:00Z')).toBe('10 December 2026');
    expect(cardDate('2026-12-09T23:30:00Z')).toBe('10 December 2026');
    expect(cardPlace('Badr University in Assiut (BUA)', 'Assiut')).toBe('Badr University in Assiut (BUA)');
    expect(cardPlace('Tech Hub', 'Cairo')).toBe('Tech Hub, Cairo');
    expect(cardPlace('', 'Cairo')).toBe('Cairo');
    expect(cardPlace('', '')).toBe('');
  });
});
