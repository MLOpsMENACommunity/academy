import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { addDays, localIsoDate, STUDY_PLAN_CALENDAR_HOUR, STUDY_PLAN_CALENDAR_WEEKS, zonedTime, type CalendarFeedDto, type Locale } from '@academy/shared';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { sha256 } from '../common/crypto';
import { PublicRevalidator } from '../common/revalidate';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { buildIcs, type IcsEvent } from '../learn/ics';
import { liveEventIcsEvent } from '../events/event-calendar';
import { courseSessionEvent } from '../learn/session-event';
import { PrismaService } from '../prisma/prisma.service';
import { loadStudyItems, planTimezone, scheduleOf } from '../study-plan/study-items';

/** 32 bytes of HMAC-SHA256 in base64url. */
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const isFeedToken = (token: string): boolean => TOKEN_RE.test(token);
const FEED_NAME = 'MLOps MENA Academy';
/** Writing lastFetchedAt on every poll is pointless; once an hour is enough to show "last synced". */
const TOUCH_EVERY_MS = 60 * 60_000;
/**
 * How often calendar apps should poll. Apple and Outlook honour it (Google polls on
 * its own schedule). Every poll wakes the API container and the database, so this
 * stays at hours, not minutes; reminder emails cover last-minute changes.
 */
const REFRESH_INTERVAL = 'PT6H';

export interface FeedOwner {
  id: string;
  locale: Locale;
}

/**
 * Private calendar subscription feeds ("webcal" links for Google, Apple and
 * Outlook Calendar). Calendar apps poll the feed without cookies, so the URL
 * itself is the credential:
 *
 * - The token is HMAC-SHA256(server key, `${userId}:${version}`): 256 bits,
 *   unguessable, and re-derivable, so the student can see and copy their link
 *   again at any time. Resetting the link bumps `version`.
 * - Only SHA-256(token) is stored, to find the feed from a request. A database
 *   dump alone never yields working links.
 * - Every request is also checked against the HMAC under the current key, so
 *   rotating the key revokes every existing link at once.
 * - The feed never contains live (Meet/YouTube) links, recordings or
 *   materials: only titles, times and a link to the course page.
 */
@Injectable()
export class CalendarFeedService {
  private readonly logger = new Logger(CalendarFeedService.name);
  private readonly key: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    private readonly revalidator: PublicRevalidator,
  ) {
    // A subkey for this one purpose: the JWT secret itself never signs feed tokens.
    // Rotating JWT_ACCESS_SECRET revokes every calendar link immediately (render()
    // checks the HMAC); students get a new link the next time they open the menu.
    this.key = createHmac('sha256', env.JWT_ACCESS_SECRET).update('academy:calendar-feed:v1').digest();
  }

  private token(userId: string, version: number): string {
    return createHmac('sha256', this.key).update(`${userId}:${version}`).digest('base64url');
  }

  /** Constant-time check that the token is the one the current key issues for this feed. */
  private matches(token: string, userId: string, version: number): boolean {
    const expected = Buffer.from(this.token(userId, version));
    const given = Buffer.from(token);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }

  /** Public URL: the Worker (and the dev proxy) route `${WEB_URL}/api/*` to the API. */
  private url(token: string): string {
    return `${this.env.WEB_URL}/api/calendar/${token}.ics`;
  }

  async status(userId: string): Promise<CalendarFeedDto> {
    const feed = await this.prisma.calendarFeed.findUnique({ where: { userId } });
    if (!feed) return { exists: false, url: null, createdAt: null, lastFetchedAt: null };
    const token = this.token(userId, feed.version);
    const tokenHash = sha256(token);
    // After a server key rotation the old link is dead (render() rejects it): issue the new one.
    if (tokenHash !== feed.tokenHash) await this.prisma.calendarFeed.update({ where: { userId }, data: { tokenHash } });
    return {
      exists: true,
      url: this.url(token),
      createdAt: feed.createdAt.toISOString(),
      lastFetchedAt: feed.lastFetchedAt?.toISOString() ?? null,
    };
  }

  /** Creates the link if there is none; with `rotate`, replaces it (the old URL stops working). */
  async create(userId: string, rotate: boolean): Promise<CalendarFeedDto> {
    const existing = await this.prisma.calendarFeed.findUnique({ where: { userId } });
    if (existing && !rotate) return this.status(userId);
    const version = existing ? existing.version + 1 : 1;
    const tokenHash = sha256(this.token(userId, version));
    await this.prisma.calendarFeed.upsert({
      where: { userId },
      create: { userId, version, tokenHash },
      // Without `rotate` this only runs when a concurrent first create won the race: keep its row.
      update: rotate ? { version, tokenHash, rotatedAt: new Date(), lastFetchedAt: null } : {},
    });
    // The edge keeps a copy of each feed (deploy/cloudflare/src/edge-cache.ts): revalidating the
    // site purges it, so the old URL stops working everywhere within seconds, not after FEED_TTL.
    if (existing && rotate) this.revalidator.changed();
    return this.status(userId);
  }

  /** The feed body for a token, or 404 for an unknown, reset or deleted-account token. */
  async render(token: string, now = new Date()): Promise<string> {
    if (!isFeedToken(token)) throw new NotFoundException('Calendar not found');
    const feed = await this.prisma.calendarFeed.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: { select: { id: true, locale: true, deletedAt: true } } },
    });
    if (!feed || feed.user.deletedAt || !this.matches(token, feed.userId, feed.version)) {
      throw new NotFoundException('Calendar not found');
    }
    if (!feed.lastFetchedAt || now.getTime() - feed.lastFetchedAt.getTime() > TOUCH_EVERY_MS) {
      await this.prisma.calendarFeed
        .update({ where: { id: feed.id }, data: { lastFetchedAt: now } })
        .catch((err: unknown) => this.logger.warn(`Could not record a calendar fetch: ${(err as Error).message}`));
    }
    const owner: FeedOwner = { id: feed.user.id, locale: feed.user.locale };
    const description =
      owner.locale === 'ar'
        ? 'جلسات دوراتك والجلسات المباشرة في أكاديمية MLOps MENA. هذا الرابط خاص بك، فلا تشاركه.'
        : owner.locale === 'fr' ? 'Les sessions de vos cours et les sessions en direct de MLOps MENA Academy. Ce lien vous est personnel ; merci de ne pas le partager.' : 'Your MLOps MENA Academy course sessions and live sessions. This link is private to you; please do not share it.';
    return buildIcs(FEED_NAME, await this.collectEvents(owner, now), now, { refreshInterval: REFRESH_INTERVAL, description });
  }

  /**
   * Every event in a student's feed. Each source returns its own events, with
   * UIDs that can't collide (course sessions use the session id, live sessions
   * `event-<id>`, study blocks `study-<plan>-<date>`), and they are merged here. Add new kinds
   * of events as sources.
   */
  async collectEvents(owner: FeedOwner, now = new Date()): Promise<IcsEvent[]> {
    const sources: Array<(o: FeedOwner) => Promise<IcsEvent[]>> = [
      (o) => this.courseSessionEvents(o),
      (o) => this.liveSessionEvents(o),
      (o) => this.studyPlanEvents(o, now),
    ];
    const events = (await Promise.all(sources.map((source) => source(owner)))).flat();
    return events.sort((a, b) => a.start.getTime() - b.start.getTime());
  }

  /**
   * Sessions of every running course the student is enrolled in. A session that
   * is deleted, or a course that is archived or unpublished, drops out of the
   * feed, and calendar apps remove the event on their next refresh.
   */
  private async courseSessionEvents(owner: FeedOwner): Promise<IcsEvent[]> {
    const sessions = await this.prisma.courseSession.findMany({
      where: { course: { status: { in: ['OPEN', 'CLOSED'] }, enrollments: { some: { userId: owner.id } } } },
      // An explicit select keeps liveUrl, recordings and materials out by construction.
      select: {
        id: true,
        order: true,
        titleEn: true,
        titleAr: true,
        startsAt: true,
        durationMin: true,
        updatedAt: true,
        course: { select: { slug: true, titleEn: true, titleAr: true } },
      },
      orderBy: { startsAt: 'asc' },
    });
    return sessions.map((s) => courseSessionEvent(s, s.course, owner.locale, this.env.WEB_URL));
  }

  /**
   * Live sessions the student registered for. Published ones appear as normal;
   * cancelled ones stay with STATUS:CANCELLED so calendars show them called off.
   * Unregistering, or an admin deleting a draft, drops the event from the feed.
   */
  private async liveSessionEvents(owner: FeedOwner): Promise<IcsEvent[]> {
    const registrations = await this.prisma.eventRegistration.findMany({
      where: { userId: owner.id, event: { status: { in: ['PUBLISHED', 'CANCELLED'] } } },
      // An explicit select keeps liveUrl out by construction.
      select: {
        event: {
          select: { id: true, slug: true, status: true, titleEn: true, titleAr: true, startsAt: true, durationMin: true, updatedAt: true },
        },
      },
    });
    return registrations.map((r) => liveEventIcsEvent(r.event, owner.locale, this.env.WEB_URL));
  }

  /**
   * Study blocks from the student's study plans (self-paced courses they are enrolled in), for
   * the next STUDY_PLAN_CALENDAR_WEEKS weeks: one event per study day, "Study: {course} — {first
   * item}", at the reminder hour (STUDY_PLAN_CALENDAR_HOUR without one) in the student's time
   * zone, minutesPerDay long. The schedule is recomputed on every render, so finished items drop
   * out and the days move with the student's progress.
   */
  private async studyPlanEvents(owner: FeedOwner, now: Date): Promise<IcsEvent[]> {
    const plans = await this.prisma.studyPlan.findMany({
      where: { userId: owner.id, course: { selfPaced: true, status: { in: ['OPEN', 'CLOSED'] }, enrollments: { some: { userId: owner.id } } } },
      select: {
        id: true,
        courseId: true,
        weekdays: true,
        minutesPerDay: true,
        startDate: true,
        reminderHour: true,
        updatedAt: true,
        course: { select: { slug: true, titleEn: true, titleAr: true } },
        user: { select: { profile: { select: { timezone: true } } } },
      },
    });
    const ar = owner.locale === 'ar';
    const fr = owner.locale === 'fr';
    const events: IcsEvent[] = [];
    for (const p of plans) {
      const timezone = planTimezone(p.user.profile?.timezone);
      const today = localIsoDate(now, timezone);
      const until = addDays(today, STUDY_PLAN_CALENDAR_WEEKS * 7);
      const { byUser, titles } = await loadStudyItems(this.prisma, p.courseId, [owner.id]);
      const { schedule } = scheduleOf(p, byUser.get(owner.id) ?? [], today);
      const courseTitle = ar ? p.course.titleAr || p.course.titleEn : p.course.titleEn;
      const url = `${this.env.WEB_URL}/${owner.locale}/learn/${p.course.slug}#study-plan`;
      for (const day of schedule.days) {
        if (day.date >= until) break;
        const [year, month, d] = day.date.split('-').map(Number) as [number, number, number];
        const hour = p.reminderHour ?? STUDY_PLAN_CALENDAR_HOUR;
        const start = zonedTime({ year, month, day: d }, hour * 60, timezone) ?? zonedTime({ year, month, day: d }, hour * 60 + 60, timezone);
        if (!start) continue;
        const first = titles.get(day.items[0]!.id);
        const firstTitle = (ar ? first?.titleAr : first?.titleEn) ?? '';
        const list = day.items.map((i) => `- ${(ar ? titles.get(i.id)?.titleAr : titles.get(i.id)?.titleEn) ?? ''} (${i.minutes} ${ar ? 'دقيقة' : fr ? 'min' : 'min'})`).join('\n');
        events.push({
          uid: `study-${p.id}-${day.date}`,
          title: ar ? `دراسة: ${courseTitle} — ${firstTitle}` : fr ? `Étude : ${courseTitle} — ${firstTitle}` : `Study: ${courseTitle} — ${firstTitle}`,
          description: ar ? `خطة الدراسة لهذا اليوم:\n${list}\n\n${url}` : fr ? `Votre plan d’étude pour ce jour :\n${list}\n\n${url}` : `Your study plan for this day:\n${list}\n\n${url}`,
          url,
          start,
          durationMin: p.minutesPerDay,
          updatedAt: p.updatedAt,
        });
      }
    }
    return events;
  }
}
