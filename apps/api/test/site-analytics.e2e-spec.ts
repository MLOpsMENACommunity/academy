import type { NestExpressApplication } from '@nestjs/platform-express';
import type { SiteAnalyticsOverviewDto, SiteCourseFunnelDto, SiteHeatmapDto, SiteJourneyDto, SitePersonDto } from '@academy/shared';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { AccountService } from '../src/users/account.service';
import { SiteAnalyticsService } from '../src/site-analytics/site-analytics.service';
import { createCourse, createTestApp, createUser } from './helpers';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15';

/** Admin → Analytics: first-party page views, clicks, the course funnel to payment, one analytics account. */
describe('site analytics (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let course: { id: string; slug: string };
  let analyst: { id: string; cookie: string };
  let superAdmin: { id: string; cookie: string };
  let student: { id: string; email: string; cookie: string };
  const http = () => request(app.getHttpServer());
  const collect = (body: object, cookie?: string) => {
    const r = http().post('/api/analytics/collect').set('User-Agent', UA).set('cf-ipcountry', 'EG');
    return (cookie ? r.set('Cookie', cookie) : r).send(body);
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    course = await createCourse(prisma, { type: 'PAID', price: 1500 });
    // Only one ANALYTICS account may exist: earlier runs on the same database leave one behind.
    await prisma.user.updateMany({ where: { adminPermissions: { has: 'ANALYTICS' } }, data: { role: 'STUDENT', adminPermissions: [] } });
    analyst = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['ANALYTICS'], prefix: 'analyst' });
    superAdmin = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['SUPER'], prefix: 'analytics-super' });
    student = await createUser(app, prisma, { prefix: 'analytics-student' });
  });
  afterAll(async () => {
    await app.close();
  });

  it('records views, their end and clicks; drops untracked pages, ids and query strings', async () => {
    const visitorId = randomUUID();
    const view = randomUUID();
    const hidden = randomUUID();
    await collect(
      {
        visitorId,
        sessionId: randomUUID(),
        views: [
          { id: view, path: `/en/courses/${course.slug}?ref=secret`, viewportWidth: 1440, referrerHost: 'www.linkedin.com', utmSource: 'linkedin' },
          { id: hidden, path: '/en/admin/payments', viewportWidth: 1440 },
        ],
      },
      student.cookie,
    ).expect(204);
    await collect({
      visitorId,
      sessionId: randomUUID(),
      ends: [{ id: view, scrollPct: 80, durationMs: 42_000 }],
      clicks: [{ viewId: view, x: 500, y: 640, pageHeight: 3000, label: 'Enrol now', tag: 'a' }],
    }).expect(204);

    const row = await prisma.sitePageView.findUniqueOrThrow({ where: { id: view } });
    expect(row).toMatchObject({ path: `/courses/${course.slug}`, locale: 'en', device: 'DESKTOP', userId: student.id, scrollPct: 80, durationMs: 42_000, country: 'EG' });
    expect(await prisma.sitePageView.findUnique({ where: { id: hidden } })).toBeNull();
    expect(await prisma.sitePageClick.count({ where: { viewId: view, label: 'Enrol now' } })).toBe(1);

    // Someone else's browser can't change this view or click on it; a smaller late report is ignored.
    await collect({ visitorId: randomUUID(), sessionId: randomUUID(), ends: [{ id: view, scrollPct: 100, durationMs: 1 }], clicks: [{ viewId: view, x: 1, y: 1, pageHeight: 1, tag: 'a' }] }).expect(204);
    await collect({ visitorId, sessionId: randomUUID(), ends: [{ id: view, scrollPct: 10, durationMs: 5 }] }).expect(204);
    expect(await prisma.sitePageView.findUniqueOrThrow({ where: { id: view } })).toMatchObject({ scrollPct: 80, durationMs: 42_000 });
    expect(await prisma.sitePageClick.count({ where: { viewId: view } })).toBe(1);
  });

  it('keeps click text off personal pages, and ignores bots and staff', async () => {
    const visitorId = randomUUID();
    const view = randomUUID();
    await collect({ visitorId, sessionId: randomUUID(), views: [{ id: view, path: '/ar/profile', viewportWidth: 390 }] }, student.cookie).expect(204);
    await collect({ visitorId, sessionId: randomUUID(), clicks: [{ viewId: view, x: 100, y: 100, pageHeight: 900, label: 'Private text', tag: 'button' }] }).expect(204);
    const click = await prisma.sitePageClick.findFirstOrThrow({ where: { viewId: view } });
    expect(click).toMatchObject({ label: null, device: 'MOBILE', locale: 'ar' });

    const bot = randomUUID();
    await http().post('/api/analytics/collect').set('User-Agent', 'Googlebot/2.1').send({ visitorId, sessionId: randomUUID(), views: [{ id: bot, path: '/en', viewportWidth: 1200 }] }).expect(204);
    const staff = randomUUID();
    await collect({ visitorId, sessionId: randomUUID(), views: [{ id: staff, path: '/en', viewportWidth: 1200 }] }, superAdmin.cookie).expect(204);
    expect(await prisma.sitePageView.count({ where: { id: { in: [bot, staff] } } })).toBe(0);
  });

  it('only the ANALYTICS account opens the dashboard: not super admins, not students', async () => {
    for (const path of ['overview', 'courses', 'people', `people/${student.id}`, `heatmap?path=/courses/${course.slug}`]) {
      await http().get(`/api/admin/analytics/${path}`).set('Cookie', superAdmin.cookie).expect(403);
      await http().get(`/api/admin/analytics/${path}`).set('Cookie', student.cookie).expect(403);
      await http().get(`/api/admin/analytics/${path}`).expect(401);
      await http().get(`/api/admin/analytics/${path}`).set('Cookie', analyst.cookie).expect(200);
    }
  });

  it('shows the funnel to payment and who stopped at the payment page', async () => {
    // The student reached the payment step (the browser reports it) and hasn't paid.
    await http().post('/api/funnel/events').set('Cookie', student.cookie).send({ courseSlug: course.slug, event: 'PAYMENT_PAGE_VIEW' }).expect(204);
    // Anonymous reports of the payment step are ignored.
    await http().post('/api/funnel/events').send({ courseSlug: course.slug, event: 'PAYMENT_PAGE_VIEW', anonymousId: 'anon-1234' }).expect(204);
    expect(await prisma.funnelEventLog.count({ where: { courseId: course.id, event: 'PAYMENT_PAGE_VIEW' } })).toBe(1);

    const overview = (await http().get('/api/admin/analytics/overview?days=7').set('Cookie', analyst.cookie).expect(200)).body as SiteAnalyticsOverviewDto;
    expect(overview.daily).toHaveLength(7);
    expect(overview.totals.pageViews).toBeGreaterThanOrEqual(2);
    const step = (s: string) => overview.funnel.find((f) => f.step === s)?.people ?? 0;
    expect(step('paidCoursePage')).toBeGreaterThanOrEqual(1);
    expect(step('paymentPage')).toBeGreaterThanOrEqual(1);
    expect(overview.referrers.some((r) => r.key === 'www.linkedin.com')).toBe(true);

    const courses = (await http().get('/api/admin/analytics/courses?days=7').set('Cookie', analyst.cookie).expect(200)).body as SiteCourseFunnelDto[];
    expect(courses.find((c) => c.courseId === course.id)).toMatchObject({ type: 'PAID', pageViews: 1, signedInViewers: 1, paymentPage: 1, enrolled: 0 });

    const stuck = (await http().get(`/api/admin/analytics/people?courseId=${course.id}`).set('Cookie', analyst.cookie).expect(200)).body as SitePersonDto[];
    expect(stuck.map((p) => p.userId)).toEqual([student.id]);
    expect(stuck[0]!.stuckAtPayment).toEqual(['Test course']);

    const journey = (await http().get(`/api/admin/analytics/people/${student.id}`).set('Cookie', analyst.cookie).expect(200)).body as SiteJourneyDto;
    expect(journey.views.map((v) => v.path)).toContain(`/courses/${course.slug}`);

    // Once they send a payment they leave the list.
    await prisma.funnelEventLog.create({ data: { courseId: course.id, event: 'PAYMENT_SUBMITTED', userId: student.id } });
    const after = (await http().get(`/api/admin/analytics/people?courseId=${course.id}`).set('Cookie', analyst.cookie).expect(200)).body as SitePersonDto[];
    expect(after).toEqual([]);
  });

  it('returns the heatmap of a page', async () => {
    const res = (await http().get(`/api/admin/analytics/heatmap?path=/courses/${course.slug}&locale=en&device=DESKTOP&days=7`).set('Cookie', analyst.cookie).expect(200)).body as SiteHeatmapDto;
    expect(res).toMatchObject({ views: 1, clicks: 1, points: [{ x: 500, y: 640 }], pageHeight: 3000, medianSeconds: 42 });
    expect(res.scrollReach[8]).toBe(100);
    expect(res.scrollReach[9]).toBe(0);
    expect(res.topTargets).toEqual([{ label: 'Enrol now', tag: 'a', clicks: 1 }]);
  });

  it('lets only one account have site analytics', async () => {
    const res = await http().put(`/api/admin/team/${superAdmin.id}`).set('Cookie', superAdmin.cookie).send({ permissions: ['SUPER', 'ANALYTICS'] }).expect(409);
    expect(res.body.code).toBe('ANALYTICS_TAKEN');
    // Taken from the analyst, it can be given to someone else.
    await http().put(`/api/admin/team/${analyst.id}`).set('Cookie', superAdmin.cookie).send({ permissions: ['CONTENT'] }).expect(200);
    await http().put(`/api/admin/team/${superAdmin.id}`).set('Cookie', superAdmin.cookie).send({ permissions: ['SUPER', 'ANALYTICS'] }).expect(200);
    await http().put(`/api/admin/team/${superAdmin.id}`).set('Cookie', superAdmin.cookie).send({ permissions: ['SUPER'] }).expect(200);
  });

  it('puts page views in "download my data" and deletes them with the account', async () => {
    const data = (await http().get('/api/me/export').set('Cookie', student.cookie).expect(200)).body as { pagesViewed: { path: string }[] };
    expect(data.pagesViewed.map((v) => v.path)).toContain(`/courses/${course.slug}`);
    await app.get(AccountService).deleteByAdmin(student.id, student.email, superAdmin.id);
    expect(await prisma.sitePageView.count({ where: { userId: student.id } })).toBe(0);
  });

  it('deletes raw events after the retention period', async () => {
    const old = randomUUID();
    await prisma.sitePageView.create({
      data: { id: old, visitorId: 'old-visitor', sessionId: 'old-session', path: '/', locale: 'en', device: 'DESKTOP', viewportWidth: 1200, createdAt: new Date(Date.now() - 200 * 86_400_000) },
    });
    expect(await app.get(SiteAnalyticsService).purgeOld()).toBeGreaterThanOrEqual(1);
    expect(await prisma.sitePageView.findUnique({ where: { id: old } })).toBeNull();
  });
});
