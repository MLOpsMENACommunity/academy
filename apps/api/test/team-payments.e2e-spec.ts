import type { NestExpressApplication } from '@nestjs/platform-express';
import type { TeamPaymentDetailDto, TeamPaymentSummaryDto } from '@academy/shared';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, createUser, uniqueEmail } from './helpers';

/** Admin → Team payments: encrypted at rest, TEAM_PAYMENTS only (not SUPER), every view logged. */
describe('team payments (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let keeper: { id: string; cookie: string };
  let superAdmin: { id: string; cookie: string };
  let finance: { id: string; cookie: string };
  const http = () => request(app.getHttpServer());
  const LOOKUP = 'l'.repeat(48);
  const email = uniqueEmail('tp').replace('@example.test', '@mlopsmena.com');

  beforeAll(async () => {
    process.env.TEAM_DATA_KEY = 'a'.repeat(64);
    process.env.TEAM_LOOKUP_TOKEN = LOOKUP;
    ({ app, prisma } = await createTestApp());
    keeper = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['TEAM_PAYMENTS'], prefix: 'tp-keeper' });
    superAdmin = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['SUPER'], prefix: 'tp-super' });
    finance = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['FINANCE'], prefix: 'tp-finance' });
  });
  afterAll(async () => {
    delete process.env.TEAM_DATA_KEY;
    delete process.env.TEAM_LOOKUP_TOKEN;
    await app.close();
  });

  it('is closed to SUPER, other presets and students', async () => {
    await http().get('/api/admin/team-payments').set('Cookie', superAdmin.cookie).expect(403);
    await http().get('/api/admin/team-payments').set('Cookie', finance.cookie).expect(403);
    const student = await createUser(app, prisma, { prefix: 'tp-student' });
    await http().get('/api/admin/team-payments').set('Cookie', student.cookie).expect(403);
    await http().get('/api/admin/team-payments').expect(401);
  });

  it('imports, stores only ciphertext, lists without details, and logs each view', async () => {
    const res = await http()
      .post('/api/admin/team-payments/import')
      .set('Cookie', keeper.cookie)
      .send({ rows: [{ name: 'Test Person', email: email.toUpperCase(), instapay: 'tp@instapay', bank: null, vodafoneCash: '01012345678' }] })
      .expect(201);
    expect(res.body).toEqual({ created: 1, updated: 0 });

    const row = await prisma.teamPaymentDetail.findUniqueOrThrow({ where: { email } });
    expect(row.instapay).toMatch(/^v1\./);
    expect(row.instapay).not.toContain('tp@instapay');
    expect(row.vodafoneCash).not.toContain('01012345678');
    expect(row.bank).toBeNull();

    const list = await http().get('/api/admin/team-payments').set('Cookie', keeper.cookie).expect(200);
    expect(list.body.enabled).toBe(true);
    const mine = (list.body.people as TeamPaymentSummaryDto[]).find((p) => p.email === email)!;
    expect(mine.has).toEqual({ instapay: true, bank: false, vodafoneCash: true });
    expect(JSON.stringify(list.body)).not.toContain('tp@instapay');

    const before = await prisma.auditLog.count({ where: { action: 'team_payment.viewed', entityId: row.id } });
    const shown = await http().get(`/api/admin/team-payments/${row.id}`).set('Cookie', keeper.cookie).expect(200);
    const detail = shown.body as TeamPaymentDetailDto;
    expect(detail).toMatchObject({ instapay: 'tp@instapay', bank: null, vodafoneCash: '01012345678', unreadable: false });
    const logs = await prisma.auditLog.findMany({ where: { action: 'team_payment.viewed', entityId: row.id } });
    expect(logs).toHaveLength(before + 1);
    expect(logs.at(-1)!.actorId).toBe(keeper.id);
    expect(JSON.stringify(logs.at(-1)!.metadata)).not.toContain('tp@instapay');

    // A re-import updates by email instead of adding a second row.
    const again = await http()
      .post('/api/admin/team-payments/import')
      .set('Cookie', keeper.cookie)
      .send({ rows: [{ name: 'Test Person', email, instapay: 'new@instapay', bank: 'CIB', vodafoneCash: null }] })
      .expect(201);
    expect(again.body).toEqual({ created: 0, updated: 1 });
    const after = await http().get(`/api/admin/team-payments/${row.id}`).set('Cookie', keeper.cookie).expect(200);
    expect(after.body).toMatchObject({ instapay: 'new@instapay', bank: 'CIB', vodafoneCash: null });
  });

  it('does not decrypt a value moved onto another person', async () => {
    const a = await http().post('/api/admin/team-payments').set('Cookie', keeper.cookie).send({ name: 'A', email: uniqueEmail('tpa'), instapay: 'a@instapay' }).expect(201);
    const b = await http().post('/api/admin/team-payments').set('Cookie', keeper.cookie).send({ name: 'B', email: uniqueEmail('tpb'), instapay: 'b@instapay' }).expect(201);
    const stolen = await prisma.teamPaymentDetail.findUniqueOrThrow({ where: { id: a.body.id } });
    await prisma.teamPaymentDetail.update({ where: { id: b.body.id }, data: { instapay: stolen.instapay } });
    const shown = await http().get(`/api/admin/team-payments/${b.body.id}`).set('Cookie', keeper.cookie).expect(200);
    expect(shown.body).toMatchObject({ instapay: null, unreadable: true });
  });

  it('edits and deletes, refusing an email someone else has', async () => {
    const a = await http().post('/api/admin/team-payments').set('Cookie', keeper.cookie).send({ name: 'C', email: uniqueEmail('tpc'), bank: 'NBE' }).expect(201);
    await http().put(`/api/admin/team-payments/${a.body.id}`).set('Cookie', keeper.cookie).send({ name: 'C', email, bank: 'NBE' }).expect(409);
    const edited = await http().put(`/api/admin/team-payments/${a.body.id}`).set('Cookie', keeper.cookie).send({ name: 'C2', email: a.body.email, bank: null, vodafoneCash: '01100000000' }).expect(200);
    expect(edited.body.has).toEqual({ instapay: false, bank: false, vodafoneCash: true });
    await http().delete(`/api/admin/team-payments/${a.body.id}`).set('Cookie', keeper.cookie).expect(204);
    expect(await prisma.teamPaymentDetail.findUnique({ where: { id: a.body.id } })).toBeNull();
    expect(await prisma.auditLog.count({ where: { action: 'team_payment.deleted', entityId: a.body.id } })).toBe(1);
  });

  it('answers the internal site only with the token, by any of the emails, and logs who looked', async () => {
    const mail = uniqueEmail('tpl');
    const saved = await http().post('/api/admin/team-payments').set('Cookie', keeper.cookie).send({ name: 'L', email: mail, instapay: 'l@instapay' }).expect(201);
    const body = { emails: ['someone.personal@example.test', mail.toUpperCase()], viewer: 'aya@mlopsmena.com' };
    await http().post('/api/internal/team-payments/lookup').send(body).expect(401);
    await http().post('/api/internal/team-payments/lookup').set('x-team-lookup-token', 'x'.repeat(48)).send(body).expect(401);
    await http().post('/api/internal/team-payments/lookup').set('Cookie', keeper.cookie).send(body).expect(401);
    const res = await http().post('/api/internal/team-payments/lookup').set('x-team-lookup-token', LOOKUP).send(body).expect(200);
    expect(res.body).toMatchObject({ found: true, name: 'L', instapay: 'l@instapay', bank: null, unreadable: false });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'team_payment.viewed', entityId: saved.body.id }, orderBy: { createdAt: 'desc' } });
    expect(log.metadata).toEqual({ via: 'internal-site', viewer: 'aya@mlopsmena.com' });
    const none = await http().post('/api/internal/team-payments/lookup').set('x-team-lookup-token', LOOKUP).send({ emails: [uniqueEmail('nobody')], viewer: 'aya@mlopsmena.com' }).expect(200);
    expect(none.body).toEqual({ found: false });
  });
});
