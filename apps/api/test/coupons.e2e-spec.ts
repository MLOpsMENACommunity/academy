import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ApplicationWorkflow } from '../src/applications/workflow.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createCourse, createTestApp, createUser } from './helpers';

describe('course coupons (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  let admin: { cookie: string };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    admin = await createUser(app, prisma, { role: 'ADMIN', prefix: 'admin' });
  });
  afterAll(async () => {
    await app.close();
  });

  /** A paid course and an accepted application waiting for payment. */
  async function awaitingPayment(course?: Awaited<ReturnType<typeof createCourse>>) {
    course ??= await createCourse(prisma, { type: 'PAID', price: 5000 });
    const student = await createUser(app, prisma);
    const res = await http()
      .post('/api/applications')
      .set('Cookie', student.cookie)
      .send({ courseSlug: course.slug, answers: { [course.questionId]: true } })
      .expect(201);
    await http().post(`/api/admin/applications/${res.body.id}/transition`).set('Cookie', admin.cookie).send({ event: 'ACCEPT' }).expect(200);
    return { course, student, applicationId: res.body.id as string };
  }

  const createCoupon = (courseId: string, body: Record<string, unknown>) =>
    http().post(`/api/admin/courses/${courseId}/coupons`).set('Cookie', admin.cookie).send({ discountType: 'PERCENT', value: 20, ...body });

  it('admins create, list, edit and delete coupons; codes are unique per course', async () => {
    const course = await createCourse(prisma, { type: 'PAID', price: 5000 });
    const created = await createCoupon(course.id, { code: 'cairo-uni', maxUses: 100, note: 'Cairo University' }).expect(201);
    expect(created.body).toMatchObject({ code: 'CAIRO-UNI', discountType: 'PERCENT', value: 20, maxUses: 100, used: 0, state: 'ACTIVE' });
    await createCoupon(course.id, { code: 'CAIRO-UNI' }).expect(409);
    await createCoupon(course.id, { code: 'FULL', value: 100 }).expect(400);

    const edited = await http()
      .put(`/api/admin/courses/${course.id}/coupons/${created.body.id}`)
      .set('Cookie', admin.cookie)
      .send({ code: 'CAIRO-UNI', discountType: 'AMOUNT', value: 1500, active: false })
      .expect(200);
    expect(edited.body).toMatchObject({ discountType: 'AMOUNT', value: 1500, active: false, state: 'OFF' });

    const list = await http().get(`/api/admin/courses/${course.id}/coupons`).set('Cookie', admin.cookie).expect(200);
    expect(list.body).toHaveLength(1);
    await http().delete(`/api/admin/courses/${course.id}/coupons/${created.body.id}`).set('Cookie', admin.cookie).expect(204);
    expect(await prisma.coupon.count({ where: { courseId: course.id } })).toBe(0);
  });

  it('only FINANCE admins manage coupons', async () => {
    const course = await createCourse(prisma, { type: 'PAID', price: 5000 });
    const academic = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['ACADEMIC'], prefix: 'academic' });
    const finance = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['FINANCE'], prefix: 'finance' });
    const student = await createUser(app, prisma);
    await http().get(`/api/admin/courses/${course.id}/coupons`).set('Cookie', academic.cookie).expect(403);
    await http().get(`/api/admin/courses/${course.id}/coupons`).set('Cookie', student.cookie).expect(403);
    await http().get(`/api/admin/courses/${course.id}/coupons`).set('Cookie', finance.cookie).expect(200);
  });

  it('a student applies a code, the amount due drops, and the proof is checked against it', async () => {
    const { course, student, applicationId } = await awaitingPayment();
    await createCoupon(course.id, { code: 'STUDENT20' }).expect(201);

    const before = await http().get(`/api/me/applications/${applicationId}/payment-instructions`).set('Cookie', student.cookie).expect(200);
    expect(before.body).toMatchObject({ amount: 5000, listPrice: 5000, coupon: null, couponsAvailable: true });

    await http().post(`/api/me/applications/${applicationId}/coupon`).set('Cookie', student.cookie).send({ code: 'nope' }).expect(400)
      .expect((r) => expect(r.body.code).toBe('COUPON_NOT_FOUND'));
    const applied = await http().post(`/api/me/applications/${applicationId}/coupon`).set('Cookie', student.cookie).send({ code: ' student20 ' }).expect(200);
    expect(applied.body).toEqual({ code: 'STUDENT20', discount: 1000 });

    const after = await http().get(`/api/me/applications/${applicationId}/payment-instructions`).set('Cookie', student.cookie).expect(200);
    expect(after.body).toMatchObject({ amount: 4000, listPrice: 5000, coupon: { code: 'STUDENT20', discount: 1000 } });

    // Removing it brings the full price back.
    await http().delete(`/api/me/applications/${applicationId}/coupon`).set('Cookie', student.cookie).expect(204);
    const removed = await http().get(`/api/me/applications/${applicationId}/payment-instructions`).set('Cookie', student.cookie).expect(200);
    expect(removed.body).toMatchObject({ amount: 5000, coupon: null });
  });

  it('a code from another course is not valid here', async () => {
    const other = await createCourse(prisma, { type: 'PAID', price: 5000 });
    await createCoupon(other.id, { code: 'OTHERCOURSE' }).expect(201);
    const { student, applicationId } = await awaitingPayment();
    const res = await http().post(`/api/me/applications/${applicationId}/coupon`).set('Cookie', student.cookie).send({ code: 'OTHERCOURSE' }).expect(400);
    expect(res.body.code).toBe('COUPON_NOT_FOUND');
  });

  it('refuses a coupon that is off, not started, expired or used up', async () => {
    const course = await createCourse(prisma, { type: 'PAID', price: 5000 });
    const day = 86_400_000;
    await createCoupon(course.id, { code: 'OFF', active: false }).expect(201);
    await createCoupon(course.id, { code: 'LATER', startsAt: new Date(Date.now() + day).toISOString() }).expect(201);
    await createCoupon(course.id, { code: 'OLD', startsAt: new Date(Date.now() - 2 * day).toISOString(), endsAt: new Date(Date.now() - day).toISOString() }).expect(201);
    await createCoupon(course.id, { code: 'ONCE', maxUses: 1 }).expect(201);

    const first = await awaitingPayment(course);
    const second = await awaitingPayment(course);
    const tryCode = (who: typeof first, code: string) =>
      http().post(`/api/me/applications/${who.applicationId}/coupon`).set('Cookie', who.student.cookie).send({ code });

    expect((await tryCode(first, 'OFF').expect(400)).body.code).toBe('COUPON_OFF');
    expect((await tryCode(first, 'LATER').expect(400)).body.code).toBe('COUPON_NOT_STARTED');
    expect((await tryCode(first, 'OLD').expect(400)).body.code).toBe('COUPON_EXPIRED');
    await tryCode(first, 'ONCE').expect(200);
    // Applying it again to the same application doesn't count twice.
    await tryCode(first, 'ONCE').expect(200);
    expect((await tryCode(second, 'ONCE').expect(400)).body.code).toBe('COUPON_USED_UP');

    // A withdrawn application gives its use back.
    // (Students can't withdraw a paid application themselves; deleting the account withdraws it.)
    await app.get(ApplicationWorkflow).transition(first.applicationId, 'WITHDRAW', { id: first.student.id, role: 'STUDENT' });
    await tryCode(second, 'ONCE').expect(200);

    const list = await http().get(`/api/admin/courses/${course.id}/coupons`).set('Cookie', admin.cookie).expect(200);
    expect(list.body.find((c: { code: string }) => c.code === 'ONCE')).toMatchObject({ used: 1, maxUses: 1, state: 'USED_UP' });
  });

  it('a used coupon cannot be deleted, only switched off', async () => {
    const { course, student, applicationId } = await awaitingPayment();
    const c = await createCoupon(course.id, { code: 'KEEP' }).expect(201);
    await http().post(`/api/me/applications/${applicationId}/coupon`).set('Cookie', student.cookie).send({ code: 'KEEP' }).expect(200);
    const res = await http().delete(`/api/admin/courses/${course.id}/coupons/${c.body.id}`).set('Cookie', admin.cookie).expect(409);
    expect(res.body.code).toBe('COUPON_IN_USE');
  });

  it("another student can't touch someone else's application", async () => {
    const { course, applicationId } = await awaitingPayment();
    await createCoupon(course.id, { code: 'MINE' }).expect(201);
    const stranger = await createUser(app, prisma);
    await http().post(`/api/me/applications/${applicationId}/coupon`).set('Cookie', stranger.cookie).send({ code: 'MINE' }).expect(404);
  });

  it('a site-wide code works on every paid course, is a percentage only, and loses to the course\'s own code', async () => {
    const site = (body: Record<string, unknown>) => http().post('/api/admin/coupons').set('Cookie', admin.cookie).send({ discountType: 'PERCENT', value: 30, ...body });
    const created = await site({ code: 'newyear27' }).expect(201);
    expect(created.body).toMatchObject({ code: 'NEWYEAR27', value: 30, state: 'ACTIVE' });
    await site({ code: 'NEWYEAR27' }).expect(409);
    await site({ code: 'FLAT', discountType: 'AMOUNT', value: 500 }).expect(400);
    try {
      const { student, applicationId } = await awaitingPayment();
      const before = await http().get(`/api/me/applications/${applicationId}/payment-instructions`).set('Cookie', student.cookie).expect(200);
      expect(before.body.couponsAvailable).toBe(true);
      const applied = await http().post(`/api/me/applications/${applicationId}/coupon`).set('Cookie', student.cookie).send({ code: 'NEWYEAR27' }).expect(200);
      expect(applied.body).toEqual({ code: 'NEWYEAR27', discount: 1500 });

      // A course code with the same text wins on its own course.
      const other = await awaitingPayment();
      await createCoupon(other.course.id, { code: 'NEWYEAR27', value: 50 }).expect(201);
      const own = await http().post(`/api/me/applications/${other.applicationId}/coupon`).set('Cookie', other.student.cookie).send({ code: 'NEWYEAR27' }).expect(200);
      expect(own.body.discount).toBe(2500);

      const list = await http().get('/api/admin/coupons').set('Cookie', admin.cookie).expect(200);
      expect(list.body.find((c: { id: string }) => c.id === created.body.id)).toMatchObject({ used: 1 });
    } finally {
      // Keep the rest of the suite free of a live site-wide code.
      await http().put(`/api/admin/coupons/${created.body.id}`).set('Cookie', admin.cookie).send({ code: 'NEWYEAR27', discountType: 'PERCENT', value: 30, active: false }).expect(200);
    }
  });
});
