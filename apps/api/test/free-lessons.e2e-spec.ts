import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createCourse, createTestApp, createUser } from './helpers';

describe('free sample lessons (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  async function setup() {
    const course = await createCourse(prisma, { type: 'PAID', price: 1500 });
    await prisma.course.update({ where: { id: course.id }, data: { selfPaced: true } });
    const at = new Date('2026-01-01T10:00:00Z');
    const lesson = (order: number, data: Record<string, unknown>) =>
      prisma.courseSession.create({ data: { courseId: course.id, order, titleEn: `L${order}`, titleAr: `د${order}`, startsAt: at, ...data } });
    await lesson(1, { recordingUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', freePreview: true });
    await lesson(2, { readingEn: '# Hello\n\nSome text.', durationMin: 3, freePreview: true });
    await lesson(3, { recordingUrl: 'https://www.youtube.com/watch?v=abcdefghijk' });
    await lesson(4, { recordingUrl: 'https://drive.google.com/file/d/x/view', freePreview: true });
    return course;
  }

  it('shows marked YouTube and reading lessons to anyone, and nothing else', async () => {
    const course = await setup();
    const video = await http().get(`/api/courses/${course.slug}/lessons/1/preview`).expect(200);
    expect(video.body.videoUrl).toContain('youtube.com');
    expect(video.body.readingEn).toBeNull();
    expect(video.body.free).toBe(false);
    expect(video.body.others).toEqual([{ order: 2, titleEn: 'L2', titleAr: 'د2' }]);

    const reading = await http().get(`/api/courses/${course.slug}/lessons/2/preview`).expect(200);
    expect(reading.body.videoUrl).toBeNull();
    expect(reading.body.readingEn).toContain('Hello');

    // Not marked free, or not a YouTube video: enrolled-only.
    await http().get(`/api/courses/${course.slug}/lessons/3/preview`).expect(404);
    await http().get(`/api/courses/${course.slug}/lessons/4/preview`).expect(404);
    await http().get(`/api/courses/${course.slug}/lessons/99/preview`).expect(404);

    const detail = await http().get(`/api/courses/${course.slug}`).expect(200);
    const flags = (detail.body.sessions as { order: number; freePreview: boolean }[]).map((s) => [s.order, s.freePreview]);
    expect(flags).toEqual([
      [1, true],
      [2, true],
      [3, false],
      [4, false],
    ]);
  });

  it('gives a private course no free lessons', async () => {
    const course = await setup();
    const student = await createUser(app, prisma, { prefix: 'free-lesson' });
    await prisma.course.update({ where: { id: course.id }, data: { visibleToEmails: [student.email] } });
    await http().get(`/api/courses/${course.slug}/lessons/1/preview`).expect(404);
  });

  it('lets the course team mark a lesson free', async () => {
    const course = await setup();
    const admin = await createUser(app, prisma, { role: 'ADMIN', prefix: 'free-admin' });
    const s3 = await prisma.courseSession.findFirstOrThrow({ where: { courseId: course.id, order: 3 } });
    await http()
      .put(`/api/admin/courses/${course.id}/sessions/${s3.id}`)
      .set('Cookie', admin.cookie)
      .send({ titleEn: 'L3', titleAr: 'د3', startsAt: s3.startsAt.toISOString(), durationMin: 20, recordingUrl: s3.recordingUrl, freePreview: true })
      .expect(200);
    await http().get(`/api/courses/${course.slug}/lessons/3/preview`).expect(200);
  });
});
