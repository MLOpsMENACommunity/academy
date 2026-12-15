'use client';

import { ANALYTICS_EVENTS, type AnalyticsEvent, isAnalyticsRoute } from '@academy/shared';
import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { analyticsConfig, plausibleEnabled, trackEvent, umamiEnabled } from '@/lib/analytics';

type PlausibleFn = (event: string, opts?: { u?: string }) => void;
type UmamiApi = { track: (props?: (p: Record<string, unknown>) => Record<string, unknown>) => void };

/**
 * Production analytics (rules in @academy/shared analytics.ts, config in src/lib/analytics.ts):
 * - Umami: cookieless, no consent needed. Page views are sent by hand, with the path only, so
 *   excluded pages (admin, sign-in, payment, personal forms, quizzes) are never recorded, even
 *   after a client-side navigation.
 * The script loads after the page is interactive, so it doesn't slow it down. Nothing here
 * changes the server-rendered HTML, so the edge cache keeps serving one copy to everyone.
 * Heatmaps come from the academy's own analytics (SiteTracker, Admin → Analytics): no cookie,
 * so no consent banner. Microsoft Clarity was removed for that reason.
 */
export function Analytics() {
  const pathname = usePathname() ?? '/';
  const allowed = isAnalyticsRoute(pathname);
  const [scriptReady, setScriptReady] = useState(false);
  const lastTracked = useRef<string | null>(null);

  // Page views, by hand (auto-track is off). Only the path: query strings can carry tokens.
  useEffect(() => {
    if (!scriptReady || !allowed || lastTracked.current === pathname) return;
    lastTracked.current = pathname;
    try {
      if (umamiEnabled) (window as unknown as { umami?: UmamiApi }).umami?.track((p) => ({ ...p, url: pathname }));
      else if (plausibleEnabled) (window as unknown as { plausible?: PlausibleFn }).plausible?.('pageview', { u: window.location.origin + pathname });
    } catch {
      // Never break the page.
    }
  }, [pathname, allowed, scriptReady]);

  // Links marked with data-analytics-event (e.g. course cards, server-rendered) report a click.
  useEffect(() => {
    if (!umamiEnabled) return;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-analytics-event]');
      const event = el?.getAttribute('data-analytics-event');
      if (!el || !event || !(Object.values(ANALYTICS_EVENTS) as string[]).includes(event)) return;
      const item = el.getAttribute('data-analytics-item');
      trackEvent(event as AnalyticsEvent, item ? { item } : undefined);
    };
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, []);

  return (
    <>
      {plausibleEnabled && (
        <Script
          defer
          data-domain={analyticsConfig.domain}
          src={analyticsConfig.src || 'https://plausible.io/js/script.manual.js'}
          strategy="afterInteractive"
          onReady={() => setScriptReady(true)}
        />
      )}
      {umamiEnabled && (
        <Script
          src={analyticsConfig.src}
          data-website-id={analyticsConfig.websiteId}
          data-auto-track="false"
          data-do-not-track="true"
          data-exclude-search="true"
          strategy="afterInteractive"
          onReady={() => setScriptReady(true)}
        />
      )}
    </>
  );
}
