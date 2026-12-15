'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { flush, HEATMAP_HASH, noteClick, noteScroll, noteVisibility, SITE_FLUSH_MS, siteTrackingAllowed, startView } from '@/lib/site-analytics';

const HeatmapOverlay = dynamic(() => import('@/components/admin/HeatmapOverlay').then((m) => m.HeatmapOverlay), { ssr: false });

/**
 * First-party page views, time, scroll and clicks for Admin → Analytics (lib/site-analytics).
 * With #academy-heatmap in the URL it tracks nothing and draws the click heatmap instead (the
 * API only answers the analytics admin).
 */
export function SiteTracker() {
  const pathname = usePathname();
  const [heatmap, setHeatmap] = useState(false);

  useEffect(() => {
    const check = () => setHeatmap(window.location.hash.startsWith(HEATMAP_HASH));
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []);

  useEffect(() => {
    startView();
  }, [pathname]);

  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        noteScroll();
      });
    };
    const onVisibility = () => {
      noteVisibility();
      if (document.visibilityState === 'hidden') flush(true);
    };
    const onHide = () => flush(true);
    const onClick = (e: MouseEvent) => {
      if (siteTrackingAllowed()) noteClick(e);
    };
    const timer = window.setInterval(() => flush(false), SITE_FLUSH_MS);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('click', onClick, { capture: true, passive: true });
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('click', onClick, { capture: true });
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return heatmap ? <HeatmapOverlay onClose={() => setHeatmap(false)} /> : null;
}
