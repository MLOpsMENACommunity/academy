import { describe, expect, it } from 'vitest';
import { handleSchema, publicProfileUpdateSchema, suggestHandle } from './public-profile';

describe('handleSchema', () => {
  it('keeps simple lower-case handles', () => {
    expect(handleSchema.parse('  Aya-Nasser ')).toBe('aya-nasser');
    expect(handleSchema.parse('omar2026')).toBe('omar2026');
  });
  it('refuses bad shapes and reserved words', () => {
    for (const h of ['ab', 'a--b', '-aya', 'aya-', 'aya_n', 'آية', 'admin', 'mlops-mena', 'x'.repeat(31)]) {
      expect(handleSchema.safeParse(h).success, h).toBe(false);
    }
  });
});

describe('suggestHandle', () => {
  it('turns a Latin name into a handle', () => {
    expect(suggestHandle('Aya Nasser')).toBe('aya-nasser');
    expect(suggestHandle('  José  Ñúñez ')).toBe('jose-nunez');
  });
  it('gives nothing for names it cannot use', () => {
    expect(suggestHandle('آية ناصر')).toBe('');
    expect(suggestHandle('Al')).toBe('');
    expect(suggestHandle(null)).toBe('');
    expect(suggestHandle('Admin')).toBe('');
  });
});

describe('publicProfileUpdateSchema', () => {
  it('fills defaults and limits text', () => {
    const p = publicProfileUpdateSchema.parse({ enabled: true, handle: 'aya' });
    expect(p).toMatchObject({ headline: '', bio: '', showLinks: true, showCertificates: true, showBadges: true, showPoints: true });
    expect(publicProfileUpdateSchema.safeParse({ enabled: true, handle: 'aya', bio: 'x'.repeat(601) }).success).toBe(false);
  });
});
