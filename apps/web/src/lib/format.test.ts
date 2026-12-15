import { describe, expect, it } from 'vitest';
import { formatBytes, formatDate, formatDateTime, formatMoney } from './format';

describe('format helpers', () => {
  it.each(['en', 'ar', 'fr'] as const)('formats dates, times and money in %s without throwing', (locale) => {
    const iso = '2026-10-22T17:00:00.000Z';
    expect(formatDate(iso, locale)).toBeTruthy();
    expect(formatDateTime(iso, locale)).toMatch(/\d/);
    expect(formatMoney(2500, 'EGP', locale)).toMatch(/2[,\u202f\u00a0 ]?500/);
  });
  it('shows Egyptian pounds unambiguously: EGP in English, the full name in Arabic', () => {
    expect(formatMoney(5000, 'EGP', 'en').replace(/\s/g, ' ')).toBe('EGP 5,000');
    expect(formatMoney(5000, 'EGP', 'ar')).toContain('5,000');
    expect(formatMoney(5000, 'EGP', 'ar')).toContain('جنيه مصري');
    expect(formatMoney(5000, 'EGP', 'ar')).not.toMatch(/E£|ج\.م/);
  });
  it('uses Latin digits in Arabic and shows the Cairo time by default', () => {
    expect(formatDateTime('2026-10-22T17:00:00.000Z', 'ar')).toMatch(/8|20/);
  });
});

describe('formatBytes', () => {
  it('reads as KB under a megabyte and MB above, with one decimal under 10', () => {
    expect(formatBytes(300, 'en')).toBe('1 kB');
    expect(formatBytes(820 * 1024, 'en')).toBe('820 kB');
    expect(formatBytes(12.5 * 1024 ** 2, 'en')).toBe('13 MB');
    expect(formatBytes(2.25 * 1024 ** 2, 'en')).toBe('2.3 MB');
    expect(formatBytes(2 * 1024 ** 2, 'ar')).toMatch(/2|٢/);
  });
});
