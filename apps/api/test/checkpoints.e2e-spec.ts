import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { createCourse, createTestApp, createUser } from './helpers';

const past = new Date('2026-08-16T16:00:00Z');

describe('video questions in self-paced lessons (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const q = (atSec: number, right = 1, explanation: string | null = null) => ({
    atSec,
    prompt: `At ${atSec}?`,
    options: [
      { label: 'A', correct: right === 0 },
      { label: 'B', correct: right === 1 },
      { label: 'C', correct: right === 2 },
    ],
    explanation,
  });

  async function setup(selfPaced = true) {
    const course = await createCourse(prisma, { requiresApproval: false });
    await prisma.course.update({ where: { id: course.id }, data: { selfPaced } });
    const lesson = (order: number) =>
      prisma.courseSession.create({
        data: { courseId: course.id, order, titleEn: `L${order}`, titleAr: `د${order}`, startsAt: past, durationMin: 10, recordingUrl: `https://www.youtube.com/watch?v=${'abcdefghijk'.slice(0, 10)}${order}` },
      });
    const l1 = await lesson(1);
    const l2 = await lesson(2);
    const student = await createUser(app, prisma, { prefix: 'cp-stu' });
    await prisma.enrollment.create({ data: { userId: student.id, courseId: course.id } });
    const admin = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['ACADEMIC'], prefix: 'cp-admin' });
    return { course, l1, l2, student, admin };
  }
  type Ctx = Awaited<ReturnType<typeof setup>>;
  const upload = (c: Ctx, lessons: unknown, cookie = c.admin.cookie) => http().put(`/api/admin/courses/${c.course.id}/checkpoints`).set('Cookie', cookie).send({ lessons });
  const learn = async (c: Ctx) => (await http().get(`/api/learn/${c.course.slug}`).set('Cookie', c.student.cookie).expect(200)).body;
  const lessonOf = async (c: Ctx, id: string) => (await learn(c)).sessions.find((s: { id: string }) => s.id === id);
  const answer = (c: Ctx, id: string, option: number) => http().post(`/api/learn/${c.course.slug}/checkpoints/${id}/answer`).set('Cookie', c.student.cookie).send({ option });
  const watched = (c: Ctx, sessionId: string, sec: number) =>
    prisma.lessonWatch.upsert({
      where: { userId_sessionId: { userId: c.student.id, sessionId } },
      update: { positionSec: sec, durationSec: 600, watchedRanges: [[0, sec]], watchedSec: sec, maxReachedSec: sec },
      create: { userId: c.student.id, sessionId, positionSec: sec, durationSec: 600, watchedRanges: [[0, sec]], watchedSec: sec, maxReachedSec: sec },
    });

  it('admins upload each lesson’s questions; students never see which option is right', async () => {
    const c = await setup();
    // Only ACADEMIC admins.
    await upload(c, [{ lesson: 1, checkpoints: [q(120)] }], c.student.cookie).expect(403);
    await upload(c, [{ lesson: 9, checkpoints: [q(120)] }]).expect(400);
    await upload(c, [{ lesson: 1, checkpoints: [q(120), q(130)] }]).expect(400);
    const saved = (await upload(c, [{ lesson: 1, checkpoints: [q(300), q(120, 0, 'Because.')] }]).expect(200)).body;
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ lesson: 1, checkpoints: [{ atSec: 120, explanation: 'Because.', answered: 0, wrong: 0 }, { atSec: 300 }] });

    const lesson = await lessonOf(c, c.l1.id);
    expect(lesson.checkpoints).toEqual([
      { id: expect.any(String), atSec: 120, prompt: 'At 120?', options: ['A', 'B', 'C'], answered: false },
      { id: expect.any(String), atSec: 300, prompt: 'At 300?', options: ['A', 'B', 'C'], answered: false },
    ]);
    expect(JSON.stringify(lesson)).not.toContain('correct');
    expect((await lessonOf(c, c.l2.id)).checkpoints).toEqual([]);

    // A new upload replaces that lesson's questions only.
    await upload(c, [{ lesson: 2, checkpoints: [q(60)] }]).expect(200);
    await upload(c, [{ lesson: 1, checkpoints: [q(200)] }]).expect(200);
    expect((await lessonOf(c, c.l1.id)).checkpoints.map((x: { atSec: number }) => x.atSec)).toEqual([200]);
    expect((await lessonOf(c, c.l2.id)).checkpoints.map((x: { atSec: number }) => x.atSec)).toEqual([60]);
    // Remove one lesson's questions.
    const left = (await http().delete(`/api/admin/courses/${c.course.id}/checkpoints/${c.l2.id}`).set('Cookie', c.admin.cookie).expect(200)).body;
    expect(left.map((l: { lesson: number }) => l.lesson)).toEqual([1]);
    expect(await prisma.auditLog.count({ where: { entityId: c.course.id, action: { startsWith: 'course.checkpoints.' } } })).toBe(4);
  });

  it('accepts an answer only once the video reached the question; counts wrong tries; explains a right one', async () => {
    const c = await setup();
    await upload(c, [{ lesson: 1, checkpoints: [q(120, 1, 'B it is.'), q(400, 2)] }]).expect(200);
    const [first, second] = (await lessonOf(c, c.l1.id)).checkpoints;

    await answer(c, first.id, 1).expect(409);
    // A position the player reports is not watching: only the stretches played count.
    await http().put(`/api/learn/${c.course.slug}/sessions/${c.l1.id}/position`).set('Cookie', c.student.cookie).send({ positionSec: 600, durationSec: 600 }).expect(204);
    expect((await answer(c, first.id, 1).expect(409)).body.code).toBe('NOT_REACHED');
    await watched(c, c.l1.id, 100); // within the 30 s a save can lag behind
    expect((await answer(c, first.id, 0).expect(200)).body).toEqual({ correct: false, explanation: null, lessonCompleted: false });
    // No guessing the next option straight away: the 120 s to rewatch take 60 s at 2x (less 5 s).
    expect((await answer(c, first.id, 2).expect(409)).body.code).toBe('REWATCH_FIRST');
    const rewound = async () =>
      prisma.$executeRaw`UPDATE "LessonCheckpointAnswer" SET "updatedAt" = "updatedAt" - interval '56 seconds' WHERE "checkpointId" = ${first.id}`;
    await rewound();
    expect((await answer(c, first.id, 2).expect(200)).body.correct).toBe(false);
    await rewound();
    expect((await answer(c, first.id, 1).expect(200)).body).toEqual({ correct: true, explanation: 'B it is.', lessonCompleted: false });
    await answer(c, first.id, 7).expect(400);
    await answer(c, second.id, 2).expect(409);
    expect(await prisma.lessonCheckpointAnswer.findUnique({ where: { userId_checkpointId: { userId: c.student.id, checkpointId: first.id } } })).toMatchObject({ wrong: 2, correctAt: expect.any(Date) });
    // After a right answer, more tries change nothing.
    await answer(c, first.id, 0).expect(200);
    expect((await prisma.lessonCheckpointAnswer.findUniqueOrThrow({ where: { userId_checkpointId: { userId: c.student.id, checkpointId: first.id } } })).wrong).toBe(2);
    expect((await lessonOf(c, c.l1.id)).checkpoints.map((x: { answered: boolean }) => x.answered)).toEqual([true, false]);

    const stats = (await http().get(`/api/admin/courses/${c.course.id}/checkpoints`).set('Cookie', c.admin.cookie).expect(200)).body;
    expect(stats[0].checkpoints[0]).toMatchObject({ answered: 1, wrong: 2 });

    // Another course's question, or a question in a live course, is not found.
    const other = await setup(false);
    await prisma.lessonCheckpoint.create({ data: { sessionId: other.l1.id, atSec: 60, prompt: 'Q', options: [{ label: 'a', correct: true }, { label: 'b', correct: false }] } });
    const otherCp = await prisma.lessonCheckpoint.findFirstOrThrow({ where: { sessionId: other.l1.id } });
    await answer(c, otherCp.id, 0).expect(404);
    await http().post(`/api/learn/${other.course.slug}/checkpoints/${otherCp.id}/answer`).set('Cookie', other.student.cookie).send({ option: 0 }).expect(404);
    expect((await http().get(`/api/learn/${other.course.slug}`).set('Cookie', other.student.cookie).expect(200)).body.sessions[0].checkpoints).toEqual([]);
  });

  it('a lesson completes only once it was watched AND every question is answered', async () => {
    const c = await setup();
    await upload(c, [{ lesson: 1, checkpoints: [q(120), q(400)] }]).expect(200);
    const [first, second] = (await lessonOf(c, c.l1.id)).checkpoints;
    await watched(c, c.l1.id, 600);
    // Watched in full, but questions left: no completion, by the player's save or by asking.
    await http().put(`/api/learn/${c.course.slug}/sessions/${c.l1.id}/position`).set('Cookie', c.student.cookie).send({ positionSec: 600, durationSec: 600 }).expect(204);
    expect((await lessonOf(c, c.l1.id)).lessonCompletion).toBeNull();
    const refused = await http().put(`/api/learn/${c.course.slug}/sessions/${c.l1.id}/lesson-completion`).set('Cookie', c.student.cookie).send({ completed: true, source: 'WATCHED' }).expect(409);
    expect(refused.body.code).toBe('CHECKPOINTS_LEFT');

    expect((await answer(c, first.id, 1).expect(200)).body.lessonCompleted).toBe(false);
    expect((await answer(c, second.id, 1).expect(200)).body.lessonCompleted).toBe(true);
    expect(await lessonOf(c, c.l1.id)).toMatchObject({ lessonCompletion: 'WATCHED', completed: true });

    // Answered first, watched after: the player's save completes it.
    await upload(c, [{ lesson: 2, checkpoints: [q(60)] }]).expect(200);
    const [only] = (await lessonOf(c, c.l2.id)).checkpoints;
    await watched(c, c.l2.id, 90);
    expect((await answer(c, only.id, 1).expect(200)).body.lessonCompleted).toBe(false);
    await watched(c, c.l2.id, 600);
    await http().put(`/api/learn/${c.course.slug}/sessions/${c.l2.id}/position`).set('Cookie', c.student.cookie).send({ positionSec: 600, durationSec: 600 }).expect(204);
    expect((await lessonOf(c, c.l2.id)).lessonCompletion).toBe('WATCHED');

    // Watched in full and waiting only on a question the admin then removes: completed at once.
    await upload(c, [{ lesson: 1, checkpoints: [q(120)] }]).expect(200);
    await prisma.sessionProgress.deleteMany({ where: { userId: c.student.id, sessionId: c.l1.id } });
    expect((await lessonOf(c, c.l1.id)).lessonCompletion).toBeNull();
    await http().delete(`/api/admin/courses/${c.course.id}/checkpoints/${c.l1.id}`).set('Cookie', c.admin.cookie).expect(200);
    expect((await lessonOf(c, c.l1.id)).lessonCompletion).toBe('WATCHED');
  });

  it('records integrity signals once per 10 s and shows the counts to admins', async () => {
    const c = await setup();
    const signal = (kind: string, sessionId = c.l1.id, cookie = c.student.cookie) => http().post(`/api/learn/${c.course.slug}/integrity`).set('Cookie', cookie).send({ kind, sessionId });
    await signal('PAGE_LEFT_VIDEO').expect(204);
    await signal('PAGE_LEFT_VIDEO').expect(204); // within 10 s: the same signal
    await signal('PAGE_LEFT_QUESTION').expect(204);
    await signal('COPY_QUESTION', c.l2.id).expect(204);
    await signal('SOMETHING_ELSE').expect(400);
    await signal('PAGE_LEFT_VIDEO', 'nope').expect(404);
    // Not enrolled: refused.
    const other = await createUser(app, prisma, { prefix: 'cp-other' });
    await signal('PAGE_LEFT_VIDEO', c.l1.id, other.cookie).expect(403);
    expect(await prisma.integrityEvent.count({ where: { userId: c.student.id } })).toBe(3);

    const rows = (await http().get(`/api/admin/courses/${c.course.id}/enrollments`).set('Cookie', c.admin.cookie).expect(200)).body;
    expect(rows.find((r: { userId: string }) => r.userId === c.student.id).integrity).toEqual({ PAGE_LEFT_VIDEO: 1, PAGE_LEFT_QUESTION: 1, COPY_QUESTION: 1 });

    // A course that isn't self-paced records nothing.
    const live = await setup(false);
    await http().post(`/api/learn/${live.course.slug}/integrity`).set('Cookie', live.student.cookie).send({ kind: 'PAGE_LEFT_VIDEO', sessionId: live.l1.id }).expect(204);
    expect(await prisma.integrityEvent.count({ where: { userId: live.student.id } })).toBe(0);
  });
});
