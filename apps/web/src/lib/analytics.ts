import { ANALYTICS_CONSENT_KEY, type AnalyticsConsent, type AnalyticsEvent, isAnalyticsRoute, parseAnalyticsConsent } from '@academy/shared';

/**
 * Visitor analytics, production only and configured at build time:
 * - Umami (cookieless): NEXT_PUBLIC_ANALYTICS_PROVIDER=umami, NEXT_PUBLIC_ANALYTICS_SRC, NEXT_PUBLIC_ANALYTICS_WEBSITE_ID
 *   (Plausible is still supported through the same variables, with its manual script: page views
 *   are sent by hand, like Umami's).
 * - Microsoft Clarity (heatmaps, recordings; cookies, so only after consent): NEXT_PUBLIC_CLARITY_ID.
 */
const production = process.env.NEXT_PUBLIC_ACADEMY_ENVIRONMENT === 'production';
export const analyticsConfig = {
  provider: production ? process.env.NEXT_PUBLIC_ANALYTICS_PROVIDER : undefined,
  src: process.env.NEXT_PUBLIC_ANALYTICS_SRC,
  domain: process.env.NEXT_PUBLIC_ANALYTICS_DOMAIN,
  websiteId: process.env.NEXT_PUBLIC_ANALYTICS_WEBSITE_ID,
  clarityId: production ? process.env.NEXT_PUBLIC_CLARITY_ID : undefined,
};

export const umamiEnabled = analyticsConfig.provider === 'umami' && !!analyticsConfig.src && !!analyticsConfig.websiteId;
export const plausibleEnabled = analyticsConfig.provider === 'plausible' && !!analyticsConfig.domain;
export const clarityEnabled = !!analyticsConfig.clarityId && /^[a-z0-9]{6,16}$/.test(analyticsConfig.clarityId);

type Umami = { track: (props: (p: Record<string, unknown>) => Record<string, unknown>) => void };

/** Sends a custom event to Umami, only on pages that may be measured. Never throws. */
export function trackEvent(event: AnalyticsEvent, data?: Record<string, string | number>): void {
  try {
    if (!umamiEnabled || !isAnalyticsRoute(window.location.pathname)) return;
    // Pass the current path: with auto-track off, Umami would otherwise send the landing URL
    // (query string included) with every event.
    const url = window.location.pathname;
    (window as unknown as { umami?: Umami }).umami?.track((p) => ({ ...p, url, name: event, ...(data ? { data } : {}) }));
  } catch {
    // Analytics must never break the page.
  }
}

export function readConsent(): AnalyticsConsent | null {
  try {
    return parseAnalyticsConsent(window.localStorage.getItem(ANALYTICS_CONSENT_KEY));
  } catch {
    return null;
  }
}

export function storeConsent(consent: AnalyticsConsent): void {
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, consent);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGED, { detail: consent }));
}

/** Fired when the visitor changes their choice, and by "Cookie settings" to reopen the banner. */
export const CONSENT_CHANGED = 'academy:analytics-consent';
export const OPEN_CONSENT = 'academy:open-analytics-consent';
