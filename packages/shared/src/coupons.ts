import { z } from 'zod';
import { COUPON_DISCOUNT_TYPES, type CouponDiscountType } from './enums';

/**
 * Course coupons: discount codes an admin creates for one paid course (Admin → Courses →
 * {course} → Coupons) and a student types at the payment step. A coupon lowers the amount due
 * for every payment method (InstaPay / Vodafone Cash and XPay). The amount due never drops
 * below 1 (a free place is "Enrol by email" instead).
 */

/** Letters, digits, - and _; stored and compared in upper case. */
export const COUPON_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;
export const COUPON_NOTE_MAX = 200;

/** "  cu-2026 " -> "CU-2026". */
export function normalizeCouponCode(code: string): string {
  return code.trim().toUpperCase();
}

const optionalDate = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.coerce.date().nullable(),
);

export const couponInputSchema = z
  .object({
    code: z.string().transform(normalizeCouponCode).pipe(z.string().regex(COUPON_CODE_PATTERN, 'Use 3–32 letters, digits, - or _')),
    discountType: z.enum(COUPON_DISCOUNT_TYPES),
    value: z.coerce.number().int().min(1),
    maxUses: z.preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.number().int().min(1).max(100_000).nullable()),
    startsAt: optionalDate,
    endsAt: optionalDate,
    active: z.boolean().default(true),
    note: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), z.string().trim().max(COUPON_NOTE_MAX).nullable().default(null)),
  })
  .superRefine((c, ctx) => {
    if (c.discountType === 'PERCENT' && c.value > 99) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'A percentage is 1 to 99' });
    }
    if (c.startsAt && c.endsAt && c.endsAt <= c.startsAt) {
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'The end must be after the start' });
    }
  });
export type CouponInput = z.infer<typeof couponInputSchema>;

/**
 * Site-wide codes (Admin → Payments → Site-wide codes) work on every paid course, so they are a
 * percentage only: a fixed amount would mean different things in different currencies.
 */
export const siteCouponInputSchema = couponInputSchema.refine((c) => c.discountType === 'PERCENT', {
  path: ['discountType'],
  message: 'A site-wide code is a percentage',
});

/** A code from a shared link (?coupon=CODE), kept in the browser for this long. */
export const COUPON_LINK_TTL_DAYS = 14;

export const applyCouponSchema = z.object({
  code: z.string().max(64).transform(normalizeCouponCode).pipe(z.string().min(1, 'Enter a code')),
});
export type ApplyCouponInput = z.infer<typeof applyCouponSchema>;

/** Amount a coupon takes off `price`, so that at least 1 stays due. 0 when the price is 1 or less. */
export function couponDiscount(price: number, type: CouponDiscountType, value: number): number {
  if (price <= 1) return 0;
  const raw = type === 'PERCENT' ? Math.floor((price * value) / 100) : value;
  return Math.max(0, Math.min(raw, price - 1));
}

export const COUPON_STATES = ['ACTIVE', 'SCHEDULED', 'EXPIRED', 'USED_UP', 'OFF'] as const;
export type CouponState = (typeof COUPON_STATES)[number];

/** Whether a coupon can be used right now, and if not, why. */
export function couponState(
  c: { active: boolean; startsAt: Date | string | null; endsAt: Date | string | null; maxUses: number | null },
  used: number,
  now: Date = new Date(),
): CouponState {
  if (!c.active) return 'OFF';
  if (c.endsAt && new Date(c.endsAt) <= now) return 'EXPIRED';
  if (c.maxUses !== null && used >= c.maxUses) return 'USED_UP';
  if (c.startsAt && new Date(c.startsAt) > now) return 'SCHEDULED';
  return 'ACTIVE';
}

/** Application statuses whose coupon no longer counts towards its limit. */
export const COUPON_RELEASED_STATUSES = ['WITHDRAWN', 'REJECTED'] as const;

/** Error codes the student routes answer with (translated in the web app). */
export const COUPON_ERROR_CODES = ['COUPON_NOT_FOUND', 'COUPON_OFF', 'COUPON_NOT_STARTED', 'COUPON_EXPIRED', 'COUPON_USED_UP', 'COUPON_NO_DISCOUNT', 'COUPON_LOCKED'] as const;
export type CouponErrorCode = (typeof COUPON_ERROR_CODES)[number];

export interface AdminCouponDto {
  id: string;
  code: string;
  discountType: CouponDiscountType;
  value: number;
  maxUses: number | null;
  /** Applications using it, except withdrawn or rejected ones. */
  used: number;
  /** Of those, enrolled students. */
  enrolled: number;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  note: string | null;
  state: CouponState;
  createdAt: string;
}

/** The coupon on a student's application, as the payment step shows it. */
export interface AppliedCouponDto {
  code: string;
  discount: number;
}
