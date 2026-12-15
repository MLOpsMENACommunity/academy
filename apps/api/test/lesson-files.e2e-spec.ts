import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { StorageService } from '../src/storage/storage.service';
import { createCourse, createTestApp, createUser } from './helpers';

const past = new Date('2026-08-16T16:00:00Z');

describe('lesson files (e2e)', () => {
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

  async function setup() {
    const course = await createCourse(prisma, { requiresApproval: false });
    const l1 = await prisma.courseSession.create({ data: { courseId: course.id, order: 1, titleEn: 'L1', titleAr: 'د1', startsAt: past, durationMin: 30 } });
    const student = await createUser(app, prisma, { prefix: 'lf-stu' });
    await prisma.enrollment.create({ data: { userId: student.id, courseId: course.id } });
    const stranger = await createUser(app, prisma, { prefix: 'lf-out' });
    const admin = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['ACADEMIC'], prefix: 'lf-admin' });
    const finance = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['FINANCE'], prefix: 'lf-fin' });
    return { course, l1, student, stranger, admin, finance };
  }
  type Ctx = Awaited<ReturnType<typeof setup>>;
  const base = (c: Ctx) => `/api/admin/courses/${c.course.id}/sessions/${c.l1.id}/files`;
  async function upload(c: Ctx, fileName = 'Week 1 slides.pdf', bytes = '%PDF-1.4 fake') {
    const link = (await http().post(`${base(c)}/upload`).set('Cookie', c.admin.cookie).send({ fileName, size: bytes.length }).expect(200)).body;
    expect(link.key).toMatch(/^lesson-files\/[0-9a-f-]{36}\.pdf$/);
    expect(link.contentType).toBe('application/pdf');
    const put = await fetch(link.url, { method: 'PUT', headers: { 'Content-Type': link.contentType }, body: bytes });
    expect(put.ok).toBe(true);
    return link.key as string;
  }

  it('admins upload a file, students enrolled in the course download it, and removing it deletes it', async () => {
    const c = await setup();
    await http().get(base(c)).set('Cookie', c.finance.cookie).expect(403);
    // Only accepted types, up to 100 MB.
    await http().post(`${base(c)}/upload`).set('Cookie', c.admin.cookie).send({ fileName: 'setup.exe', size: 10 }).expect(400);
    await http().post(`${base(c)}/upload`).set('Cookie', c.admin.cookie).send({ fileName: 'big.zip', size: 101 * 1024 ** 2 }).expect(400);
    await http().post(`${base(c)}/upload`).set('Cookie', c.admin.cookie).send({ fileName: '../x.pdf', size: 10 }).expect(400);
    await http().post(`${base(c)}/upload`).set('Cookie', c.admin.cookie).send({ fileName: 'notes.constructor', size: 10 }).expect(400);
    // A key that was never uploaded is refused.
    await http().post(base(c)).set('Cookie', c.admin.cookie).send({ key: 'lesson-files/00000000-0000-0000-0000-000000000000.pdf', fileName: 'a.pdf', labelEn: 'A' }).expect(400);

    const key = await upload(c);
    // The name must match the upload's type.
    await http().post(base(c)).set('Cookie', c.admin.cookie).send({ key, fileName: 'slides.zip', labelEn: 'Slides' }).expect(400);
    expect(await storage.size(key)).toBeNull();

    const key2 = await upload(c);
    const list = (await http().post(base(c)).set('Cookie', c.admin.cookie).send({ key: key2, fileName: 'Week 1 slides.pdf', labelEn: 'Slides', labelAr: '' }).expect(201)).body;
    expect(list).toEqual([{ id: expect.any(String), labelEn: 'Slides', labelAr: 'Slides', fileName: 'Week 1 slides.pdf', size: 13 }]);
    expect(JSON.stringify(list)).not.toContain(key2);

    const learn = (await http().get(`/api/learn/${c.course.slug}`).set('Cookie', c.student.cookie).expect(200)).body;
    expect(learn.sessions[0].files).toEqual(list);
    const file = `/api/learn/${c.course.slug}/sessions/${c.l1.id}/files/${list[0].id}`;
    const { url } = (await http().get(file).set('Cookie', c.student.cookie).expect(200)).body;
    const got = await fetch(url);
    expect(await got.text()).toBe('%PDF-1.4 fake');
    expect(got.headers.get('content-disposition')).toContain('attachment');
    expect(got.headers.get('content-disposition')).toContain("filename*=UTF-8''Week%201%20slides.pdf");
    // Not for someone who isn't enrolled, nor the public course page.
    await http().get(file).set('Cookie', c.stranger.cookie).expect(403);
    expect(JSON.stringify((await http().get(`/api/courses/${c.course.slug}`).expect(200)).body)).not.toContain('Week 1 slides');

    // Discarding an attached file keeps it; an upload never attached is deleted.
    await http().post(`${base(c)}/discard`).set('Cookie', c.admin.cookie).send({ key: key2 }).expect(204);
    expect(await storage.size(key2)).toBe(13);
    const stray = await upload(c);
    await http().post(`${base(c)}/discard`).set('Cookie', c.admin.cookie).send({ key: stray }).expect(204);
    expect(await storage.size(stray)).toBeNull();

    const after = (await http().delete(`${base(c)}/${list[0].id}`).set('Cookie', c.admin.cookie).expect(200)).body;
    expect(after).toEqual([]);
    expect(await storage.size(key2)).toBeNull();
    await http().get(file).set('Cookie', c.student.cookie).expect(404);
  });

  it('deleting the lesson deletes its files, and a copy of the course does not share them', async () => {
    const c = await setup();
    const key = await upload(c);
    await http().post(base(c)).set('Cookie', c.admin.cookie).send({ key, fileName: 'Week 1 slides.pdf', labelEn: 'Slides' }).expect(201);
    const copy = (await http().post(`/api/admin/courses/${c.course.id}/duplicate`).set('Cookie', c.admin.cookie).send({ slug: `${c.course.slug}-copy`, titleEn: 'Copy' }).expect((r) => expect(r.status).toBeLessThan(300))).body;
    expect(await prisma.lessonFile.count({ where: { session: { courseId: copy.id } } })).toBe(0);
    await http().delete(`/api/admin/courses/${c.course.id}/sessions/${c.l1.id}`).set('Cookie', c.admin.cookie).expect((r) => expect(r.status).toBeLessThan(300));
    expect(await storage.size(key)).toBeNull();
  });
});
