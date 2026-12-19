'use client';

import { ANALYTICS_EVENTS, type AnalyticsEvent, isAnalyticsRoute } from '@academy/shared';
import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { analyticsConfig, clarityEnabled, plausibleEnabled, trackEvent, umamiEnabled } from '@/lib/analytics';

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[][] };

type PlausibleFn = (event: string, opts?: { u?: string }) => void;
type UmamiApi = { track: (props?: (p: Record<string, unknown>) => Record<string, unknown>) => void };

/**
 * Production analytics (rules in @academy/shared analytics.ts, config in src/lib/analytics.ts):
 * - Umami: cookieless, no consent needed. Page views are sent by hand, with the path only, so
 *   excluded pages (admin, sign-in, payment, personal forms, quizzes) are never recorded, even
 *   after a client-side navigation.
 * The script loads after the page is interactive, so it doesn't slow it down. Nothing here
 * changes the server-rendered HTML, so the edge cache keeps serving one copy to everyone.
 * - Microsoft Clarity: heatmaps and recordings, only on pages that may be measured. There is no
 *   banner: the site sends no consent signal, so Clarity applies its own default. For visitors
 *   from the EEA, UK and Switzerland that means no cookies (cookieless, sessions not linked);
 *   elsewhere it sets its usual cookies. Visitors with
 *   Global Privacy Control or Do Not Track on are not recorded. On an excluded page the recording
 *   is stopped and the page fully masked. The Privacy Policy names Clarity (its terms require it).
 * The academy's own analytics (SiteTracker, Admin → Analytics) runs separately.
 */
export function Analytics() {
  const pathname = usePathname() ?? '/';
  const allowed = isAnalyticsRoute(pathname);
  const [scriptReady, setScriptReady] = useState(false);
  const lastTracked = useRef<string | null>(null);
  // Decided after mount (browser-only signals), so the server HTML stays the same for everyone.
  const [clarityOn, setClarityOn] = useState(false);

  useEffect(() => {
    if (!clarityEnabled) return;
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    setClarityOn(!nav.globalPrivacyControl && nav.doNotTrack !== '1');
  }, []);

  // Clarity: stop and mask on excluded pages, start again on public ones. A layout effect, so an
  // excluded page is masked before it is painted. The queue stub makes the calls count before the
  // tag has loaded (the tag replays them in order).
  useLayoutEffect(() => {
    if (!clarityOn) return;
    const w = window as unknown as { clarity?: ClarityFn };
    try {
      if (!w.clarity) {
        const stub: ClarityFn = (...args: unknown[]) => void (stub.q = stub.q || []).push(args);
        w.clarity = stub;
      }
      if (allowed) document.body.removeAttribute('data-clarity-mask');
      else document.body.setAttribute('data-clarity-mask', 'true');
      w.clarity(allowed ? 'start' : 'stop');
    } catch {
      // Never break the page; the mask still hides excluded pages.
    }
  }, [clarityOn, allowed]);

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
      {clarityOn && allowed && (
        <Script id="clarity" strategy="lazyOnload">
          {`(function(c,l,a,r,i){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};var t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;var y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,'clarity','script',${JSON.stringify(analyticsConfig.clarityId)});`}
        </Script>
      )}
    </>
  );
}
