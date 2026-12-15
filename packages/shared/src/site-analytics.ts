import { z } from 'zod';
import { isAnalyticsRoute } from './analytics';
import { LOCALES, type Locale } from './enums';

/**
 * First-party site analytics (Admin → Analytics, ANALYTICS preset only): page views, time on
 * page, scroll depth and click positions, stored in our own database. It answers "how many
 * people look at the courses, which paid courses do they open, and who gets as far as the
 * payment page", and draws click heatmaps of any page.
 *
 * Privacy rules:
 * - The browser keeps a random id in localStorage (the same `academy_aid` the course funnel
 *   already uses). No cookie, no fingerprinting, no third party.
 * - A signed-in person's page views are linked to their account, so the analytics admin can
 *   see who reached the payment page and did not pay. Visitors who are not signed in stay
 *   anonymous.
 * - Only the path is stored: query strings and fragments (which can carry tokens) are dropped,
 *   and ids in the path are replaced with `:id`.
 * - Nothing typed is recorded: a click keeps its position and, outside personal pages, the
 *   short visible text of the link or button that was clicked.
 * - Staff screens and pages whose path is a secret are never tracked (SITE_TRACK_EXCLUDED_ROUTES).
 * - Raw events are deleted after SITE_ANALYTICS_RETENTION_DAYS.
 */

export const SITE_ANALYTICS_RETENTION_DAYS = 180;

export const SITE_DEVICES = ['MOBILE', 'TABLET', 'DESKTOP'] as const;
export type SiteDevice = (typeof SITE_DEVICES)[number];

/** Device class from the viewport width in CSS pixels (the site's own breakpoints: md 768, lg 1024). */
export function siteDeviceOf(viewportWidth: number): SiteDevice {
  if (viewportWidth < 768) return 'MOBILE';
  if (viewportWidth < 1024) return 'TABLET';
  return 'DESKTOP';
}

/** Paths (after the locale) never tracked at all. `*` matches one segment; a pattern covers everything under it. */
export const SITE_TRACK_EXCLUDED_ROUTES: readonly string[] = [
  // Staff screens.
  '/admin',
  '/teach',
  '/speaker',
  // The path itself is a secret, or a one-time token page.
  '/events/*/check-in',
  '/reset-password',
  '/verify-email',
  '/unsubscribe',
];

const LOCALE_PREFIX = new RegExp(`^/(${LOCALES.join('|')})(?=/|$)`, 'i');
const segmentsOf = (path: string) => path.split('/').filter(Boolean);

function matches(routes: readonly string[], path: string): boolean {
  const parts = segmentsOf(path.toLowerCase());
  return routes.some((route) => {
    const pattern = segmentsOf(route);
    if (parts.length < pattern.length) return false;
    return pattern.every((p, i) => p === '*' || p === parts[i]);
  });
}

/** A path segment that is an id (cuid, uuid, long token, number) rather than a readable slug. */
export function isIdSegment(segment: string): boolean {
  return (
    /^c[a-z0-9]{20,}$/i.test(segment) ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment) ||
    /^\d+$/.test(segment) ||
    (segment.length >= 24 && /\d/.test(segment) && !segment.includes('-'))
  );
}

/**
 * The locale and the normalized path of a pathname, or null when the page is not tracked.
 * The query string and fragment are dropped and ids are replaced with `:id`, so
 * /en/dashboard/applications/clx… becomes { locale: 'en', path: '/dashboard/applications/:id' }.
 */
export function normalizeSitePath(pathname: string): { locale: Locale; path: string } | null {
  const raw = (pathname.split(/[?#]/)[0] ?? '').trim();
  if (!raw.startsWith('/') || raw.length > 400) return null;
  const m = LOCALE_PREFIX.exec(raw);
  if (!m) return null;
  const locale = m[1]!.toLowerCase() as Locale;
  let rest: string;
  try {
    rest = decodeURIComponent(raw.slice(m[0].length));
  } catch {
    return null;
  }
  const parts = segmentsOf(rest).map((s) => (isIdSegment(s) ? ':id' : s.slice(0, 80)));
  const path = `/${parts.join('/')}`;
  if (matches(SITE_TRACK_EXCLUDED_ROUTES, path)) return null;
  return { locale, path: path.slice(0, 200) };
}

/**
 * Pages where a click keeps only its position, never the clicked text: personal details,
 * applications and payment, quizzes, and anything else the third-party tools skip.
 */
export function siteClickLabelsAllowed(path: string): boolean {
  return isAnalyticsRoute(path);
}

/** The course slug of a course page (/courses/<slug>), or null. */
export function courseSlugOfSitePath(path: string): string | null {
  const m = /^\/courses\/([a-z0-9-]+)$/.exec(path);
  return m?.[1] ?? null;
}

// ------------------------------------------------------------------ collection (browser → API)

const idSchema = z.string().regex(/^[\w-]{8,64}$/);
const shortToken = z
  .string()
  .trim()
  .max(60)
  .transform((v) => v.replace(/[^\w.\- ]/g, '').slice(0, 60) || null)
  .nullish();

export const siteViewInputSchema = z.object({
  /** Made by the browser (crypto.randomUUID), so the page's end can update the same row. */
  id: idSchema,
  /** The full pathname, locale included; normalized again by the API. */
  path: z.string().max(400),
  viewportWidth: z.number().int().min(200).max(10_000),
  /** Host of an external referrer only (google.com, linkedin.com). */
  referrerHost: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .regex(/^[a-z0-9.-]*$/)
    .nullish()
    .transform((v) => v || null),
  utmSource: shortToken,
  utmMedium: shortToken,
  utmCampaign: shortToken,
});
export type SiteViewInput = z.infer<typeof siteViewInputSchema>;

export const siteViewEndSchema = z.object({
  id: idSchema,
  /** Deepest point of the page seen, in percent of its height. */
  scrollPct: z.number().int().min(0).max(100),
  /** Time on the page while it was visible, capped at 2 hours. */
  durationMs: z.number().int().min(0).max(7_200_000),
});
export type SiteViewEnd = z.infer<typeof siteViewEndSchema>;

export const siteClickInputSchema = z.object({
  viewId: idSchema,
  /** From the left edge of the page, in thousandths of its width. */
  x: z.number().int().min(0).max(1000),
  /** From the top of the page, in CSS pixels. */
  y: z.number().int().min(0).max(100_000),
  pageHeight: z.number().int().min(1).max(100_000),
  /** Visible text or aria-label of the link or button (dropped by the API on personal pages). */
  label: z
    .string()
    .max(200)
    .nullish()
    .transform((v) => v?.replace(/\s+/g, ' ').trim().slice(0, 80) || null),
  /** a, button, input, img, … (lower case). */
  tag: z
    .string()
    .max(20)
    .regex(/^[a-z0-9-]*$/)
    .transform((v) => v.slice(0, 12) || 'other'),
});
export type SiteClickInput = z.infer<typeof siteClickInputSchema>;

/** One batch from the browser, sent every few seconds and when the page is hidden. */
export const siteCollectSchema = z.object({
  visitorId: idSchema,
  sessionId: idSchema,
  views: z.array(siteViewInputSchema).max(20).default([]),
  ends: z.array(siteViewEndSchema).max(40).default([]),
  clicks: z.array(siteClickInputSchema).max(200).default([]),
});
export type SiteCollectInput = z.infer<typeof siteCollectSchema>;

// ------------------------------------------------------------------ dashboard (API → admin)

export const SITE_ANALYTICS_RANGES = [1, 7, 30, 90, 180] as const;

export const siteAnalyticsQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((d) => (SITE_ANALYTICS_RANGES as readonly number[]).includes(d))
    .default(30),
});

export const siteHeatmapQuerySchema = siteAnalyticsQuerySchema.extend({
  path: z.string().trim().min(1).max(200).regex(/^\//),
  locale: z.enum(LOCALES).default('en'),
  device: z.enum(SITE_DEVICES).default('DESKTOP'),
});
export type SiteHeatmapQuery = z.infer<typeof siteHeatmapQuerySchema>;

export const sitePeopleQuerySchema = siteAnalyticsQuerySchema.extend({
  /** Course id, or empty for all courses. */
  courseId: z.string().max(40).optional(),
  /**
   * paymentNoPay: reached the payment page and has no payment or enrolment since;
   * paidCourseViewers: signed in and opened a paid course page; active: every signed-in visitor.
   */
  segment: z.enum(['paymentNoPay', 'paidCourseViewers', 'active']).default('paymentNoPay'),
});
export type SitePeopleQuery = z.infer<typeof sitePeopleQuerySchema>;

export interface SiteCountDto {
  key: string;
  views: number;
  visitors: number;
}

export interface SiteAnalyticsOverviewDto {
  days: number;
  totals: {
    visitors: number;
    signedInVisitors: number;
    sessions: number;
    pageViews: number;
    /** Median seconds on a page (visible time). */
    medianSeconds: number;
    /** Share of sessions with one page view only, 0–100. */
    bounceRate: number;
  };
  /** One row per day (UTC date), oldest first, days with no visit included. */
  daily: { date: string; visitors: number; pageViews: number }[];
  topPages: (SiteCountDto & { clicks: number; avgScrollPct: number })[];
  referrers: SiteCountDto[];
  campaigns: SiteCountDto[];
  devices: SiteCountDto[];
  locales: SiteCountDto[];
  countries: SiteCountDto[];
  /** By hour of day (Cairo time), 0–23, and day of week (0 = Sunday). */
  hourly: { weekday: number; hour: number; views: number }[];
  /** Distinct people per step over the whole academy, each step counted on its own. */
  funnel: { step: SiteFunnelStep; people: number }[];
}

export const SITE_FUNNEL_STEPS = [
  'visited',
  'catalog',
  'coursePage',
  'paidCoursePage',
  'paidApplyClicked',
  'paymentPage',
  'paymentSubmitted',
  'paidEnrolled',
] as const;
export type SiteFunnelStep = (typeof SITE_FUNNEL_STEPS)[number];

export interface SiteCourseFunnelDto {
  courseId: string;
  slug: string;
  titleEn: string;
  titleAr: string;
  type: 'FREE' | 'PAID';
  price: number;
  pageViews: number;
  visitors: number;
  signedInViewers: number;
  medianSeconds: number;
  applyClicked: number;
  applicationsSubmitted: number;
  paymentPage: number;
  paymentSubmitted: number;
  enrolled: number;
}

export interface SitePersonDto {
  userId: string;
  name: string | null;
  email: string;
  pageViews: number;
  lastSeenAt: string;
  /** Paid courses whose page they opened (titles, English). */
  paidCourses: string[];
  /** Courses whose payment page they opened without a payment or enrolment since. */
  stuckAtPayment: string[];
}

export interface SiteJourneyDto {
  userId: string;
  name: string | null;
  email: string;
  views: { at: string; path: string; locale: Locale; device: SiteDevice; seconds: number; scrollPct: number; referrerHost: string | null }[];
}

export interface SiteHeatmapDto {
  path: string;
  locale: Locale;
  device: SiteDevice;
  days: number;
  views: number;
  clicks: number;
  medianSeconds: number;
  /** Share of views that scrolled at least 0, 10, …, 100 % of the page (11 values, 0–100). */
  scrollReach: number[];
  /** Click points: x in thousandths of the page width, y in px; at most 5,000 (newest). */
  points: { x: number; y: number }[];
  /** Median page height seen for these views, in px (to scale the preview). */
  pageHeight: number;
  topTargets: { label: string; tag: string; clicks: number }[];
}

// ------------------------------------------------------------------ short source links

/**
 * Short links to share on each channel: academy.mlopsmena.com/ig opens the home page (in the
 * visitor's language) with utm_source=instagram&utm_medium=social, so Admin → Analytics shows
 * where every visitor came from, even from apps that hide the referrer. Anything after the code
 * is kept: /ig/courses/kubernetes opens that course page. Codes are matched case-insensitively.
 */
export const SOURCE_LINKS = {
  ig: { source: 'instagram', medium: 'social' },
  fb: { source: 'facebook', medium: 'social' },
  li: { source: 'linkedin', medium: 'social' },
  yt: { source: 'youtube', medium: 'social' },
  x: { source: 'x', medium: 'social' },
  tt: { source: 'tiktok', medium: 'social' },
  gh: { source: 'github', medium: 'social' },
  tg: { source: 'telegram', medium: 'community' },
  wa: { source: 'whatsapp', medium: 'community' },
  dc: { source: 'discord', medium: 'community' },
  nl: { source: 'newsletter', medium: 'email' },
  em: { source: 'email', medium: 'email' },
  web: { source: 'mlopsmena.com', medium: 'website' },
} as const satisfies Record<string, { source: string; medium: string }>;
export type SourceLinkCode = keyof typeof SOURCE_LINKS;

/**
 * Where a short source link points (path without the locale, and the utm parameters to add), or
 * null when the path doesn't start with a known code. A utm_* already in the query wins (so
 * /ig?utm_campaign=ramadan keeps its campaign).
 */
export function resolveSourceLink(pathname: string, search = ''): { path: string; query: string } | null {
  const parts = pathname.split('/').filter(Boolean);
  const code = parts[0]?.toLowerCase();
  if (!code || !Object.prototype.hasOwnProperty.call(SOURCE_LINKS, code)) return null;
  const link = SOURCE_LINKS[code as SourceLinkCode];
  const params = new URLSearchParams(search);
  if (!params.has('utm_source')) params.set('utm_source', link.source);
  if (!params.has('utm_medium')) params.set('utm_medium', link.medium);
  const rest = parts.slice(1).join('/');
  return { path: rest ? `/${rest}` : '', query: `?${params.toString()}` };
}
