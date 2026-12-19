import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, createUser } from './helpers';

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start: '00:00', end: '24:00' }));

/**
 * Speakers asking to offer consultations from their own page: the speakers team approves or denies
 * (in-app notices, no email); an approved expert shows or hides themselves and makes their own
 * promo codes, for their calls only.
 */
describe('consultant applications (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let speakersTeam: { id: string; cookie: string };
  let finance: { id: string; cookie: string };
  let speaker: { id: string; cookie: string; instructorId: string; slug: string };
  const http = () => request(app.getHttpServer());

  const expertSettings = (over: Record<string, unknown> = {}) => ({
    price30Egp: 500,
    price60Egp: null,
    meetingUrl: 'https://meet.google.com/abc-defg-hij',
    timezone: 'UTC',
    minNoticeHours: 3,
    horizonDays: 7,
    availability: ALL_WEEK,
    ...over,
  });
  const code = (over: Record<string, unknown> = {}) => ({ code: `SPK${Date.now() % 100000}`, discountType: 'PERCENT', value: 20, maxUses: null, startsAt: null, endsAt: null, active: true, note: null, ...over });
  const listedSlugs = async () => ((await http().get('/api/consultations/experts').expect(200)).body as { slug: string }[]).map((e) => e.slug);

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    speakersTeam = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['SPEAKERS'], prefix: 'capp-spk-team' });
    finance = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['FINANCE'], prefix: 'capp-fin' });
    const u = await createUser(app, prisma, { role: 'SPEAKER', prefix: 'capp-speaker' });
    const slug = `capp-speaker-${Date.now()}`;
    const i = await prisma.instructor.create({ data: { slug, name: 'Nour Speaker', titleEn: 'ML Engineer', bioEn: 'Ships models.', userId: u.id } });
    speaker = { ...u, instructorId: i.id, slug };
  });

  afterAll(async () => {
    await app.close();
  });

  it('only speakers may ask; the request waits for the speakers team, who is told in the app', async () => {
    const student = await createUser(app, prisma, { prefix: 'capp-student' });
    expect((await http().get('/api/consultations/expert/application').set('Cookie', student.cookie).expect(200)).body).toEqual({ eligible: false, application: null });
    expect((await http().post('/api/consultations/expert/application').set('Cookie', student.cookie).send({ message: 'I would love to help people with MLOps careers.' }).expect(403)).body.code).toBe('NOT_A_SPEAKER');

    expect((await http().get('/api/consultations/expert/application').set('Cookie', speaker.cookie).expect(200)).body).toEqual({ eligible: true, application: null });
    await http().get('/api/consultations/expert').set('Cookie', speaker.cookie).expect(404);
    await http().post('/api/consultations/expert/application').set('Cookie', speaker.cookie).send({ message: 'too short' }).expect(400);
    const res = await http().post('/api/consultations/expert/application').set('Cookie', speaker.cookie).send({ message: 'Ten years building ML platforms; I can help with MLOps careers.' }).expect(201);
    expect(res.body).toMatchObject({ eligible: true, application: { status: 'PENDING', decisionNote: null } });
    expect((await http().post('/api/consultations/expert/application').set('Cookie', speaker.cookie).send({ message: 'Asking again while the first one waits.' }).expect(409)).body.code).toBe('ALREADY_APPLIED');
    expect(await prisma.notification.count({ where: { userId: speakersTeam.id, type: 'admin.consultant_application' } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: finance.id, type: 'admin.consultant_application' } })).toBe(0);

    // While waiting they can set up their page, but not show themselves or make codes.
    const overview = (await http().get('/api/consultations/expert').set('Cookie', speaker.cookie).expect(200)).body;
    expect(overview).toMatchObject({ application: { status: 'PENDING' }, settings: { enabled: false } });
    await http().put('/api/consultations/expert/settings').set('Cookie', speaker.cookie).send(expertSettings()).expect(200);
    expect((await http().put('/api/consultations/expert/listing').set('Cookie', speaker.cookie).send({ enabled: true }).expect(403)).body.code).toBe('CONSULTANT_NOT_APPROVED');
    await http().get('/api/consultations/expert/coupons').set('Cookie', speaker.cookie).expect(403);
    expect(await listedSlugs()).not.toContain(speaker.slug);

    // The speakers team sees the request with its message.
    const rows = (await http().get('/api/admin/consultations/experts').set('Cookie', speakersTeam.cookie).expect(200)).body as { instructorId: string; application: { status: string; message: string } | null }[];
    expect(rows.find((r) => r.instructorId === speaker.instructorId)?.application).toMatchObject({ status: 'PENDING', message: 'Ten years building ML platforms; I can help with MLOps careers.' });
  });

  it('a denial needs a reason the speaker sees; they may ask again and be approved', async () => {
    const decide = (body: Record<string, unknown>, cookie = speakersTeam.cookie) => http().post(`/api/admin/consultations/experts/${speaker.instructorId}/decision`).set('Cookie', cookie).send(body);
    await decide({ decision: 'DENY' }).expect(400);
    await decide({ decision: 'APPROVE' }, finance.cookie).expect(403);
    expect((await decide({ decision: 'DENY', note: 'Please add your LinkedIn first' }).expect(200)).body).toMatchObject({ status: 'DENIED', decisionNote: 'Please add your LinkedIn first' });
    const denied = await prisma.notification.findFirstOrThrow({ where: { userId: speaker.id, type: 'consultant.denied' } });
    expect(denied.bodyEn).toContain('Please add your LinkedIn first');
    expect(await prisma.outboundEmail.count({ where: { userId: speaker.id } })).toBe(0);

    await http().post('/api/consultations/expert/application').set('Cookie', speaker.cookie).send({ message: 'LinkedIn added; ten years of MLOps.' }).expect(201);
    expect((await decide({ decision: 'APPROVE' }).expect(200)).body).toMatchObject({ status: 'APPROVED', decisionNote: null });
    await decide({ decision: 'APPROVE' }).expect(409);
    expect(await prisma.notification.count({ where: { userId: speaker.id, type: 'consultant.approved' } })).toBe(1);
  });

  it('an approved expert shows and hides themselves (with a price and a link)', async () => {
    await http().put('/api/consultations/expert/settings').set('Cookie', speaker.cookie).send(expertSettings({ price30Egp: null })).expect(200);
    expect((await http().put('/api/consultations/expert/listing').set('Cookie', speaker.cookie).send({ enabled: true }).expect(400)).body.code).toBe('LISTING_NEEDS_PRICE');
    await http().put('/api/consultations/expert/settings').set('Cookie', speaker.cookie).send(expertSettings({ meetingUrl: '' })).expect(200);
    expect((await http().put('/api/consultations/expert/listing').set('Cookie', speaker.cookie).send({ enabled: true }).expect(400)).body.code).toBe('LINK_OR_GOOGLE_NEEDED');
    await http().put('/api/consultations/expert/settings').set('Cookie', speaker.cookie).send(expertSettings()).expect(200);
    expect((await http().put('/api/consultations/expert/listing').set('Cookie', speaker.cookie).send({ enabled: true }).expect(200)).body).toMatchObject({ enabled: true });
    expect(await listedSlugs()).toContain(speaker.slug);
    await http().put('/api/consultations/expert/listing').set('Cookie', speaker.cookie).send({ enabled: false }).expect(200);
    expect(await listedSlugs()).not.toContain(speaker.slug);
  });

  it('an approved expert makes promo codes for their own calls only', async () => {
    await http().put('/api/consultations/expert/listing').set('Cookie', speaker.cookie).send({ enabled: true }).expect(200);
    const mine = (await http().post('/api/consultations/expert/coupons').set('Cookie', speaker.cookie).send(code({ code: 'NOURCAREER' })).expect(201)).body;
    expect(mine).toMatchObject({ code: 'NOURCAREER', instructorId: speaker.instructorId, createdByExpert: true, used: 0 });
    // Works at their payment step, not at another expert's.
    expect((await http().post(`/api/consultations/experts/${speaker.slug}/quote`).set('Cookie', finance.cookie).send({ code: 'nourcareer', durationMin: 30 }).expect(200)).body).toMatchObject({ discountEgp: 100, totalEgp: 400 });

    // Codes for every expert, or for another expert, stay with the admins: not listed, not editable.
    const otherUser = await createUser(app, prisma, { role: 'SPEAKER', prefix: 'capp-other' });
    const other = await prisma.instructor.create({ data: { slug: `capp-other-${Date.now()}`, name: 'Other', titleEn: 'x', bioEn: 'x', userId: otherUser.id } });
    await prisma.consultantProfile.create({ data: { instructorId: other.id } });
    const theirs = (await http().post('/api/admin/consultations/coupons').set('Cookie', finance.cookie).send(code({ code: 'OTHERONLY', instructorId: other.id })).expect(201)).body;
    const everyone = (await http().post('/api/admin/consultations/coupons').set('Cookie', finance.cookie).send(code({ code: 'EVERYONE10', instructorId: null })).expect(201)).body;
    const list = (await http().get('/api/consultations/expert/coupons').set('Cookie', speaker.cookie).expect(200)).body as { code: string }[];
    expect(list.map((c) => c.code)).toEqual(['NOURCAREER']);
    await http().put(`/api/consultations/expert/coupons/${theirs.id}`).set('Cookie', speaker.cookie).send(code({ code: 'OTHERONLY', value: 90 })).expect(404);
    await http().delete(`/api/consultations/expert/coupons/${everyone.id}`).set('Cookie', speaker.cookie).expect(404);
    // Taken codes are refused; an edit keeps it theirs; the admins see who made it.
    expect((await http().post('/api/consultations/expert/coupons').set('Cookie', speaker.cookie).send(code({ code: 'EVERYONE10' })).expect(409)).body.code).toBe('COUPON_CODE_TAKEN');
    expect((await http().put(`/api/consultations/expert/coupons/${mine.id}`).set('Cookie', speaker.cookie).send(code({ code: 'NOURCAREER', value: 30, active: false })).expect(200)).body).toMatchObject({ value: 30, active: false, state: 'OFF' });
    const adminList = (await http().get('/api/admin/consultations/coupons').set('Cookie', finance.cookie).expect(200)).body as { code: string; createdByExpert: boolean; expertName: string | null }[];
    expect(adminList.find((c) => c.code === 'NOURCAREER')).toMatchObject({ createdByExpert: true, expertName: 'Nour Speaker' });
    await http().delete(`/api/consultations/expert/coupons/${mine.id}`).set('Cookie', speaker.cookie).expect(204);
    expect((await http().get('/api/consultations/expert/coupons').set('Cookie', speaker.cookie).expect(200)).body).toEqual([]);
  });

  it('denying an approved expert takes them off the page and stops their tools', async () => {
    expect(await listedSlugs()).toContain(speaker.slug);
    await http().post(`/api/admin/consultations/experts/${speaker.instructorId}/decision`).set('Cookie', speakersTeam.cookie).send({ decision: 'DENY', note: 'Paused for now' }).expect(200);
    expect(await listedSlugs()).not.toContain(speaker.slug);
    await http().put('/api/consultations/expert/listing').set('Cookie', speaker.cookie).send({ enabled: true }).expect(403);
    // Admins setting someone up and listing them approves them.
    await http()
      .put(`/api/admin/consultations/experts/${speaker.instructorId}`)
      .set('Cookie', speakersTeam.cookie)
      .send({ ...expertSettings(), enabled: true })
      .expect(200);
    expect((await http().get('/api/consultations/expert').set('Cookie', speaker.cookie).expect(200)).body.application).toMatchObject({ status: 'APPROVED' });
  });
});
