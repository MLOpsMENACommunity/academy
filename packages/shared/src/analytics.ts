/**
 * Visitor analytics (Umami + Microsoft Clarity): which pages may be measured, the visitor's
 * consent for Clarity, and the custom engagement events. Used by the web app; kept here so the
 * rules are tested in one place.
 *
 * Privacy rules:
 * - Umami is cookieless and collects no personal data, so it runs without a consent prompt.
 * - Clarity sets cookies and records sessions, so it loads only after the visitor accepts.
 * - Neither tool runs on pages where people sign in, pay, fill in personal details, answer
 *   quizzes, or manage the academy (see ANALYTICS_EXCLUDED_ROUTES).
 * - No user id, name or email is ever sent to either tool.
 */

/** Where the visitor's Clarity choice is kept (localStorage: first-party, never sent to the server). */
export const ANALYTICS_CONSENT_KEY = 'academy-analytics-consent';

export type AnalyticsConsent = 'granted' | 'denied';

export function parseAnalyticsConsent(raw: string | null | undefined): AnalyticsConsent | null {
  return raw === 'granted' || raw === 'denied' ? raw : null;
}

/**
 * Pages never measured, as paths after the locale (/en, /ar). A pattern matches the path itself
 * and everything under it; `*` matches exactly one path segment.
 */
export const ANALYTICS_EXCLUDED_ROUTES: readonly string[] = [
  // Running the academy: staff and admin screens.
  '/admin',
  '/teach',
  '/speaker',
  // Signing in and account security.
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  // Personal details, applications and payment proof.
  '/profile',
  '/onboarding',
  '/dashboard',
  '/courses/*/apply',
  '/courses/*/notify',
  // An expert's page holds the booking and company request forms (company, phone); it also
  // covers /consultations/bookings and /consultations/expert.
  '/consultations/*',
  // Venue check-in (its URL carries a secret code), and pages that show a person's name.
  '/events/*/check-in',
  '/events/share',
  '/certificates',
  '/contact',
  '/unsubscribe',
  '/waitlist',
  // Quiz and exam answers.
  '/learn/*/assessments',
];

const LOCALE_PREFIX = /^\/(en|ar|fr)(?=\/|$)/i;

function segments(path: string): string[] {
  return path.split('/').filter(Boolean);
}

/** True when analytics may run on this page (pathname with or without the locale prefix). */
export function isAnalyticsRoute(pathname: string): boolean {
  const clean = (pathname.split(/[?#]/)[0] ?? '').replace(LOCALE_PREFIX, '') || '/';
  const parts = segments(clean.toLowerCase());
  return !ANALYTICS_EXCLUDED_ROUTES.some((route) => {
    const pattern = segments(route);
    if (parts.length < pattern.length) return false;
    return pattern.every((p, i) => p === '*' || p === parts[i]);
  });
}

/** Clarity consent API v2 payload. Advertising storage is always denied: the academy runs no ads. */
export function clarityConsentPayload(consent: AnalyticsConsent): { ad_Storage: 'denied'; analytics_Storage: AnalyticsConsent } {
  return { ad_Storage: 'denied', analytics_Storage: consent };
}

/** Custom Umami events. Each carries only non-personal properties. */
export const ANALYTICS_EVENTS = {
  courseSearch: 'course-search',
  courseCardClick: 'course-card-click',
  enrolClick: 'enrol-click',
  lessonPlay: 'lesson-play',
} as const;

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS];

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const LONG_NUMBER = /\d[\d\s-]{5,}\d/g;

/**
 * A search term safe to send to analytics: trimmed, lower-cased, at most 60 characters, with
 * anything that looks like an email address or a phone/ID number removed. Empty → null.
 */
export function analyticsSearchTerm(query: string): string | null {
  const term = query.replace(EMAIL, '').replace(LONG_NUMBER, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60).trim();
  return term.length >= 2 ? term : null;
}
