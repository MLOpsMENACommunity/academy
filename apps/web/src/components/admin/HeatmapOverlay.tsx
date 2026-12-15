'use client';

import { normalizeSitePath, SITE_ANALYTICS_RANGES, SITE_DEVICES, siteDeviceOf, type SiteDevice, type SiteHeatmapDto } from '@academy/shared';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { HEATMAP_HASH } from '@/lib/site-analytics';

/** Options read from #academy-heatmap&device=MOBILE&days=30. */
function readHash(): { device: SiteDevice | null; days: number } {
  const params = new URLSearchParams(window.location.hash.slice(HEATMAP_HASH.length).replace(/^[&?]/, ''));
  const device = params.get('device');
  const days = Number(params.get('days'));
  return {
    device: (SITE_DEVICES as readonly string[]).includes(device ?? '') ? (device as SiteDevice) : null,
    days: (SITE_ANALYTICS_RANGES as readonly number[]).includes(days) ? days : 30,
  };
}

/**
 * Sequential warm ramp (one hue family, light to dark) for click density: pale yellow at the
 * edge of a cluster, deep red at its centre. Alpha grows with density so the page stays readable.
 */
function rampColor(v: number): [number, number, number, number] {
  const stops: [number, [number, number, number]][] = [
    [0, [254, 240, 138]],
    [0.4, [251, 146, 60]],
    [0.75, [220, 38, 38]],
    [1, [127, 29, 29]],
  ];
  let i = 1;
  while (i < stops.length - 1 && v > stops[i]![0]) i++;
  const [p0, c0] = stops[i - 1]!;
  const [p1, c1] = stops[i]!;
  const f = Math.min(1, Math.max(0, (v - p0) / (p1 - p0)));
  const c = c0.map((x, k) => Math.round(x + (c1[k]! - x) * f)) as [number, number, number];
  return [c[0], c[1], c[2], Math.round(70 + 170 * v)];
}

/** Draws density blobs for the points onto `canvas` (x in thousandths of `width`, y in px). */
export function drawHeatmap(canvas: HTMLCanvasElement, points: { x: number; y: number }[], width: number, height: number, scaleY = 1, radius = 22): void {
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !points.length) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // More points, fainter each: one click stays visible, a thousand don't saturate everything.
  const alpha = Math.max(0.04, Math.min(0.35, 12 / Math.sqrt(points.length)));
  for (const p of points) {
    const x = (p.x / 1000) * width;
    const y = p.y * scaleY;
    if (y > height + radius) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  let max = 0;
  for (let i = 3; i < d.length; i += 4) max = Math.max(max, d[i]!);
  if (!max) return;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]!;
    if (!a) continue;
    const [r, g, b, alphaOut] = rampColor(a / max);
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = alphaOut;
  }
  ctx.putImageData(img, 0, 0);
}

/** Depth (percent of the page) reached by at least `share` percent of views, from scrollReach. */
export function depthReachedBy(scrollReach: number[], share: number): number | null {
  let depth: number | null = null;
  scrollReach.forEach((pct, i) => {
    if (pct >= share) depth = i * 10;
  });
  return depth;
}

/** Most browsers can't draw a canvas taller than this. */
const MAX_CANVAS = 16_000;

/**
 * The click heatmap drawn over the real page (Admin → Analytics → Heatmaps → Open on the page).
 * The API answers only the analytics admin; anyone else just sees a short notice.
 */
export function HeatmapOverlay({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [opts, setOpts] = useState(() => readHash());
  const [data, setData] = useState<SiteHeatmapDto | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'denied' | 'untracked' | 'error'>('loading');
  const [size, setSize] = useState({ width: 0, height: 0, viewport: 0 });
  const at = typeof window !== 'undefined' ? normalizeSitePath(window.location.pathname) : null;
  const device = opts.device ?? (size.viewport ? siteDeviceOf(size.viewport) : 'DESKTOP');

  useEffect(() => {
    const measure = () => {
      const doc = document.documentElement;
      setSize({ width: doc.scrollWidth, height: Math.min(doc.scrollHeight, MAX_CANVAS), viewport: window.innerWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    if (!at) {
      setState('untracked');
      return;
    }
    if (!size.viewport) return;
    let live = true;
    setState('loading');
    const q = new URLSearchParams({ path: at.path, locale: at.locale, device, days: String(opts.days) });
    api<SiteHeatmapDto>(`/admin/analytics/heatmap?${q}`)
      .then((d) => {
        if (!live) return;
        setData(d);
        setState('ready');
      })
      .catch((err: unknown) => {
        if (!live) return;
        setState(err instanceof ApiError && (err.status === 401 || err.status === 403) ? 'denied' : 'error');
      });
    return () => {
      live = false;
    };
    // at.path/at.locale only change with the URL, which remounts the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device, opts.days, size.viewport > 0]);

  useEffect(() => {
    if (canvas.current && data && size.width) drawHeatmap(canvas.current, data.points, size.width, size.height);
  }, [data, size.width, size.height]);

  const close = () => {
    history.replaceState(null, '', window.location.pathname + window.location.search);
    onClose();
  };
  const choose = (next: { device?: SiteDevice; days?: number }) => {
    const merged = { device: next.device ?? device, days: next.days ?? opts.days };
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}${HEATMAP_HASH}&device=${merged.device}&days=${merged.days}`);
    setOpts(merged);
  };

  const lines = data
    ? [75, 50, 25].flatMap((share) => {
        const depth = depthReachedBy(data.scrollReach, share);
        return depth === null || depth === 0 || depth === 100 ? [] : [{ share, top: (depth / 100) * size.height }];
      })
    : [];
  const mismatch = size.viewport > 0 && siteDeviceOf(size.viewport) !== device;

  return (
    <>
      {state === 'ready' && (
        <div aria-hidden className="pointer-events-none absolute top-0 z-[2147483000]" style={{ width: size.width, height: size.height, left: 0, right: 'auto' }}>
          <canvas ref={canvas} className="absolute top-0" style={{ left: 0, width: size.width, height: size.height }} />
          {lines.map((l) => (
            <div key={l.share} className="absolute inset-x-0 border-t-2 border-dashed border-fg/60" style={{ top: l.top }}>
              <span className="ms-3 inline-block rounded-b bg-fg px-2 py-0.5 text-xs text-bg">{t('siteAnalytics.heatmap.scrollLine', { pct: l.share })}</span>
            </div>
          ))}
        </div>
      )}
      <div
        role="dialog"
        aria-label={t('siteAnalytics.heatmap.overlayTitle')}
        className="fixed bottom-4 end-4 z-[2147483001] w-80 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-card p-4 text-sm shadow-lg"
      >
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold text-fg">{t('siteAnalytics.heatmap.overlayTitle')}</p>
          <button type="button" onClick={close} className="min-h-9 rounded px-2 text-xs font-semibold text-primary hover:underline">
            {t('siteAnalytics.heatmap.close')}
          </button>
        </div>
        {state === 'denied' && <p className="mt-2 text-muted">{t('siteAnalytics.heatmap.overlayDenied')}</p>}
        {state === 'untracked' && <p className="mt-2 text-muted">{t('siteAnalytics.heatmap.overlayUntracked')}</p>}
        {state === 'error' && <p className="mt-2 text-muted">{t('siteAnalytics.loadError')}</p>}
        {(state === 'ready' || state === 'loading') && (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="grid gap-1 text-xs text-muted">
                {t('siteAnalytics.heatmap.device')}
                <select className="min-h-9 rounded border border-line bg-card px-2 text-sm text-fg" value={device} onChange={(e) => choose({ device: e.target.value as SiteDevice })}>
                  {SITE_DEVICES.map((d) => (
                    <option key={d} value={d}>
                      {t(`siteAnalytics.device.${d}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs text-muted">
                {t('siteAnalytics.range')}
                <select className="min-h-9 rounded border border-line bg-card px-2 text-sm text-fg" value={opts.days} onChange={(e) => choose({ days: Number(e.target.value) })}>
                  {SITE_ANALYTICS_RANGES.map((d) => (
                    <option key={d} value={d}>
                      {t(`siteAnalytics.ranges.${d}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {data && state === 'ready' && (
              <p className="mt-2 text-muted tabular-nums">{t('siteAnalytics.heatmap.overlayCounts', { views: data.views, clicks: data.clicks, days: data.days })}</p>
            )}
            {mismatch && (
              <p className="mt-2 text-xs text-muted">
                {t('siteAnalytics.heatmap.overlayWidth', {
                  current: t(`siteAnalytics.device.${siteDeviceOf(size.viewport)}`),
                  device: t(`siteAnalytics.device.${device}`),
                })}
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}
