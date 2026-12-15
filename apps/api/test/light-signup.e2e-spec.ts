import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { cookieHeader, createCourse, createTestApp, uniqueEmail } from './helpers';

/** Sign-up asks only for the basics; applying asks the basics, plus 4 screening facts for a free course with approval. */
describe('light sign-up (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('saves the name and the accepted Terms at sign-up, then lets a paid course through with the basics only', async () => {
    const email = uniqueEmail('light');
    const reg = await http()
      .post('/api/auth/register')
      .send({ email, password: 'light-signup-pw-1', locale: 'en', fullName: 'Layla Hassan', acceptTerms: true })
      .expect(201);
    expect(reg.body).toMatchObject({ name: 'Layla Hassan', profile: { coreComplete: false } });
    expect(reg.body.profile.completeness).toBeGreaterThan(0);
    const cookie = cookieHeader(reg.headers['set-cookie'] as unknown as string[]);
    const profile = await http().get('/api/me/profile').set('Cookie', cookie).expect(200);
    expect(profile.body).toMatchObject({ fullNameEn: 'Layla Hassan', preferredLanguage: 'en' });
    expect(profile.body.acceptedTermsAt).toBeTruthy();
    await prisma.user.update({ where: { email }, data: { emailVerifiedAt: new Date() } });

    const free = await createCourse(prisma);
    const paid = await createCourse(prisma, { type: 'PAID', price: 1000 });
    const apply = (slug: string, questionId: string) =>
      http().post('/api/applications').set('Cookie', cookie).send({ courseSlug: slug, answers: { [questionId]: true } });

    // Paid: only phone, country and time zone are missing.
    const paidRefused = await apply(paid.slug, paid.questionId).expect(403);
    expect(paidRefused.body).toMatchObject({ code: 'PROFILE_INCOMPLETE', missing: ['phone', 'country', 'timezone'] });
    // Every field is optional to save: the basics alone.
    await http().put('/api/me/profile/core').set('Cookie', cookie).send({ fullNameEn: 'Layla Hassan', phone: '01001234567', country: 'EG', timezone: 'Africa/Cairo', preferredLanguage: 'en' }).expect(200);
    await apply(paid.slug, paid.questionId).expect(201);

    // Free with approval: only the 4 screening facts on top; never LinkedIn, GitHub, Telegram or Discord.
    const freeRefused = await apply(free.slug, free.questionId).expect(403);
    expect(freeRefused.body.missing).toEqual(['jobTitle', 'experienceYears', 'primaryArea', 'mlExperienceYears']);
    await prisma.profile.update({
      where: { userId: (await prisma.user.findUniqueOrThrow({ where: { email } })).id },
      data: { jobTitle: 'Data analyst', experienceYears: 'Y1_3', primaryArea: 'MLOPS', mlExperienceYears: 'Y0_1' },
    });
    await apply(free.slug, free.questionId).expect(201);
  });

  it('an older client that sends no name still signs up (the Terms are not stamped)', async () => {
    const reg = await http().post('/api/auth/register').send({ email: uniqueEmail('light-old'), password: 'light-signup-pw-2' }).expect(201);
    const cookie = cookieHeader(reg.headers['set-cookie'] as unknown as string[]);
    const profile = await http().get('/api/me/profile').set('Cookie', cookie).expect(200);
    expect(profile.body).toMatchObject({ fullNameEn: null, acceptedTermsAt: null });
  });
});
