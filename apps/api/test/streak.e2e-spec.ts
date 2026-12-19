import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createCourse, createTestApp, createUser } from './helpers';

const DAY = 86_400_000;

describe('learning streak (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  it('needs a session', async () => {
    await http().get('/api/me/streak').expect(401);
  });

  it('counts lesson days in a row and awards the 7-day badge once', async () => {
    const course = await createCourse(prisma);
    const student = await createUser(app, prisma, { prefix: 'streak' });
    const now = Date.now();
    // Seven lessons completed on the last seven days, today included (at noon Cairo-safe offsets).
    for (let i = 0; i < 7; i++) {
      const session = await prisma.courseSession.create({
        data: { courseId: course.id, order: i + 1, titleEn: `L${i}`, titleAr: `د${i}`, startsAt: new Date(now - 30 * DAY) },
      });
      await prisma.sessionProgress.create({ data: { userId: student.id, sessionId: session.id, completedAt: new Date(now - i * DAY) } });
    }

    const res = await http().get('/api/me/streak').set('Cookie', student.cookie).expect(200);
    expect(res.body.current).toBe(7);
    expect(res.body.todayDone).toBe(true);
    expect(res.body.week).toHaveLength(7);
    expect(res.body.nextMilestone).toBe(30);

    await http().get('/api/me/streak').set('Cookie', student.cookie).expect(200);
    const awards = await prisma.userBadge.findMany({ where: { userId: student.id, badge: { code: 'streak-7' } } });
    expect(awards).toHaveLength(1);
    expect(awards[0]!.scopeKey).toBe('global');
  });

  it('is zero for a new student and does not count other students', async () => {
    const student = await createUser(app, prisma, { prefix: 'streak-new' });
    const res = await http().get('/api/me/streak').set('Cookie', student.cookie).expect(200);
    expect(res.body.current).toBe(0);
    expect(res.body.freezeAvailable).toBe(true);
  });
});
