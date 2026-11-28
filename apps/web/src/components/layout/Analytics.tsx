'use client';

import { ANALYTICS_EVENTS, type AnalyticsConsent, type AnalyticsEvent, clarityConsentPayload, isAnalyticsRoute } from '@academy/shared';
import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { ConsentBanner } from '@/components/layout/ConsentBanner';
import { analyticsConfig, clarityEnabled, CONSENT_CHANGED, readConsent, trackEvent, umamiEnabled } from '@/lib/analytics';

type ClarityFn = (...args: unknown[]) => void;
type UmamiApi = { track: (props?: (p: Record<string, unknown>) => Record<string, unknown>) => void };

/**
 * Production analytics (rules in @academy/shared analytics.ts, config in src/lib/analytics.ts):
 * - Umami: cookieless, no consent needed. Page views are sent by hand, with the path only, so
 *   excluded pages (admin, sign-in, payment, personal forms, quizzes) are never recorded, even
 *   after a client-side navigation.
 * - Clarity: loaded only after the visitor accepts, and only from a page that may be measured.
 *   On an excluded page the recording is stopped and the page is fully masked.
 * Both scripts load after the page is interactive, so they don't slow it down. Nothing here
 * changes the server-rendered HTML, so the edge cache keeps serving one copy to everyone.
 */
export function Analytics() {
  const pathname = usePathname() ?? '/';
  const allowed = isAnalyticsRoute(pathname);
  const [consent, setConsent] = useState<AnalyticsConsent | null | undefined>(undefined);
  const [umamiReady, setUmamiReady] = useState(false);
  const lastTracked = useRef<string | null>(null);

  useEffect(() => {
    setConsent(readConsent());
    const onChange = (e: Event) => setConsent((e as CustomEvent<AnalyticsConsent>).detail);
    window.addEventListener(CONSENT_CHANGED, onChange);
    return () => window.removeEventListener(CONSENT_CHANGED, onChange);
  }, []);

  // Umami page views, by hand (auto-track is off). Only the path: query strings can carry tokens.
  useEffect(() => {
    if (!umamiEnabled || !umamiReady || !allowed || lastTracked.current === pathname) return;
    lastTracked.current = pathname;
    try {
      (window as unknown as { umami?: UmamiApi }).umami?.track((p) => ({ ...p, url: pathname }));
    } catch {
      // Never break the page.
    }
  }, [pathname, allowed, umamiReady]);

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

  const clarityOn = clarityEnabled && consent === 'granted';
  // Clarity: pass the visitor's choice, and pause on excluded pages.
  useEffect(() => {
    if (!clarityEnabled || !consent) return;
    const w = window as unknown as { clarity?: ClarityFn };
    try {
      w.clarity?.('consentv2', clarityConsentPayload(consent));
      if (!clarityOn) return;
      if (allowed) document.body.removeAttribute('data-clarity-mask');
      else document.body.setAttribute('data-clarity-mask', 'true');
      w.clarity?.(allowed ? 'start' : 'stop');
    } catch {
      // Never break the page; the mask still hides excluded pages.
    }
  }, [consent, clarityOn, allowed]);

  return (
    <>
      {analyticsConfig.provider === 'plausible' && analyticsConfig.domain && allowed && (
        <Script defer data-domain={analyticsConfig.domain} src={analyticsConfig.src || 'https://plausible.io/js/script.js'} strategy="afterInteractive" />
      )}
      {umamiEnabled && (
        <Script
          src={analyticsConfig.src}
          data-website-id={analyticsConfig.websiteId}
          data-auto-track="false"
          data-do-not-track="true"
          strategy="afterInteractive"
          onReady={() => setUmamiReady(true)}
        />
      )}
      {clarityOn && allowed && (
        <Script id="clarity" strategy="lazyOnload">
          {`(function(c,l,a,r,i){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};var t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;var y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);c[a]('consentv2',{ad_Storage:'denied',analytics_Storage:'granted'});})(window,document,'clarity','script',${JSON.stringify(analyticsConfig.clarityId)});`}
        </Script>
      )}
      {clarityEnabled && allowed && consent !== undefined && <ConsentBanner initiallyOpen={consent === null} />}
    </>
  );
}
