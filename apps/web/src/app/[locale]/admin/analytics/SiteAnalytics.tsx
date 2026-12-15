'use client';

import {
  countryName,
  LOCALES,
  SITE_ANALYTICS_RANGES,
  SITE_DEVICES,
  type Locale,
  type SiteAnalyticsOverviewDto,
  type SiteCountDto,
  type SiteCourseFunnelDto,
  type SiteDevice,
  type SiteHeatmapDto,
  type SiteJourneyDto,
  type SitePersonDto,
} from '@academy/shared';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { depthReachedBy, drawHeatmap } from '@/components/admin/HeatmapOverlay';
import { useQueryState } from '@/components/admin/query';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClass } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { HEATMAP_HASH } from '@/lib/site-analytics';

const TABS = ['overview', 'courses', 'people', 'heatmaps'] as const;
type Tab = (typeof TABS)[number];
const DEVICE_WIDTH: Record<SiteDevice, number> = { MOBILE: 390, TABLET: 820, DESKTOP: 1366 };

/** Loads `path` whenever it changes; `reload` fetches it again. */
function useApi<T>(path: string | null): { data: T | null; error: string | null; loading: boolean; reload: () => void } {
  const { t } = useI18n();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    setLoading(true);
    setError(null);
    api<T>(path)
      .then((d) => live && setData(d))
      .catch((err: unknown) => live && setError(errorMessage(err, t)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [path, tick, t]);
  return { data, error, loading, reload: useCallback(() => setTick((n) => n + 1), []) };
}

function useDuration() {
  const { t } = useI18n();
  return (seconds: number) => (seconds < 60 ? t('siteAnalytics.seconds', { n: seconds }) : t('siteAnalytics.minutes', { m: Math.floor(seconds / 60), s: seconds % 60 }));
}

function LoadState({ error, loading, reload, children }: { error: string | null; loading: boolean; reload: () => void; children: ReactNode }) {
  const { t } = useI18n();
  if (error)
    return (
      <Alert tone="danger" title={t('siteAnalytics.loadError')}>
        <p>{error}</p>
        <Button type="button" variant="secondary" className="mt-3" onClick={reload}>
          {t('siteAnalytics.retry')}
        </Button>
      </Alert>
    );
  if (loading) return <PageSpinner />;
  return <>{children}</>;
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-fg">{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </Card>
  );
}

/** Horizontal bars, one hue (magnitude), relative to the largest value; the number sits beside each bar. */
function Bars({ title, rows, note }: { title: string; rows: { key: string; label: string; value: number; extra?: string }[]; note?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section>
      <h3 className="text-sm font-semibold text-muted">{title}</h3>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
      <ol className="mt-2 space-y-1.5 text-sm">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[minmax(7rem,12rem)_1fr_4.5rem] items-center gap-2" title={`${r.label}: ${r.value}${r.extra ? ` (${r.extra})` : ''}`}>
            <span className="truncate">{r.label}</span>
            <span className="h-3 rounded-full bg-muted-bg" aria-hidden>
              <span className="block h-3 rounded-full bg-primary" style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value ? 4 : 0 }} />
            </span>
            <span className="text-end tabular-nums">{r.value.toLocaleString()}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Visitors per day: one series, thin columns from a shared baseline, hover for the numbers. */
function DailyChart({ daily }: { daily: SiteAnalyticsOverviewDto['daily'] }) {
  const { t, locale } = useI18n();
  const max = Math.max(1, ...daily.map((d) => d.visitors));
  const [hover, setHover] = useState<number | null>(null);
  const h = hover !== null ? daily[hover] : null;
  return (
    <section>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-muted">{t('siteAnalytics.daily')}</h3>
        <p className="text-xs text-muted tabular-nums" aria-live="polite">
          {h ? t('siteAnalytics.dailyTooltip', { date: new Date(h.date).toLocaleDateString(locale, { day: 'numeric', month: 'short' }), visitors: h.visitors, views: h.pageViews }) : t('siteAnalytics.dailyHint', { max })}
        </p>
      </div>
      <div className="mt-2 flex h-40 items-end gap-[2px] border-b border-line" dir="ltr" onMouseLeave={() => setHover(null)}>
        {daily.map((d, i) => (
          <div
            key={d.date}
            className="flex h-full min-w-0 flex-1 items-end"
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            tabIndex={0}
            aria-label={t('siteAnalytics.dailyTooltip', { date: d.date, visitors: d.visitors, views: d.pageViews })}
          >
            <div className={`w-full rounded-t ${hover === i ? 'bg-primary' : 'bg-primary/70'}`} style={{ height: `${(d.visitors / max) * 100}%`, minHeight: d.visitors ? 2 : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted" dir="ltr">
        <span>{daily[0]?.date}</span>
        <span>{daily.at(-1)?.date}</span>
      </div>
    </section>
  );
}

/** Page views by weekday and hour (Cairo): a grid, one hue from light to dark. */
function WhenGrid({ hourly }: { hourly: SiteAnalyticsOverviewDto['hourly'] }) {
  const { t } = useI18n();
  const max = Math.max(1, ...hourly.map((h) => h.views));
  const at = (d: number, hr: number) => hourly.find((h) => h.weekday === d && h.hour === hr)?.views ?? 0;
  return (
    <section>
      <h3 className="text-sm font-semibold text-muted">{t('siteAnalytics.when')}</h3>
      <div className="mt-2 overflow-x-auto">
        <table className="border-separate border-spacing-[2px] text-xs" dir="ltr">
          <thead>
            <tr>
              <th />
              {Array.from({ length: 24 }, (_, hr) => (
                <th key={hr} className="w-5 font-normal text-muted">
                  {hr % 3 === 0 ? hr : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 7 }, (_, d) => (
              <tr key={d}>
                <th className="pe-2 text-end font-normal text-muted">{t(`siteAnalytics.weekday.${d}`)}</th>
                {Array.from({ length: 24 }, (_, hr) => {
                  const v = at(d, hr);
                  const label = t('siteAnalytics.whenTooltip', { day: t(`siteAnalytics.weekday.${d}`), hour: hr, n: v });
                  return (
                    <td key={hr} title={label} aria-label={label} className="h-5 w-5 rounded bg-muted-bg p-0">
                      <span className="block h-5 w-5 rounded bg-primary" style={{ opacity: v ? 0.15 + 0.85 * (v / max) : 0 }} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1 flex items-center gap-2 text-xs text-muted">
        {t('siteAnalytics.fewer')}
        {[0.15, 0.45, 0.75, 1].map((o) => (
          <span key={o} className="inline-block h-3 w-3 rounded bg-primary" style={{ opacity: o }} aria-hidden />
        ))}
        {t('siteAnalytics.more')}
      </p>
    </section>
  );
}

function Overview({ days, openHeatmap }: { days: number; openHeatmap: (path: string) => void }) {
  const { t, locale } = useI18n();
  const duration = useDuration();
  const { data, error, loading, reload } = useApi<SiteAnalyticsOverviewDto>(`/admin/analytics/overview?days=${days}`);
  const counts = (rows: SiteCountDto[], label: (k: string) => string) => rows.map((r) => ({ key: r.key, label: label(r.key), value: r.visitors, extra: `${r.views} ${t('siteAnalytics.views')}` }));
  return (
    <LoadState error={error} loading={loading && !data} reload={reload}>
      {data && (
        <div className="space-y-6">
          {data.totals.pageViews === 0 && <Alert tone="info">{t('siteAnalytics.empty')}</Alert>}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Stat label={t('siteAnalytics.totals.visitors')} value={data.totals.visitors.toLocaleString()} hint={t('siteAnalytics.totals.visitorsHint')} />
            <Stat label={t('siteAnalytics.totals.signedIn')} value={data.totals.signedInVisitors.toLocaleString()} hint={t('siteAnalytics.totals.signedInHint')} />
            <Stat label={t('siteAnalytics.totals.sessions')} value={data.totals.sessions.toLocaleString()} hint={t('siteAnalytics.totals.sessionsHint')} />
            <Stat label={t('siteAnalytics.totals.pageViews')} value={data.totals.pageViews.toLocaleString()} hint={t('siteAnalytics.totals.pageViewsHint')} />
            <Stat label={t('siteAnalytics.totals.medianTime')} value={duration(data.totals.medianSeconds)} hint={t('siteAnalytics.totals.medianTimeHint')} />
            <Stat label={t('siteAnalytics.totals.bounce')} value={`${data.totals.bounceRate}%`} hint={t('siteAnalytics.totals.bounceHint')} />
          </div>

          <Card className="p-5">
            <DailyChart daily={data.daily} />
          </Card>

          <Card className="p-5">
            <Bars
              title={t('siteAnalytics.funnel')}
              note={t('siteAnalytics.funnelNote')}
              rows={data.funnel.map((f) => ({ key: f.step, label: t(`siteAnalytics.steps.${f.step}`), value: f.people }))}
            />
          </Card>

          <Card className="overflow-x-auto p-5">
            <h3 className="text-sm font-semibold text-muted">{t('siteAnalytics.topPages')}</h3>
            <table className="mt-2 w-full text-sm">
              <thead className="text-start text-muted">
                <tr>
                  <th className="py-2 text-start font-medium">{t('siteAnalytics.page')}</th>
                  <th className="py-2 text-end font-medium">{t('siteAnalytics.visitorsCol')}</th>
                  <th className="py-2 text-end font-medium">{t('siteAnalytics.views')}</th>
                  <th className="py-2 text-end font-medium">{t('siteAnalytics.clicks')}</th>
                  <th className="py-2 text-end font-medium">{t('siteAnalytics.scroll')}</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.topPages.map((p) => (
                  <tr key={p.key}>
                    <td className="max-w-xs truncate py-2 ltr-embed" dir="ltr">
                      {p.key}
                    </td>
                    <td className="py-2 text-end tabular-nums">{p.visitors.toLocaleString()}</td>
                    <td className="py-2 text-end tabular-nums">{p.views.toLocaleString()}</td>
                    <td className="py-2 text-end tabular-nums">{p.clicks.toLocaleString()}</td>
                    <td className="py-2 text-end tabular-nums">{p.avgScrollPct}%</td>
                    <td className="py-2 text-end">
                      <button type="button" className="min-h-9 rounded px-2 text-xs font-semibold text-primary hover:underline" onClick={() => openHeatmap(p.key)}>
                        {t('siteAnalytics.openHeatmap')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <Bars title={t('siteAnalytics.referrers')} rows={counts(data.referrers, (k) => k || t('siteAnalytics.direct'))} />
            </Card>
            <Card className="p-5">
              {data.campaigns.length ? (
                <Bars title={t('siteAnalytics.campaigns')} rows={counts(data.campaigns, (k) => k)} />
              ) : (
                <>
                  <h3 className="text-sm font-semibold text-muted">{t('siteAnalytics.campaigns')}</h3>
                  <p className="mt-2 text-sm text-muted">{t('siteAnalytics.noCampaigns')}</p>
                </>
              )}
            </Card>
            <Card className="p-5">
              <Bars title={t('siteAnalytics.devices')} rows={counts(data.devices, (k) => t(`siteAnalytics.device.${k}`))} />
              <div className="mt-6">
                <Bars title={t('siteAnalytics.languages')} rows={counts(data.locales, (k) => t(`siteAnalytics.language.${k}`))} />
              </div>
            </Card>
            <Card className="p-5">
              <Bars title={t('siteAnalytics.countries')} rows={counts(data.countries, (k) => (k ? countryName(k, locale as Locale) : t('siteAnalytics.unknownCountry')))} />
            </Card>
          </div>

          <Card className="p-5">
            <WhenGrid hourly={data.hourly} />
          </Card>
        </div>
      )}
    </LoadState>
  );
}

function Courses({ days, showPeople }: { days: number; showPeople: (courseId: string) => void }) {
  const { t, locale } = useI18n();
  const duration = useDuration();
  const { data, error, loading, reload } = useApi<SiteCourseFunnelDto[]>(`/admin/analytics/courses?days=${days}`);
  const cols = ['pageViews', 'visitors', 'signedIn', 'time', 'applyClicked', 'applied', 'paymentPage', 'paid', 'enrolled'] as const;
  return (
    <LoadState error={error} loading={loading && !data} reload={reload}>
      <p className="text-sm text-muted">{t('siteAnalytics.courses.intro')}</p>
      {data && !data.length && <p className="mt-4 text-sm text-muted">{t('siteAnalytics.courses.none')}</p>}
      {data && data.length > 0 && (
        <Card className="mt-4 overflow-x-auto p-0">
          <table className="w-full min-w-[60rem] text-sm">
            <thead className="bg-muted-bg text-muted">
              <tr>
                <th className="p-3 text-start font-medium">{t('siteAnalytics.courses.course')}</th>
                {cols.map((c) => (
                  <th key={c} className="p-3 text-end font-medium">
                    {t(`siteAnalytics.courses.${c}`)}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((c) => (
                <tr key={c.courseId}>
                  <td className="p-3">
                    <span className="font-medium text-fg">{locale === 'ar' ? c.titleAr || c.titleEn : c.titleEn}</span>{' '}
                    <Badge tone={c.type === 'PAID' ? 'accent' : 'neutral'}>{t(`siteAnalytics.courses.${c.type === 'PAID' ? 'paid' : 'free'}`)}</Badge>
                  </td>
                  <td className="p-3 text-end tabular-nums">{c.pageViews}</td>
                  <td className="p-3 text-end tabular-nums">{c.visitors}</td>
                  <td className="p-3 text-end tabular-nums">{c.signedInViewers}</td>
                  <td className="p-3 text-end tabular-nums">{duration(c.medianSeconds)}</td>
                  <td className="p-3 text-end tabular-nums">{c.applyClicked}</td>
                  <td className="p-3 text-end tabular-nums">{c.applicationsSubmitted}</td>
                  <td className="p-3 text-end font-semibold tabular-nums">{c.paymentPage}</td>
                  <td className="p-3 text-end tabular-nums">{c.paymentSubmitted}</td>
                  <td className="p-3 text-end tabular-nums">{c.enrolled}</td>
                  <td className="p-3 text-end">
                    {c.type === 'PAID' && c.paymentPage > 0 && (
                      <button type="button" className="min-h-9 rounded px-2 text-xs font-semibold whitespace-nowrap text-primary hover:underline" onClick={() => showPeople(c.courseId)}>
                        {t('siteAnalytics.courses.whoStuck')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </LoadState>
  );
}

function Journey({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { t, locale } = useI18n();
  const duration = useDuration();
  const { data, error, loading, reload } = useApi<SiteJourneyDto>(`/admin/analytics/people/${userId}`);
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-fg">{data ? t('siteAnalytics.peopleTab.journeyTitle', { name: data.name ?? data.email }) : t('siteAnalytics.peopleTab.journey')}</h3>
        <Button type="button" variant="secondary" onClick={onClose}>
          {t('siteAnalytics.peopleTab.close')}
        </Button>
      </div>
      <LoadState error={error} loading={loading && !data} reload={reload}>
        {data && !data.views.length && <p className="mt-3 text-sm text-muted">{t('siteAnalytics.peopleTab.journeyEmpty')}</p>}
        {data && data.views.length > 0 && (
          <ol className="mt-3 max-h-[28rem] divide-y divide-line overflow-y-auto text-sm">
            {data.views.map((v, i) => (
              <li key={`${v.at}-${i}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                <span className="w-40 shrink-0 text-muted tabular-nums">{formatDateTime(v.at, locale as Locale)}</span>
                <span className="min-w-0 flex-1 truncate ltr-embed" dir="ltr">
                  /{v.locale}
                  {v.path === '/' ? '' : v.path}
                </span>
                <span className="text-muted">{t(`siteAnalytics.device.${v.device}`)}</span>
                <span className="text-muted tabular-nums">{duration(v.seconds)}</span>
                <span className="text-muted tabular-nums">{v.scrollPct}%</span>
                {v.referrerHost && <span className="text-xs text-muted">{t('siteAnalytics.peopleTab.from', { host: v.referrerHost })}</span>}
              </li>
            ))}
          </ol>
        )}
      </LoadState>
    </Card>
  );
}

function People({ days, courseId, setCourse }: { days: number; courseId: string; setCourse: (id: string) => void }) {
  const { t, locale } = useI18n();
  const [segment, setSegment] = useState<'paymentNoPay' | 'paidCourseViewers' | 'active'>('paymentNoPay');
  const [journey, setJourney] = useState<string | null>(null);
  const q = new URLSearchParams({ days: String(days), segment, ...(courseId ? { courseId } : {}) });
  const { data, error, loading, reload } = useApi<SitePersonDto[]>(`/admin/analytics/people?${q}`);
  const courses = useApi<SiteCourseFunnelDto[]>(`/admin/analytics/courses?days=${days}`);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t('siteAnalytics.peopleTab.intro')}</p>
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-sm text-muted">
          {t('siteAnalytics.peopleTab.segment')}
          <select className="min-h-11 rounded-xl border border-line bg-card px-3 text-fg" value={segment} onChange={(e) => setSegment(e.target.value as typeof segment)}>
            {(['paymentNoPay', 'paidCourseViewers', 'active'] as const).map((s) => (
              <option key={s} value={s}>
                {t(`siteAnalytics.peopleTab.segments.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm text-muted">
          {t('siteAnalytics.peopleTab.course')}
          <select className="min-h-11 rounded-xl border border-line bg-card px-3 text-fg" value={courseId} onChange={(e) => setCourse(e.target.value)}>
            <option value="">{t('siteAnalytics.peopleTab.allCourses')}</option>
            {(courses.data ?? [])
              .filter((c) => c.type === 'PAID' || c.courseId === courseId)
              .map((c) => (
                <option key={c.courseId} value={c.courseId}>
                  {locale === 'ar' ? c.titleAr || c.titleEn : c.titleEn}
                </option>
              ))}
          </select>
        </label>
      </div>
      {journey && <Journey userId={journey} onClose={() => setJourney(null)} />}
      <LoadState error={error} loading={loading && !data} reload={reload}>
        {data && !data.length && <p className="text-sm text-muted">{t('siteAnalytics.peopleTab.none')}</p>}
        {data && data.length > 0 && (
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[56rem] text-sm">
              <thead className="bg-muted-bg text-muted">
                <tr>
                  <th className="p-3 text-start font-medium">{t('siteAnalytics.peopleTab.name')}</th>
                  <th className="p-3 text-start font-medium">{t('siteAnalytics.peopleTab.email')}</th>
                  <th className="p-3 text-end font-medium">{t('siteAnalytics.peopleTab.pageViews')}</th>
                  <th className="p-3 text-start font-medium">{t('siteAnalytics.peopleTab.lastSeen')}</th>
                  <th className="p-3 text-start font-medium">{t('siteAnalytics.peopleTab.stuck')}</th>
                  <th className="p-3 text-start font-medium">{t('siteAnalytics.peopleTab.paidCourses')}</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.map((p) => (
                  <tr key={p.userId}>
                    <td className="p-3 font-medium text-fg">{p.name ?? '—'}</td>
                    <td className="p-3 ltr-embed" dir="ltr">
                      <a className="text-primary hover:underline" href={`mailto:${p.email}`}>
                        {p.email}
                      </a>
                    </td>
                    <td className="p-3 text-end tabular-nums">{p.pageViews}</td>
                    <td className="p-3 whitespace-nowrap text-muted">{formatDateTime(p.lastSeenAt, locale as Locale)}</td>
                    <td className="p-3">{p.stuckAtPayment.join(', ') || '—'}</td>
                    <td className="p-3 text-muted">{p.paidCourses.join(', ') || '—'}</td>
                    <td className="p-3 text-end">
                      <button type="button" className="min-h-9 rounded px-2 text-xs font-semibold whitespace-nowrap text-primary hover:underline" onClick={() => setJourney(p.userId)}>
                        {t('siteAnalytics.peopleTab.journey')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.length >= 200 && <p className="p-3 text-xs text-muted">{t('siteAnalytics.peopleTab.limit')}</p>}
          </Card>
        )}
      </LoadState>
    </div>
  );
}

/** The page's clicks drawn top to bottom at a small scale (no page behind them): for a quick look. */
function ClickPreview({ data }: { data: SiteHeatmapDto }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = 320;
  const deviceWidth = DEVICE_WIDTH[data.device];
  const scale = width / deviceWidth;
  const pageHeight = Math.max(data.pageHeight, ...data.points.map((p) => p.y), 600);
  const height = Math.min(2400, Math.round(pageHeight * scale));
  useEffect(() => {
    if (canvas.current) drawHeatmap(canvas.current, data.points, width, height, height / pageHeight, 10);
  }, [data, height, pageHeight]);
  const lines = [75, 50, 25].flatMap((share) => {
    const depth = depthReachedBy(data.scrollReach, share);
    return depth === null || depth === 0 || depth === 100 ? [] : [{ share, top: (depth / 100) * height }];
  });
  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-muted-bg" style={{ width, height }} dir="ltr">
      <canvas ref={canvas} className="absolute inset-0" style={{ width, height }} aria-hidden />
      {lines.map((l) => (
        <div key={l.share} className="absolute inset-x-0 border-t border-dashed border-fg/50" style={{ top: l.top }}>
          <span className="ms-1 text-[0.625rem] text-muted">{l.share}%</span>
        </div>
      ))}
    </div>
  );
}

function Heatmaps({ days, path, setPath }: { days: number; path: string; setPath: (p: string) => void }) {
  const { t, locale: uiLocale } = useI18n();
  const duration = useDuration();
  const [draft, setDraft] = useState(path);
  const [locale, setLocale] = useState<Locale>(uiLocale as Locale);
  const [device, setDevice] = useState<SiteDevice>('DESKTOP');
  useEffect(() => setDraft(path), [path]);
  const pages = useApi<SiteAnalyticsOverviewDto>(`/admin/analytics/overview?days=${days}`);
  const q = path ? new URLSearchParams({ path, locale, device, days: String(days) }) : null;
  const { data, error, loading, reload } = useApi<SiteHeatmapDto>(q ? `/admin/analytics/heatmap?${q}` : null);
  const openable = path && !path.includes(':id');
  const href = `/${locale}${path === '/' ? '' : path}${HEATMAP_HASH}&device=${device}&days=${days}`;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t('siteAnalytics.heatmap.intro')}</p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setPath(draft.trim().startsWith('/') ? draft.trim() : `/${draft.trim()}`);
        }}
      >
        <label className="grid min-w-64 flex-1 gap-1 text-sm text-muted">
          {t('siteAnalytics.heatmap.page')}
          <input
            list="analytics-pages"
            dir="ltr"
            className="min-h-11 rounded-xl border border-line bg-card px-3 text-fg"
            value={draft}
            placeholder={t('siteAnalytics.heatmap.pagePlaceholder')}
            onChange={(e) => setDraft(e.target.value)}
          />
          <datalist id="analytics-pages">
            {(pages.data?.topPages ?? []).map((p) => (
              <option key={p.key} value={p.key} />
            ))}
          </datalist>
        </label>
        <label className="grid gap-1 text-sm text-muted">
          {t('siteAnalytics.heatmap.language')}
          <select className="min-h-11 rounded-xl border border-line bg-card px-3 text-fg" value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {t(`siteAnalytics.language.${l}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm text-muted">
          {t('siteAnalytics.heatmap.device')}
          <select className="min-h-11 rounded-xl border border-line bg-card px-3 text-fg" value={device} onChange={(e) => setDevice(e.target.value as SiteDevice)}>
            {SITE_DEVICES.map((d) => (
              <option key={d} value={d}>
                {t(`siteAnalytics.device.${d}`)}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit">{t('siteAnalytics.heatmap.show')}</Button>
      </form>

      {path && (
        <LoadState error={error} loading={loading && !data} reload={reload}>
          {data && (
            <div className="grid gap-4 lg:grid-cols-[auto_1fr]">
              <Card className="p-5">
                <h3 className="text-sm font-semibold text-muted">{t('siteAnalytics.heatmap.preview')}</h3>
                <div className="mt-3">{data.points.length ? <ClickPreview data={data} /> : <p className="text-sm text-muted">{t('siteAnalytics.heatmap.noClicks')}</p>}</div>
              </Card>
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <Stat label={t('siteAnalytics.heatmap.views')} value={data.views} hint={t(`siteAnalytics.device.${data.device}`)} />
                  <Stat label={t('siteAnalytics.heatmap.clicks')} value={data.clicks} hint={t(`siteAnalytics.language.${data.locale}`)} />
                  <Stat label={t('siteAnalytics.heatmap.time')} value={duration(data.medianSeconds)} hint={t('siteAnalytics.totals.medianTimeHint')} />
                </div>
                <Card className="p-5">
                  {openable ? (
                    <>
                      <a href={href} target="_blank" rel="noopener" className={buttonClass('primary')}>
                        {t('siteAnalytics.heatmap.open')}
                      </a>
                      <p className="mt-2 text-xs text-muted">{t('siteAnalytics.heatmap.openHint', { width: DEVICE_WIDTH[device] })}</p>
                    </>
                  ) : (
                    <p className="text-sm text-muted">{t('siteAnalytics.heatmap.noOpen')}</p>
                  )}
                </Card>
                <Card className="p-5">
                  <Bars
                    title={t('siteAnalytics.heatmap.reach')}
                    rows={data.scrollReach.map((pct, i) => ({ key: String(i), label: `${i * 10}%`, value: pct, extra: t('siteAnalytics.heatmap.reachTooltip', { pct, depth: i * 10 }) }))}
                  />
                </Card>
                <Card className="p-5">
                  {data.topTargets.length ? (
                    <Bars title={t('siteAnalytics.heatmap.targets')} rows={data.topTargets.map((x, i) => ({ key: `${i}`, label: x.label, value: x.clicks, extra: x.tag }))} />
                  ) : (
                    <>
                      <h3 className="text-sm font-semibold text-muted">{t('siteAnalytics.heatmap.targets')}</h3>
                      <p className="mt-2 text-sm text-muted">{t('siteAnalytics.heatmap.noTargets')}</p>
                    </>
                  )}
                </Card>
              </div>
            </div>
          )}
        </LoadState>
      )}
    </div>
  );
}

/** Admin → Analytics (ANALYTICS preset only; the API checks every request). */
export function SiteAnalytics() {
  const { t } = useI18n();
  const { params, set } = useQueryState();
  const tab: Tab = (TABS as readonly string[]).includes(params.tab ?? '') ? (params.tab as Tab) : 'overview';
  const days = (SITE_ANALYTICS_RANGES as readonly number[]).includes(Number(params.days)) ? Number(params.days) : 30;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl">{t('siteAnalytics.title')}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">{t('siteAnalytics.intro')}</p>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div role="tablist" aria-label={t('siteAnalytics.title')} className="flex flex-wrap gap-1">
          {TABS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => set({ tab: k === 'overview' ? null : k })}
              className={`min-h-10 rounded-full px-4 text-sm ${tab === k ? 'bg-primary-soft font-medium text-primary' : 'text-body hover:bg-muted-bg'}`}
            >
              {t(`siteAnalytics.tabs.${k}`)}
            </button>
          ))}
        </div>
        <label className="grid gap-1 text-sm text-muted">
          {t('siteAnalytics.range')}
          <select className="min-h-11 rounded-xl border border-line bg-card px-3 text-fg" value={days} onChange={(e) => set({ days: e.target.value === '30' ? null : e.target.value })}>
            {SITE_ANALYTICS_RANGES.map((d) => (
              <option key={d} value={d}>
                {t(`siteAnalytics.ranges.${d}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div role="tabpanel">
        {tab === 'overview' && <Overview days={days} openHeatmap={(path) => set({ tab: 'heatmaps', path })} />}
        {tab === 'courses' && <Courses days={days} showPeople={(courseId) => set({ tab: 'people', course: courseId })} />}
        {tab === 'people' && <People days={days} courseId={params.course ?? ''} setCourse={(course) => set({ course })} />}
        {tab === 'heatmaps' && <Heatmaps days={days} path={params.path ?? ''} setPath={(path) => set({ path })} />}
      </div>
    </div>
  );
}
