import { type AnalyticsEvent, isAnalyticsRoute } from '@academy/shared';

/**
 * Visitor analytics, production only and configured at build time:
 * - Umami (cookieless): NEXT_PUBLIC_ANALYTICS_PROVIDER=umami, NEXT_PUBLIC_ANALYTICS_SRC, NEXT_PUBLIC_ANALYTICS_WEBSITE_ID
 *   (Plausible is still supported through the same variables, with its manual script: page views
 *   are sent by hand, like Umami's).
 * - Microsoft Clarity (heatmaps, recordings): NEXT_PUBLIC_CLARITY_ID. No banner; see Analytics.tsx.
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
