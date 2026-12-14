import { describe, expect, it } from 'vitest';
import { applyCouponSchema, couponDiscount, couponInputSchema, couponState, normalizeCouponCode } from './coupons';

describe('couponDiscount', () => {
  it('takes a percentage, rounded down', () => {
    expect(couponDiscount(5000, 'PERCENT', 20)).toBe(1000);
    expect(couponDiscount(999, 'PERCENT', 15)).toBe(149);
  });
  it('takes a fixed amount', () => {
    expect(couponDiscount(5000, 'AMOUNT', 1500)).toBe(1500);
  });
  it('always leaves at least 1 due', () => {
    expect(couponDiscount(5000, 'AMOUNT', 5000)).toBe(4999);
    expect(couponDiscount(5000, 'AMOUNT', 9000)).toBe(4999);
    expect(couponDiscount(1, 'PERCENT', 50)).toBe(0);
  });
});

describe('couponState', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const base = { active: true, startsAt: null, endsAt: null, maxUses: null };
  it('is active with no limits', () => expect(couponState(base, 500, now)).toBe('ACTIVE'));
  it('is off when switched off, whatever else', () => expect(couponState({ ...base, active: false, maxUses: 1 }, 5, now)).toBe('OFF'));
  it('is scheduled before its start', () => expect(couponState({ ...base, startsAt: '2026-12-15T00:00:00Z' }, 0, now)).toBe('SCHEDULED'));
  it('is expired at its end', () => expect(couponState({ ...base, endsAt: '2026-12-14T10:00:00Z' }, 0, now)).toBe('EXPIRED'));
  it('is used up at its limit', () => {
    expect(couponState({ ...base, maxUses: 100 }, 99, now)).toBe('ACTIVE');
    expect(couponState({ ...base, maxUses: 100 }, 100, now)).toBe('USED_UP');
  });
});

describe('coupon schemas', () => {
  it('normalises codes to upper case', () => {
    expect(normalizeCouponCode('  cu-2026 ')).toBe('CU-2026');
    expect(applyCouponSchema.parse({ code: ' cu-2026' }).code).toBe('CU-2026');
  });
  it('accepts a full coupon and empty optional fields', () => {
    const c = couponInputSchema.parse({ code: 'cairo_uni', discountType: 'PERCENT', value: '30', maxUses: '', startsAt: '', endsAt: '2027-01-31T21:59:00Z', note: '  ' });
    expect(c).toMatchObject({ code: 'CAIRO_UNI', value: 30, maxUses: null, startsAt: null, active: true, note: null });
    expect(c.endsAt?.toISOString()).toBe('2027-01-31T21:59:00.000Z');
  });
  it('refuses bad codes, percentages over 99 and an end before the start', () => {
    expect(couponInputSchema.safeParse({ code: 'a!', discountType: 'AMOUNT', value: 10 }).success).toBe(false);
    expect(couponInputSchema.safeParse({ code: 'FULL', discountType: 'PERCENT', value: 100 }).success).toBe(false);
    expect(
      couponInputSchema.safeParse({ code: 'LATE', discountType: 'AMOUNT', value: 10, startsAt: '2027-01-02', endsAt: '2027-01-01' }).success,
    ).toBe(false);
  });
});
