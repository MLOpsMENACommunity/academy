import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  normalizeSitePath,
  SITE_ANALYTICS_RETENTION_DAYS,
  SITE_FUNNEL_STEPS,
  siteClickLabelsAllowed,
  siteDeviceOf,
  type Locale,
  type SiteAnalyticsOverviewDto,
  type SiteCollectInput,
  type SiteCountDto,
  type SiteCourseFunnelDto,
  type SiteDevice,
  type SiteFunnelStep,
  type SiteHeatmapDto,
  type SiteHeatmapQuery,
  type SiteJourneyDto,
  type SitePeopleQuery,
  type SitePersonDto,
} from '@academy/shared';
import { PrismaService } from '../prisma/prisma.service';

/** Crawlers, link previews and monitors: not people. */
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|java\//i;

export function isBotUserAgent(ua: string | undefined): boolean {
  return !ua || BOT_UA.test(ua);
}

/** End reports and clicks are accepted for a view this long after it started. */
const VIEW_OPEN_HOURS = 6;
/** Course pages: /courses/<slug> and nothing under it. */
const COURSE_PAGE = '^/courses/[^/]+$';

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

/**
 * First-party site analytics: stores page views and clicks from the browser, and answers the
 * analytics admin's questions (Admin → Analytics). Rules in @academy/shared site-analytics.ts.
 */
@Injectable()
export class SiteAnalyticsService {
  private readonly logger = new Logger(SiteAnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- collection

  /** Stores one batch from a browser. Never throws: analytics must not break the site. */
  async collect(
    input: SiteCollectInput,
    who: { userId: string | null; userAgent: string | undefined; country: string | null },
  ): Promise<void> {
    if (isBotUserAgent(who.userAgent)) return;
    try {
      const views = input.views.flatMap((v) => {
        const at = normalizeSitePath(v.path);
        if (!at) return [];
        return [
          {
            id: v.id,
            visitorId: input.visitorId,
            sessionId: input.sessionId,
            userId: who.userId,
            path: at.path,
            locale: at.locale,
            device: siteDeviceOf(v.viewportWidth),
            viewportWidth: v.viewportWidth,
            referrerHost: v.referrerHost,
            utmSource: v.utmSource ?? null,
            utmMedium: v.utmMedium ?? null,
            utmCampaign: v.utmCampaign ?? null,
            country: who.country,
          },
        ];
      });
      // A retried batch (or someone else's id) never overwrites a row.
      if (views.length) await this.prisma.sitePageView.createMany({ data: views, skipDuplicates: true });

      const since = new Date(Date.now() - VIEW_OPEN_HOURS * 3_600_000);
      for (const end of input.ends) {
        // Only this browser's recent views; values only grow (a late, smaller report is ignored).
        await this.prisma.$executeRaw`
          UPDATE "SitePageView"
          SET "scrollPct" = GREATEST("scrollPct", ${end.scrollPct}), "durationMs" = GREATEST("durationMs", ${end.durationMs})
          WHERE "id" = ${end.id} AND "visitorId" = ${input.visitorId} AND "createdAt" >= ${since}`;
      }

      if (input.clicks.length) {
        const ids = [...new Set(input.clicks.map((c) => c.viewId))];
        const owned = await this.prisma.sitePageView.findMany({
          where: { id: { in: ids }, visitorId: input.visitorId, createdAt: { gte: since } },
          select: { id: true, path: true, locale: true, device: true },
        });
        const byId = new Map(owned.map((v) => [v.id, v]));
        const clicks = input.clicks.flatMap((c) => {
          const view = byId.get(c.viewId);
          if (!view) return [];
          return [
            {
              viewId: view.id,
              path: view.path,
              locale: view.locale,
              device: view.device,
              x: c.x,
              y: c.y,
              pageHeight: c.pageHeight,
              label: siteClickLabelsAllowed(view.path) ? c.label : null,
              tag: c.tag,
            },
          ];
        });
        if (clicks.length) await this.prisma.sitePageClick.createMany({ data: clicks });
      }
    } catch (err) {
      this.logger.warn(`Site analytics batch not stored: ${(err as Error).message}`);
    }
  }

  /** Deletes raw events older than the retention period (daily job). */
  async purgeOld(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - SITE_ANALYTICS_RETENTION_DAYS * 86_400_000);
    // Clicks go with their view (cascade).
    const { count } = await this.prisma.sitePageView.deleteMany({ where: { createdAt: { lt: cutoff } } });
    return count;
  }

  // ---------------------------------------------------------------- dashboard

  private since(days: number): Date {
    return new Date(Date.now() - days * 86_400_000);
  }

  async overview(days: number): Promise<SiteAnalyticsOverviewDto> {
    const since = this.since(days);
    const where = Prisma.sql`"createdAt" >= ${since}`;
    const groupBy = (column: Prisma.Sql, limit = 20) =>
      this.prisma.$queryRaw<{ key: string; views: bigint; visitors: bigint }[]>`
        SELECT ${column} AS "key", COUNT(*) AS "views", COUNT(DISTINCT "visitorId") AS "visitors"
        FROM "SitePageView" WHERE ${where} GROUP BY 1 ORDER BY 3 DESC, 2 DESC LIMIT ${limit}`;

    const [totals, bounce, daily, pages, clicks, referrers, campaigns, devices, locales, countries, hourly, funnel] = await Promise.all([
      this.prisma.$queryRaw<{ visitors: bigint; signed: bigint; sessions: bigint; views: bigint; med: number | null }[]>`
        SELECT COUNT(DISTINCT "visitorId") AS "visitors", COUNT(DISTINCT "userId") AS "signed", COUNT(DISTINCT "sessionId") AS "sessions",
               COUNT(*) AS "views", percentile_cont(0.5) WITHIN GROUP (ORDER BY "durationMs") FILTER (WHERE "durationMs" > 0) AS "med"
        FROM "SitePageView" WHERE ${where}`,
      this.prisma.$queryRaw<{ rate: number | null }[]>`
        SELECT COUNT(*) FILTER (WHERE "n" = 1) * 100.0 / NULLIF(COUNT(*), 0) AS "rate"
        FROM (SELECT "sessionId", COUNT(*) AS "n" FROM "SitePageView" WHERE ${where} GROUP BY 1) s`,
      this.prisma.$queryRaw<{ d: string; visitors: bigint; views: bigint }[]>`
        SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS "d", COUNT(DISTINCT "visitorId") AS "visitors", COUNT(*) AS "views"
        FROM "SitePageView" WHERE ${where} GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<{ key: string; views: bigint; visitors: bigint; scroll: number | null }[]>`
        SELECT "path" AS "key", COUNT(*) AS "views", COUNT(DISTINCT "visitorId") AS "visitors",
               AVG("scrollPct") FILTER (WHERE "durationMs" > 0) AS "scroll"
        FROM "SitePageView" WHERE ${where} GROUP BY 1 ORDER BY 2 DESC LIMIT 50`,
      this.prisma.$queryRaw<{ key: string; clicks: bigint }[]>`
        SELECT "path" AS "key", COUNT(*) AS "clicks" FROM "SitePageClick" WHERE ${where} GROUP BY 1`,
      groupBy(Prisma.sql`COALESCE("referrerHost", '')`),
      this.prisma.$queryRaw<{ key: string; views: bigint; visitors: bigint }[]>`
        SELECT CONCAT_WS(' / ', "utmSource", "utmMedium", "utmCampaign") AS "key", COUNT(*) AS "views", COUNT(DISTINCT "visitorId") AS "visitors"
        FROM "SitePageView" WHERE ${where} AND "utmSource" IS NOT NULL GROUP BY 1 ORDER BY 3 DESC LIMIT 20`,
      groupBy(Prisma.sql`"device"::text`),
      groupBy(Prisma.sql`"locale"::text`),
      groupBy(Prisma.sql`COALESCE("country", '')`, 30),
      this.prisma.$queryRaw<{ weekday: number; hour: number; views: bigint }[]>`
        SELECT EXTRACT(DOW FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Cairo')::int AS "weekday",
               EXTRACT(HOUR FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Cairo')::int AS "hour", COUNT(*) AS "views"
        FROM "SitePageView" WHERE ${where} GROUP BY 1, 2`,
      this.siteFunnel(since),
    ]);

    const t = totals[0];
    const clicksByPath = new Map(clicks.map((c) => [c.key, n(c.clicks)]));
    const count = (rows: { key: string; views: bigint; visitors: bigint }[]): SiteCountDto[] =>
      rows.map((r) => ({ key: r.key, views: n(r.views), visitors: n(r.visitors) }));

    // Every day of the range, including days nobody came.
    const byDay = new Map(daily.map((r) => [r.d, r]));
    const filled: SiteAnalyticsOverviewDto['daily'] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      const r = byDay.get(d);
      filled.push({ date: d, visitors: n(r?.visitors), pageViews: n(r?.views) });
    }

    return {
      days,
      totals: {
        visitors: n(t?.visitors),
        signedInVisitors: n(t?.signed),
        sessions: n(t?.sessions),
        pageViews: n(t?.views),
        medianSeconds: Math.round(Number(t?.med ?? 0) / 1000),
        bounceRate: Math.round(Number(bounce[0]?.rate ?? 0)),
      },
      daily: filled,
      topPages: pages.map((p) => ({
        key: p.key,
        views: n(p.views),
        visitors: n(p.visitors),
        clicks: clicksByPath.get(p.key) ?? 0,
        avgScrollPct: Math.round(Number(p.scroll ?? 0)),
      })),
      referrers: count(referrers),
      campaigns: count(campaigns),
      devices: count(devices),
      locales: count(locales),
      countries: count(countries),
      hourly: hourly.map((h) => ({ weekday: h.weekday, hour: h.hour, views: n(h.views) })),
      funnel,
    };
  }

  /** Distinct people per step over the whole academy (each step counted on its own). */
  private async siteFunnel(since: Date): Promise<{ step: SiteFunnelStep; people: number }[]> {
    const [views, events] = await Promise.all([
      this.prisma.$queryRaw<{ visited: bigint; catalog: bigint; course: bigint; paid: bigint }[]>`
        SELECT COUNT(DISTINCT v."visitorId") AS "visited",
               COUNT(DISTINCT v."visitorId") FILTER (WHERE v."path" = '/courses') AS "catalog",
               COUNT(DISTINCT v."visitorId") FILTER (WHERE v."path" ~ ${COURSE_PAGE}) AS "course",
               COUNT(DISTINCT v."visitorId") FILTER (WHERE c."type" = 'PAID') AS "paid"
        FROM "SitePageView" v
        LEFT JOIN "Course" c ON v."path" = '/courses/' || c."slug"
        WHERE v."createdAt" >= ${since}`,
      this.prisma.$queryRaw<{ event: string; people: bigint }[]>`
        SELECT f."event"::text AS "event", COUNT(DISTINCT COALESCE(f."userId", f."anonymousId")) AS "people"
        FROM "FunnelEventLog" f JOIN "Course" c ON c."id" = f."courseId"
        WHERE f."createdAt" >= ${since} AND c."type" = 'PAID'
          AND f."event" IN ('APPLY_CLICKED', 'PAYMENT_PAGE_VIEW', 'PAYMENT_SUBMITTED', 'ENROLLED')
        GROUP BY 1`,
    ]);
    const v = views[0];
    const ev = (e: string) => n(events.find((r) => r.event === e)?.people);
    const values: Record<SiteFunnelStep, number> = {
      visited: n(v?.visited),
      catalog: n(v?.catalog),
      coursePage: n(v?.course),
      paidCoursePage: n(v?.paid),
      paidApplyClicked: ev('APPLY_CLICKED'),
      paymentPage: ev('PAYMENT_PAGE_VIEW'),
      paymentSubmitted: ev('PAYMENT_SUBMITTED'),
      paidEnrolled: ev('ENROLLED'),
    };
    return SITE_FUNNEL_STEPS.map((step) => ({ step, people: values[step] }));
  }

  /** Every course with traffic or funnel activity in the range, busiest first. */
  async courses(days: number): Promise<SiteCourseFunnelDto[]> {
    const since = this.since(days);
    const [courses, pages, events] = await Promise.all([
      this.prisma.course.findMany({ select: { id: true, slug: true, titleEn: true, titleAr: true, type: true, price: true } }),
      this.prisma.$queryRaw<{ path: string; views: bigint; visitors: bigint; signed: bigint; med: number | null }[]>`
        SELECT "path", COUNT(*) AS "views", COUNT(DISTINCT "visitorId") AS "visitors", COUNT(DISTINCT "userId") AS "signed",
               percentile_cont(0.5) WITHIN GROUP (ORDER BY "durationMs") FILTER (WHERE "durationMs" > 0) AS "med"
        FROM "SitePageView" WHERE "createdAt" >= ${since} AND "path" ~ ${COURSE_PAGE} GROUP BY 1`,
      this.prisma.$queryRaw<{ courseId: string; event: string; people: bigint }[]>`
        SELECT "courseId", "event"::text AS "event", COUNT(DISTINCT COALESCE("userId", "anonymousId")) AS "people"
        FROM "FunnelEventLog" WHERE "createdAt" >= ${since} GROUP BY 1, 2`,
    ]);
    const pageOf = new Map(pages.map((p) => [p.path, p]));
    const rows = courses.map((c): SiteCourseFunnelDto => {
      const p = pageOf.get(`/courses/${c.slug}`);
      const ev = (e: string) => n(events.find((r) => r.courseId === c.id && r.event === e)?.people);
      return {
        courseId: c.id,
        slug: c.slug,
        titleEn: c.titleEn,
        titleAr: c.titleAr,
        type: c.type,
        price: c.price,
        pageViews: n(p?.views),
        visitors: n(p?.visitors),
        signedInViewers: n(p?.signed),
        medianSeconds: Math.round(Number(p?.med ?? 0) / 1000),
        applyClicked: ev('APPLY_CLICKED'),
        applicationsSubmitted: ev('APPLICATION_SUBMITTED'),
        paymentPage: ev('PAYMENT_PAGE_VIEW'),
        paymentSubmitted: ev('PAYMENT_SUBMITTED'),
        enrolled: ev('ENROLLED'),
      };
    });
    return rows
      .filter((r) => r.pageViews || r.applyClicked || r.applicationsSubmitted || r.paymentPage || r.enrolled)
      .sort((a, b) => b.visitors - a.visitors || b.pageViews - a.pageViews);
  }

  /**
   * Signed-in people (students, not staff), newest activity first, at most 200:
   * who reached the payment page and didn't pay, who opened paid course pages, or everyone.
   */
  async people(q: SitePeopleQuery): Promise<SitePersonDto[]> {
    const since = this.since(q.days);
    const course = q.courseId ? Prisma.sql`AND f."courseId" = ${q.courseId}` : Prisma.empty;
    const courseView = q.courseId ? Prisma.sql`AND c."id" = ${q.courseId}` : Prisma.empty;

    // People still at the payment step: no payment report or enrolment for that course since.
    const stuck = await this.prisma.$queryRaw<{ userId: string; courseId: string }[]>`
      SELECT DISTINCT f."userId", f."courseId" FROM "FunnelEventLog" f
      WHERE f."event" = 'PAYMENT_PAGE_VIEW' AND f."userId" IS NOT NULL AND f."createdAt" >= ${since} ${course}
        AND NOT EXISTS (SELECT 1 FROM "FunnelEventLog" g WHERE g."userId" = f."userId" AND g."courseId" = f."courseId"
                        AND g."event" IN ('PAYMENT_SUBMITTED', 'ENROLLED'))
        AND NOT EXISTS (SELECT 1 FROM "Enrollment" e WHERE e."userId" = f."userId" AND e."courseId" = f."courseId")`;
    const paidViews = await this.prisma.$queryRaw<{ userId: string; courseId: string }[]>`
      SELECT DISTINCT v."userId", c."id" AS "courseId" FROM "SitePageView" v
      JOIN "Course" c ON v."path" = '/courses/' || c."slug"
      WHERE v."userId" IS NOT NULL AND v."createdAt" >= ${since} AND c."type" = 'PAID' ${courseView}`;

    let userIds: string[];
    if (q.segment === 'paymentNoPay') userIds = [...new Set(stuck.map((r) => r.userId))];
    else if (q.segment === 'paidCourseViewers') userIds = [...new Set(paidViews.map((r) => r.userId))];
    else {
      const active = await this.prisma.sitePageView.findMany({
        where: { createdAt: { gte: since }, userId: { not: null } },
        distinct: ['userId'],
        select: { userId: true },
        take: 2000,
      });
      userIds = active.map((a) => a.userId!);
    }
    if (!userIds.length) return [];

    const [users, activity, titles] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds }, deletedAt: null, role: { not: 'ADMIN' } },
        select: { id: true, email: true, profile: { select: { fullNameEn: true, fullNameAr: true } } },
      }),
      this.prisma.sitePageView.groupBy({
        by: ['userId'],
        where: { userId: { in: userIds }, createdAt: { gte: since } },
        _count: { _all: true },
        _max: { createdAt: true },
      }),
      this.prisma.course.findMany({
        where: { id: { in: [...new Set([...stuck, ...paidViews].map((r) => r.courseId))] } },
        select: { id: true, titleEn: true },
      }),
    ]);
    const titleOf = new Map(titles.map((t) => [t.id, t.titleEn]));
    const act = new Map(activity.map((a) => [a.userId!, a]));
    const coursesOf = (rows: { userId: string; courseId: string }[], id: string) =>
      rows.filter((r) => r.userId === id).map((r) => titleOf.get(r.courseId) ?? r.courseId);

    return users
      .map((u): SitePersonDto => {
        const a = act.get(u.id);
        return {
          userId: u.id,
          name: u.profile?.fullNameEn || u.profile?.fullNameAr || null,
          email: u.email,
          pageViews: a?._count._all ?? 0,
          lastSeenAt: (a?._max.createdAt ?? since).toISOString(),
          paidCourses: coursesOf(paidViews, u.id),
          stuckAtPayment: coursesOf(stuck, u.id),
        };
      })
      .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
      .slice(0, 200);
  }

  /** One signed-in person's last 300 page views (oldest data: the retention period). */
  async journey(userId: string): Promise<SiteJourneyDto> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null, role: { not: 'ADMIN' } },
      select: { id: true, email: true, profile: { select: { fullNameEn: true, fullNameAr: true } } },
    });
    if (!user) throw new NotFoundException('Person not found');
    const views = await this.prisma.sitePageView.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 300,
      select: { createdAt: true, path: true, locale: true, device: true, durationMs: true, scrollPct: true, referrerHost: true },
    });
    return {
      userId: user.id,
      name: user.profile?.fullNameEn || user.profile?.fullNameAr || null,
      email: user.email,
      views: views.map((v) => ({
        at: v.createdAt.toISOString(),
        path: v.path,
        locale: v.locale as Locale,
        device: v.device as SiteDevice,
        seconds: Math.round(v.durationMs / 1000),
        scrollPct: v.scrollPct,
        referrerHost: v.referrerHost,
      })),
    };
  }

  /** Click points, scroll reach and most-clicked targets of one page, language and device. */
  async heatmap(q: SiteHeatmapQuery): Promise<SiteHeatmapDto> {
    const since = this.since(q.days);
    const viewWhere = { path: q.path, locale: q.locale, device: q.device, createdAt: { gte: since } };
    const [stats, reach, points, targets] = await Promise.all([
      this.prisma.$queryRaw<{ views: bigint; med: number | null }[]>`
        SELECT COUNT(*) AS "views", percentile_cont(0.5) WITHIN GROUP (ORDER BY "durationMs") FILTER (WHERE "durationMs" > 0) AS "med"
        FROM "SitePageView" WHERE "path" = ${q.path} AND "locale" = ${q.locale}::"Locale" AND "device" = ${q.device}::"SiteDevice" AND "createdAt" >= ${since}`,
      // Only views whose end was reported (time > 0): a view still open says nothing about scrolling.
      this.prisma.sitePageView.findMany({ where: { ...viewWhere, durationMs: { gt: 0 } }, select: { scrollPct: true }, take: 20_000 }),
      this.prisma.sitePageClick.findMany({
        where: viewWhere,
        orderBy: { createdAt: 'desc' },
        take: 5000,
        select: { x: true, y: true, pageHeight: true },
      }),
      this.prisma.sitePageClick.groupBy({
        by: ['label', 'tag'],
        where: { ...viewWhere, label: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { label: 'desc' } },
        take: 20,
      }),
    ]);
    const heights = points.map((p) => p.pageHeight).sort((a, b) => a - b);
    const scrollReach = Array.from({ length: 11 }, (_, i) =>
      reach.length ? Math.round((reach.filter((r) => r.scrollPct >= i * 10).length * 100) / reach.length) : 0,
    );
    return {
      path: q.path,
      locale: q.locale,
      device: q.device,
      days: q.days,
      views: n(stats[0]?.views),
      clicks: points.length,
      medianSeconds: Math.round(Number(stats[0]?.med ?? 0) / 1000),
      scrollReach,
      points: points.map((p) => ({ x: p.x, y: p.y })),
      pageHeight: heights.length ? heights[Math.floor(heights.length / 2)]! : 0,
      topTargets: targets.map((t) => ({ label: t.label ?? '', tag: t.tag, clicks: t._count._all })),
    };
  }
}
