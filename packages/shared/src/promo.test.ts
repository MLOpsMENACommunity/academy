import { describe, expect, it } from 'vitest';
import { siteCouponInputSchema } from './coupons';
import { activePromo, DEFAULT_SETTINGS, promoBannerSchema, settingsUpdateSchema } from './settings';

const banner = (over: Record<string, unknown> = {}) =>
  promoBannerSchema.parse({ enabled: true, textEn: 'New Year: 30% off', textAr: 'رأس السنة: خصم ٣٠٪', code: 'newyear27', href: '/courses', ...over });

describe('promo banner', () => {
  const now = new Date('2026-12-25T10:00:00Z');
  it('is off by default', () => {
    expect(DEFAULT_SETTINGS.promoBanner.enabled).toBe(false);
    expect(activePromo(DEFAULT_SETTINGS.promoBanner, now)).toBeNull();
  });
  it('runs inside its dates, with the code in capitals', () => {
    const b = banner({ startsAt: '2026-12-20T00:00:00Z', endsAt: '2027-01-07T22:00:00Z' });
    expect(activePromo(b, now)).toEqual({ textEn: 'New Year: 30% off', textAr: 'رأس السنة: خصم ٣٠٪', code: 'NEWYEAR27', href: '/courses', endsAt: '2027-01-07T22:00:00Z' });
    expect(activePromo(b, new Date('2026-12-19T00:00:00Z'))).toBeNull();
    expect(activePromo(b, new Date('2027-01-08T00:00:00Z'))).toBeNull();
  });
  it('needs both languages when on, and a safe link', () => {
    expect(promoBannerSchema.safeParse({ enabled: true, textEn: 'Hi' }).success).toBe(false);
    expect(promoBannerSchema.safeParse({ enabled: false, textEn: 'Hi' }).success).toBe(true);
    expect(promoBannerSchema.safeParse({ href: '//evil.example' }).success).toBe(false);
    expect(promoBannerSchema.safeParse({ href: 'javascript:alert(1)' }).success).toBe(false);
    expect(promoBannerSchema.safeParse({ href: 'https://mlopsmena.com/x' }).success).toBe(true);
  });
  it('saves through the settings update', () => {
    expect(settingsUpdateSchema.parse({ promoBanner: { enabled: false } }).promoBanner?.code).toBe('');
  });
});

describe('site-wide coupon', () => {
  it('is a percentage only', () => {
    expect(siteCouponInputSchema.safeParse({ code: 'NEWYEAR27', discountType: 'PERCENT', value: 30 }).success).toBe(true);
    expect(siteCouponInputSchema.safeParse({ code: 'NEWYEAR27', discountType: 'AMOUNT', value: 300 }).success).toBe(false);
  });
});
