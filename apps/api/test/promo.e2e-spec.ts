import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, createUser } from './helpers';

describe('promotion banner (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await prisma.setting.deleteMany({ where: { key: 'promoBanner' } });
    await app.close();
  });

  it('a SUPER admin sets the banner; public pages get it only while it runs', async () => {
    const admin = await createUser(app, prisma, { role: 'ADMIN', prefix: 'promo-admin' });
    const finance = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['FINANCE'], prefix: 'promo-finance' });
    const banner = { enabled: true, textEn: 'New Year: 30% off every paid course', textAr: 'رأس السنة: خصم ٣٠٪ على كل الكورسات المدفوعة', code: 'newyear27', href: '/courses', startsAt: null, endsAt: '2099-01-01T00:00:00.000Z' };

    await http().put('/api/admin/settings').set('Cookie', finance.cookie).send({ promoBanner: banner }).expect(403);
    await http().put('/api/admin/settings').set('Cookie', admin.cookie).send({ promoBanner: { ...banner, textAr: '' } }).expect(400);
    await http().put('/api/admin/settings').set('Cookie', admin.cookie).send({ promoBanner: banner }).expect(200);

    const on = await http().get('/api/promo').expect(200);
    expect(on.body.promo).toEqual({ textEn: banner.textEn, textAr: banner.textAr, code: 'NEWYEAR27', href: '/courses', endsAt: banner.endsAt });

    await http().put('/api/admin/settings').set('Cookie', admin.cookie).send({ promoBanner: { ...banner, endsAt: '2020-01-01T00:00:00.000Z', startsAt: null } }).expect(200);
    const over = await http().get('/api/promo').set('Cookie', admin.cookie).expect(200);
    expect(over.body.promo).toBeNull();
  });
});
