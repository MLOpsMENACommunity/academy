import { COUPON_CODE_PATTERN, COUPON_LINK_TTL_DAYS, normalizeCouponCode } from '@academy/shared';

/**
 * Codes from shared links: any page opened with ?coupon=CODE (e.g. a social post) keeps the
 * code in this browser for COUPON_LINK_TTL_DAYS, and the payment step fills it in and applies
 * it by itself. Only the code is kept, nothing personal.
 */
const KEY = 'academy.coupon';
const TRIED = 'academy.coupon.tried.';

export function rememberCouponFromUrl(search: string): void {
  const raw = new URLSearchParams(search).get('coupon');
  if (!raw) return;
  const code = normalizeCouponCode(raw);
  if (!COUPON_CODE_PATTERN.test(code)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // Storage off (private mode): the student can still type the code.
  }
}

/** The remembered code, if it is still fresh. */
export function storedCoupon(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { code?: unknown; at?: unknown } | null;
    if (!v || typeof v.code !== 'string' || typeof v.at !== 'number') return null;
    if (Date.now() - v.at > COUPON_LINK_TTL_DAYS * 86_400_000 || !COUPON_CODE_PATTERN.test(v.code)) {
      localStorage.removeItem(KEY);
      return null;
    }
    return v.code;
  } catch {
    return null;
  }
}

/** Applies the remembered code to an application once at most (a refused code is not retried). */
export function claimAutoApply(applicationId: string, code: string): boolean {
  try {
    const key = TRIED + applicationId;
    if (sessionStorage.getItem(key) === code) return false;
    sessionStorage.setItem(key, code);
    return true;
  } catch {
    return false;
  }
}
