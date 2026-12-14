import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { StorageService } from '../src/storage/storage.service';
import { createCourse, createTestApp, createUser } from './helpers';

const past = new Date('2026-08-16T16:00:00Z');

describe('hosted lesson videos (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let storage: StorageService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    storage = app.get(StorageService);
  });
  afterAll(async () => {
    await app.close();
  });

  async function setup(selfPaced = true) {
    const course = await createCourse(prisma, { requiresApproval: false });
    await prisma.course.update({ where: { id: course.id }, data: { selfPaced, type: 'PAID' } });
    const l1 = await prisma.courseSession.create({ data: { courseId: course.id, order: 1, titleEn: 'L1', titleAr: 'د1', startsAt: past, durationMin: 10 } });
    const student = await createUser(app, prisma, { prefix: 'hv-stu' });
    await prisma.enrollment.create({ data: { userId: student.id, courseId: course.id } });
    const admin = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['ACADEMIC'], prefix: 'hv-admin' });
    const finance = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['FINANCE'], prefix: 'hv-fin' });
    return { course, l1, student, admin, finance };
  }
  type Ctx = Awaited<ReturnType<typeof setup>>;
  const base = (c: Ctx) => `/api/admin/courses/${c.course.id}/videos`;
  async function uploadOne(c: Ctx, bytes = 'fake video bytes') {
    const link = (await http().post(`${base(c)}/${c.l1.id}/upload`).set('Cookie', c.admin.cookie).send({ contentType: 'video/mp4', size: bytes.length }).expect(200)).body;
    expect(link.key).toMatch(/^videos\/[0-9a-f-]{36}\.mp4$/);
    const put = await fetch(link.url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: bytes });
    expect(put.ok).toBe(true);
    return link.key as string;
  }

  it('admins upload a lesson video straight to storage, attach it, replace it and remove it', async () => {
    const c = await setup();
    await http().get(base(c)).set('Cookie', c.finance.cookie).expect(403);
    await http().post(`${base(c)}/${c.l1.id}/upload`).set('Cookie', c.admin.cookie).send({ contentType: 'video/quicktime', size: 10 }).expect(400);
    await http().post(`${base(c)}/${c.l1.id}/upload`).set('Cookie', c.admin.cookie).send({ contentType: 'video/mp4', size: 6 * 1024 ** 3 }).expect(400);

    // Attaching a key that was never uploaded is refused.
    await http().put(`${base(c)}/${c.l1.id}`).set('Cookie', c.admin.cookie).send({ key: 'videos/00000000-0000-0000-0000-000000000000.mp4' }).expect(400);

    const first = await uploadOne(c);
    const list = (await http().put(`${base(c)}/${c.l1.id}`).set('Cookie', c.admin.cookie).send({ key: first }).expect(200)).body;
    expect(list).toEqual([{ sessionId: c.l1.id, lesson: 1, titleEn: 'L1', titleAr: 'د1', hosted: true, youtube: false }]);

    // The student gets a signed link, and the lesson counts as a video lesson.
    const learn = (await http().get(`/api/learn/${c.course.slug}`).set('Cookie', c.student.cookie).expect(200)).body;
    expect(learn.sessions[0].hostedVideoUrl).toContain(first);
    expect(learn.progress.total).toBe(1);

    // Replacing deletes the old file.
    const second = await uploadOne(c, 'another video');
    await http().put(`${base(c)}/${c.l1.id}`).set('Cookie', c.admin.cookie).send({ key: second }).expect(200);
    expect(await storage.size(first)).toBeNull();
    // A file attached to one lesson can't be attached to another.
    const l2 = await prisma.courseSession.create({ data: { courseId: c.course.id, order: 2, titleEn: 'L2', titleAr: 'د2', startsAt: past, durationMin: 10 } });
    await http().put(`${base(c)}/${l2.id}`).set('Cookie', c.admin.cookie).send({ key: second }).expect(400);

    // Removing deletes it and the lesson has no video.
    const after = (await http().delete(`${base(c)}/${c.l1.id}`).set('Cookie', c.admin.cookie).expect(200)).body;
    expect(after[0].hosted).toBe(false);
    expect(await storage.size(second)).toBeNull();
    expect((await prisma.auditLog.count({ where: { entityId: c.course.id, action: { in: ['course.video.attached', 'course.video.removed'] } } }))).toBe(3);
  });

  it('only paid self-paced courses take hosted videos; deleting the lesson deletes its file', async () => {
    // A free self-paced course plays YouTube only.
    const free = await setup();
    await prisma.course.update({ where: { id: free.course.id }, data: { type: 'FREE' } });
    await http().post(`${base(free)}/${free.l1.id}/upload`).set('Cookie', free.admin.cookie).send({ contentType: 'video/mp4', size: 10 }).expect(400);

    const live = await setup(false);
    await http().post(`${base(live)}/${live.l1.id}/upload`).set('Cookie', live.admin.cookie).send({ contentType: 'video/mp4', size: 10 }).expect(400);
    // A file uploaded for a self-paced course can't be attached to a live course's lesson: refused and deleted.
    const sp = await setup();
    const stray = await uploadOne(sp);
    expect((await http().put(`${base(live)}/${live.l1.id}`).set('Cookie', live.admin.cookie).send({ key: stray }).expect(400)).body.code).toBe('NOT_SELF_PACED');
    expect(await storage.size(stray)).toBeNull();

    const c = await setup();
    const key = await uploadOne(c);
    await http().put(`${base(c)}/${c.l1.id}`).set('Cookie', c.admin.cookie).send({ key }).expect(200);
    // A copy of the course doesn't share the file (removing it there would break this course).
    const copy = (await http().post(`/api/admin/courses/${c.course.id}/duplicate`).set('Cookie', c.admin.cookie).send({ slug: `${c.course.slug}-copy`, titleEn: 'Copy' }).expect((r) => expect(r.status).toBeLessThan(300))).body;
    expect(await prisma.courseSession.count({ where: { courseId: copy.id, videoKey: { not: null } } })).toBe(0);
    await http().delete(`/api/admin/courses/${c.course.id}/sessions/${c.l1.id}`).set('Cookie', c.admin.cookie).expect((r) => expect(r.status).toBeLessThan(300));
    expect(await storage.size(key)).toBeNull();
  });
});
