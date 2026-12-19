import type { NestExpressApplication } from '@nestjs/platform-express';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { ApplicationWorkflow, PAYMENT_CLOSED_PAID_BY_CARD } from '../src/applications/workflow.service';
import { verifyXpaySignature, XpayClient, type XpaySession } from '../src/payments/xpay.client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createCourse, createTestApp, createUser } from './helpers';

const SECRET = 'whsec_e2e_test_secret';

/** Signs a body the way XPay does: HMAC-SHA256 of `${t}.${body}`. */
function sign(body: string, secret = SECRET, t = Math.floor(Date.now() / 1000)): string {
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
}

describe('verifyXpaySignature', () => {
  const body = Buffer.from('{"id":"evt_1"}');
  it('accepts a fresh, correct signature and refuses anything else', () => {
    expect(verifyXpaySignature(body, sign(body.toString()), SECRET)).toBe(true);
    expect(verifyXpaySignature(body, sign(body.toString(), 'whsec_other'), SECRET)).toBe(false);
    expect(verifyXpaySignature(Buffer.from('{"id":"evt_2"}'), sign(body.toString()), SECRET)).toBe(false);
    expect(verifyXpaySignature(body, sign(body.toString(), SECRET, Math.floor(Date.now() / 1000) - 301), SECRET)).toBe(false);
    expect(verifyXpaySignature(body, undefined, SECRET)).toBe(false);
    expect(verifyXpaySignature(body, 't=abc,v1=00', SECRET)).toBe(false);
  });
});

describe('card payments through XPay (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let xpay: XpayClient;
  const http = () => request(app.getHttpServer());
  const saved = { key: process.env.XPAY_SECRET_KEY, secret: process.env.XPAY_WEBHOOK_SECRET };
  let n = 0;
  const PAYMENT_KEYS = ['instapayHandle', 'vodafoneCashNumber'];
  let savedSettings: { key: string; value: unknown }[] = [];

  beforeAll(async () => {
    process.env.XPAY_SECRET_KEY = 'sk_test_e2e';
    process.env.XPAY_WEBHOOK_SECRET = SECRET;
    ({ app, prisma } = await createTestApp());
    xpay = app.get(XpayClient);
    // Transfer details must be set for the proof upload; another suite may have left them empty.
    savedSettings = await prisma.setting.findMany({ where: { key: { in: PAYMENT_KEYS } } });
    for (const [key, value] of [['instapayHandle', 'academy@instapay'], ['vodafoneCashNumber', '01000000000']] as const) {
      await prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
    }
  });
  afterAll(async () => {
    process.env.XPAY_SECRET_KEY = saved.key;
    process.env.XPAY_WEBHOOK_SECRET = saved.secret;
    for (const s of savedSettings) await prisma.setting.update({ where: { key: s.key }, data: { value: s.value as string } });
    const kept = savedSettings.map((s) => s.key);
    await prisma.setting.deleteMany({ where: { key: { in: PAYMENT_KEYS.filter((k) => !kept.includes(k)) } } });
    await app.close();
  });
  afterEach(() => jest.restoreAllMocks());

  async function awaitingPayment(price = 1500) {
    const course = await createCourse(prisma, { type: 'PAID', price });
    const admin = await createUser(app, prisma, { role: 'ADMIN', prefix: 'admin' });
    const student = await createUser(app, prisma);
    const res = await http()
      .post('/api/applications')
      .set('Cookie', student.cookie)
      .send({ courseSlug: course.slug, answers: { [course.questionId]: true } })
      .expect(201);
    await http().post(`/api/admin/applications/${res.body.id}/transition`).set('Cookie', admin.cookie).send({ event: 'ACCEPT' }).expect(200);
    return { course, student, applicationId: res.body.id as string };
  }

  const session = (id: string, over: Partial<XpaySession> = {}): XpaySession => ({
    id,
    status: 'open',
    paymentStatus: 'unpaid',
    url: `https://checkout.xpay.app/c/${id}`,
    currency: 'EGP',
    amountSubtotal: 150000,
    amountTotal: 153885,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    livemode: false,
    paymentIntentId: null,
    metadata: null,
    ...over,
  });

  /** Starts a checkout for the student; XPay's answer is mocked. Returns the session id. */
  async function startCheckout(cookie: string, applicationId: string): Promise<string> {
    const id = `cs_test_e2e${Date.now()}${n++}`;
    const create = jest.spyOn(xpay, 'createSession').mockResolvedValue(session(id));
    const res = await http().post(`/api/me/applications/${applicationId}/card-checkout`).set('Cookie', cookie).send({ locale: 'ar' }).expect(200);
    expect(res.body.url).toBe(`https://checkout.xpay.app/c/${id}`);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ amountMinor: 150000, currency: 'EGP', locale: 'ar', metadata: expect.objectContaining({ applicationId }) }),
    );
    return id;
  }

  const paid = (id: string, applicationId: string, over: Partial<XpaySession> = {}) =>
    session(id, { status: 'complete', paymentStatus: 'paid', url: null, paymentIntentId: `pi_${id}`, metadata: { applicationId }, ...over });

  const webhook = (body: string, signature = sign(body)) =>
    http().post('/api/webhooks/xpay').set('Content-Type', 'application/json').set('XPay-Signature', signature).send(body);
  const event = (type: string, sessionId: string) => JSON.stringify({ id: `evt_${sessionId}_${type}`, type, data: { object: { id: sessionId, object: 'checkout.session' } } });

  it('offers online payment and reuses an open checkout page', async () => {
    const { student, applicationId } = await awaitingPayment();
    const ins = await http().get(`/api/me/applications/${applicationId}/payment-instructions`).set('Cookie', student.cookie).expect(200);
    expect(ins.body.cardEnabled).toBe(true);
    const id = await startCheckout(student.cookie, applicationId);
    const create = jest.spyOn(xpay, 'createSession');
    create.mockClear();
    const again = await http().post(`/api/me/applications/${applicationId}/card-checkout`).set('Cookie', student.cookie).send({ locale: 'en' }).expect(200);
    expect(again.body.url).toContain(id);
    expect(create).not.toHaveBeenCalled();
  });

  it('opens no checkout while the course is Coming soon', async () => {
    const { course, student, applicationId } = await awaitingPayment();
    await prisma.course.update({ where: { id: course.id }, data: { status: 'COMING_SOON' } });
    const create = jest.spyOn(xpay, 'createSession');
    create.mockClear();
    const res = await http().post(`/api/me/applications/${applicationId}/card-checkout`).set('Cookie', student.cookie).send({ locale: 'en' }).expect(409);
    expect(res.body.code).toBe('PAYMENTS_PAUSED');
    expect(create).not.toHaveBeenCalled();
  });

  it('charges the amount due after a coupon, and enrols when that amount is paid', async () => {
    const { course, student, applicationId } = await awaitingPayment();
    const admin = await createUser(app, prisma, { role: 'ADMIN', prefix: 'admin' });
    await http().post(`/api/admin/courses/${course.id}/coupons`).set('Cookie', admin.cookie).send({ code: 'UNI500', discountType: 'AMOUNT', value: 500 }).expect(201);
    await http().post(`/api/me/applications/${applicationId}/coupon`).set('Cookie', student.cookie).send({ code: 'UNI500' }).expect(200);

    const id = `cs_test_e2e${Date.now()}${n++}`;
    const create = jest.spyOn(xpay, 'createSession').mockResolvedValue(session(id, { amountSubtotal: 100000 }));
    await http().post(`/api/me/applications/${applicationId}/card-checkout`).set('Cookie', student.cookie).send({ locale: 'en' }).expect(200);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 100000 }));

    jest.spyOn(xpay, 'getSession').mockResolvedValue(paid(id, applicationId, { amountSubtotal: 100000, amountTotal: 102600 }));
    await webhook(event('checkout.session.completed', id)).expect(200);
    const mine = await http().get(`/api/me/applications/${applicationId}`).set('Cookie', student.cookie).expect(200);
    expect(mine.body.status).toBe('ENROLLED');
    expect(await prisma.payment.findFirst({ where: { applicationId, method: 'CARD' } })).toMatchObject({ amount: 1000, status: 'APPROVED' });
  });

  it('enrols on a signed webhook, once, after reading the session back from XPay', async () => {
    const { student, applicationId } = await awaitingPayment();
    const id = await startCheckout(student.cookie, applicationId);
    const get = jest.spyOn(xpay, 'getSession').mockResolvedValue(paid(id, applicationId));

    // Unsigned or wrongly signed: refused, nothing read or applied.
    await webhook(event('checkout.session.completed', id), sign('something else')).expect(400);
    await webhook(event('checkout.session.completed', id), 'garbage').expect(400);
    expect(get).not.toHaveBeenCalled();

    await webhook(event('checkout.session.completed', id)).expect(200);
    await webhook(event('checkout.session.completed', id)).expect(200); // XPay retries: no second payment
    const mine = await http().get(`/api/me/applications/${applicationId}`).set('Cookie', student.cookie).expect(200);
    expect(mine.body.status).toBe('ENROLLED');
    const payments = await prisma.payment.findMany({ where: { applicationId } });
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ method: 'CARD', status: 'APPROVED', amount: 1500, transactionRef: `pi_${id}` });
    const checkout = await prisma.cardCheckout.findUniqueOrThrow({ where: { sessionId: id } });
    expect(checkout).toMatchObject({ status: 'PAID', paymentId: payments[0]!.id, amountChargedMinor: 153885 });
    expect(await prisma.enrollment.count({ where: { applicationId } })).toBe(1);
  });

  it('confirms on the student’s return too (no webhook needed), and ignores unknown sessions', async () => {
    const { student, applicationId } = await awaitingPayment();
    const id = await startCheckout(student.cookie, applicationId);
    jest.spyOn(xpay, 'getSession').mockResolvedValue(paid(id, applicationId));
    const latest = await http().get(`/api/me/applications/${applicationId}/card-checkout`).set('Cookie', student.cookie).expect(200);
    expect(latest.body).toMatchObject({ status: 'PAID', amount: 1500, url: null });
    expect((await prisma.application.findUniqueOrThrow({ where: { id: applicationId } })).status).toBe('ENROLLED');
    // A session the academy didn't create (a payment link, another site): acknowledged, ignored.
    await webhook(event('checkout.session.completed', 'cs_test_unknown123')).expect(200);
  });

  it('holds a Fawry payment as pending and enrols when it is paid', async () => {
    const { student, applicationId } = await awaitingPayment();
    const id = await startCheckout(student.cookie, applicationId);
    jest.spyOn(xpay, 'getSession').mockResolvedValue(session(id, { status: 'complete', paymentStatus: 'unpaid', url: null }));
    await webhook(event('checkout.session.completed', id)).expect(200);
    expect((await prisma.cardCheckout.findUniqueOrThrow({ where: { sessionId: id } })).status).toBe('PENDING');
    expect((await prisma.application.findUniqueOrThrow({ where: { id: applicationId } })).status).toBe('AWAITING_PAYMENT');

    jest.spyOn(xpay, 'getSession').mockResolvedValue(paid(id, applicationId));
    await webhook(event('checkout.session.async_payment_succeeded', id)).expect(200);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: applicationId } })).status).toBe('ENROLLED');
  });

  it('lets the student pay another way while a Fawry reference is unpaid, and flags a late Fawry payment for refund', async () => {
    const { student, applicationId } = await awaitingPayment();
    const fawry = await startCheckout(student.cookie, applicationId);
    jest.spyOn(xpay, 'getSession').mockResolvedValue(session(fawry, { status: 'complete', paymentStatus: 'unpaid', url: null }));
    await webhook(event('checkout.session.completed', fawry)).expect(200);

    // Not blocked: a new card checkout and a transfer proof are both accepted.
    const card = await startCheckout(student.cookie, applicationId);
    expect(card).not.toBe(fawry);
    await http()
      .post(`/api/me/applications/${applicationId}/payments`)
      .set('Cookie', student.cookie)
      .field('method', 'INSTAPAY')
      .field('amount', '1500')
      .field('transactionRef', `IP-${Date.now()}${n++}`)
      .field('senderName', 'Test Sender')
      .field('senderPhone', 'sender@instapay')
      .field('paidAt', new Date().toISOString())
      .attach('screenshot', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`x${n}`)]), 'p.png')
      .expect(201);

    // The card is paid: enrolled, the proof under review is closed.
    jest.spyOn(xpay, 'getSession').mockImplementation(async (sid: string) =>
      sid === card ? paid(card, applicationId) : session(fawry, { status: 'complete', paymentStatus: 'unpaid', url: null }),
    );
    await webhook(event('checkout.session.completed', card)).expect(200);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: applicationId } })).status).toBe('ENROLLED');
    const manual = await prisma.payment.findFirstOrThrow({ where: { applicationId, method: 'INSTAPAY' } });
    expect(manual).toMatchObject({ status: 'REJECTED', rejectionReason: PAYMENT_CLOSED_PAID_BY_CARD });
    expect((await prisma.cardCheckout.findUniqueOrThrow({ where: { sessionId: fawry } })).status).toBe('PENDING');

    // The student pays the Fawry reference anyway: never applied twice, flagged for refund.
    jest.spyOn(xpay, 'getSession').mockResolvedValue(paid(fawry, applicationId));
    await webhook(event('checkout.session.async_payment_succeeded', fawry)).expect(200);
    expect((await prisma.cardCheckout.findUniqueOrThrow({ where: { sessionId: fawry } })).status).toBe('NEEDS_REFUND');
    expect(await prisma.payment.count({ where: { applicationId, method: 'CARD' } })).toBe(1);
  });

  it('closes a manual proof still under review when the student pays online instead', async () => {
    const { student, applicationId } = await awaitingPayment();
    const id = await startCheckout(student.cookie, applicationId);
    await http()
      .post(`/api/me/applications/${applicationId}/payments`)
      .set('Cookie', student.cookie)
      .field('method', 'INSTAPAY')
      .field('amount', '1500')
      .field('transactionRef', `IP-${Date.now()}${n++}`)
      .field('senderName', 'Test Sender')
      .field('senderPhone', 'sender@instapay')
      .field('paidAt', new Date().toISOString())
      .attach('screenshot', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`x${n}`)]), 'p.png')
      .expect(201);
    jest.spyOn(xpay, 'getSession').mockResolvedValue(paid(id, applicationId));
    await webhook(event('checkout.session.completed', id)).expect(200);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: applicationId } })).status).toBe('ENROLLED');
    const manual = await prisma.payment.findFirstOrThrow({ where: { applicationId, method: 'INSTAPAY' } });
    expect(manual).toMatchObject({ status: 'REJECTED', rejectionReason: PAYMENT_CLOSED_PAID_BY_CARD });
  });

  it('never applies a payment that does not match, or arrives after the application closed', async () => {
    const a = await awaitingPayment();
    const idA = await startCheckout(a.student.cookie, a.applicationId);
    jest.spyOn(xpay, 'getSession').mockResolvedValue(paid(idA, a.applicationId, { amountSubtotal: 100 }));
    await webhook(event('checkout.session.completed', idA)).expect(200);
    expect((await prisma.cardCheckout.findUniqueOrThrow({ where: { sessionId: idA } })).status).toBe('NEEDS_REFUND');
    expect((await prisma.application.findUniqueOrThrow({ where: { id: a.applicationId } })).status).toBe('AWAITING_PAYMENT');

    const b = await awaitingPayment();
    const idB = await startCheckout(b.student.cookie, b.applicationId);
    // (Students can't withdraw a paid application themselves; deleting the account withdraws it.)
    await app.get(ApplicationWorkflow).transition(b.applicationId, 'WITHDRAW', { id: b.student.id, role: 'STUDENT' });
    jest.spyOn(xpay, 'getSession').mockResolvedValue(paid(idB, b.applicationId));
    await webhook(event('checkout.session.completed', idB)).expect(200);
    expect((await prisma.cardCheckout.findUniqueOrThrow({ where: { sessionId: idB } })).status).toBe('NEEDS_REFUND');
    expect((await prisma.application.findUniqueOrThrow({ where: { id: b.applicationId } })).status).toBe('WITHDRAWN');
    expect(await prisma.payment.count({ where: { applicationId: b.applicationId } })).toBe(0);
  });
});
