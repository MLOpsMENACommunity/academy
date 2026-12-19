import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { createCourse, createTestApp, createUser } from './helpers';

const video = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const past = new Date('2026-08-16T16:00:00Z');

describe('self-paced courses (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  /** Two required videos, one optional video, one lesson with no video, and a required quiz (70%). */
  async function setup(opts: { quiz?: boolean; name?: boolean; selfPaced?: boolean } = {}) {
    const course = await createCourse(prisma, { requiresApproval: false });
    await prisma.course.update({
      where: { id: course.id },
      data: { selfPaced: opts.selfPaced ?? true },
    });
    const lesson = (order: number, recordingUrl: string | null, optional = false) =>
      prisma.courseSession.create({
        data: {
          courseId: course.id,
          order,
          titleEn: `L${order}`,
          titleAr: `د${order}`,
          startsAt: past,
          durationMin: 60,
          recordingUrl,
          optional,
        },
      });
    const required1 = await lesson(1, video('aaaaaaaaaaa'));
    const required2 = await lesson(2, video('bbbbbbbbbbb'));
    const optional = await lesson(3, video('ccccccccccc'), true);
    const noVideo = await lesson(4, null);
    const student = await createUser(app, prisma);
    await prisma.enrollment.create({ data: { userId: student.id, courseId: course.id } });
    await prisma.profile.update({
      where: { userId: student.id },
      data:
        opts.name === false ? { fullNameEn: '', fullNameAr: '' } : { fullNameEn: 'Sam Student' },
    });
    let quiz: { id: string; questionId: string; right: string; wrong: string } | null = null;
    if (opts.quiz !== false) {
      const a = await prisma.assessment.create({
        data: {
          courseId: course.id,
          type: 'QUIZ',
          status: 'PUBLISHED',
          titleEn: 'Final',
          titleAr: 'نهائي',
          maxPoints: 10,
          passPercent: 70,
          attemptsAllowed: 0,
          countsForCertificate: true,
          questions: {
            create: {
              kind: 'SINGLE',
              promptEn: 'Q',
              promptAr: 'س',
              weight: 1,
              order: 0,
              options: {
                create: [
                  { labelEn: 'Yes', labelAr: 'نعم', correct: true, order: 0 },
                  { labelEn: 'No', labelAr: 'لا', correct: false, order: 1 },
                ],
              },
            },
          },
        },
        include: { questions: { include: { options: true } } },
      });
      const q = a.questions[0]!;
      quiz = {
        id: a.id,
        questionId: q.id,
        right: q.options.find((o) => o.correct)!.id,
        wrong: q.options.find((o) => !o.correct)!.id,
      };
    }
    return { course, student, required1, required2, optional, noVideo, quiz };
  }

  type Ctx = Awaited<ReturnType<typeof setup>>;
  const put = (
    c: Ctx,
    sessionId: string,
    body: { completed: boolean; source: 'WATCHED' | 'MANUAL' | 'READ' },
    cookie = c.student.cookie,
  ) =>
    http()
      .put(`/api/learn/${c.course.slug}/sessions/${sessionId}/lesson-completion`)
      .set('Cookie', cookie)
      .send(body);
  const learn = async (c: Ctx) =>
    (await http().get(`/api/learn/${c.course.slug}`).set('Cookie', c.student.cookie).expect(200))
      .body;
  const certOf = (c: Ctx) =>
    prisma.certificate.findFirst({
      where: { enrollment: { userId: c.student.id, courseId: c.course.id } },
    });
  async function takeQuiz(c: Ctx, optionId: string) {
    const base = `/api/learn/${c.course.slug}/assessments/${c.quiz!.id}`;
    await http().post(`${base}/start`).set('Cookie', c.student.cookie).expect(200);
    await http()
      .post(`${base}/submit`)
      .set('Cookie', c.student.cookie)
      .send({ answers: { [c.quiz!.questionId]: [optionId] } })
      .expect(200);
  }
  /** As if the player had reported the whole 10-minute video as played. */
  const watched = (c: Ctx, sessionId: string, sec = 600) =>
    prisma.lessonWatch.upsert({
      where: { userId_sessionId: { userId: c.student.id, sessionId } },
      update: { positionSec: sec, durationSec: 600, watchedRanges: [[0, sec]], watchedSec: sec, maxReachedSec: sec },
      create: { userId: c.student.id, sessionId, positionSec: sec, durationSec: 600, watchedRanges: [[0, sec]], watchedSec: sec, maxReachedSec: sec },
    });
  const finish = async (c: Ctx, sessionId: string) => {
    await watched(c, sessionId);
    await put(c, sessionId, { completed: true, source: 'WATCHED' }).expect(204);
  };
  const finishRequired = async (c: Ctx) => {
    await finish(c, c.required1.id);
    await finish(c, c.required2.id);
  };
  const position = (c: Ctx, sessionId: string, body: Record<string, unknown>) =>
    http().put(`/api/learn/${c.course.slug}/sessions/${sessionId}/position`).set('Cookie', c.student.cookie).send(body);

  it('completes a lesson only once 95% of its video was watched, and refuses a manual tick', async () => {
    const c = await setup();
    await put(c, c.required1.id, { completed: true, source: 'MANUAL' }).expect(409);
    await put(c, c.required1.id, { completed: true, source: 'WATCHED' }).expect(409);
    await watched(c, c.required1.id, 569);
    await put(c, c.required1.id, { completed: true, source: 'WATCHED' }).expect(409);
    await watched(c, c.required1.id, 570);
    await put(c, c.required1.id, { completed: true, source: 'WATCHED' }).expect(204);
    let lesson = (await learn(c)).sessions.find((s: { id: string }) => s.id === c.required1.id);
    expect(lesson).toMatchObject({ completed: true, lessonCompletion: 'WATCHED', phase: 'ended', watch: { percent: 95, maxReachedSec: 570 } });

    await put(c, c.required1.id, { completed: false, source: 'WATCHED' }).expect(204);
    lesson = (await learn(c)).sessions.find((s: { id: string }) => s.id === c.required1.id);
    expect(lesson).toMatchObject({ completed: false, lessonCompletion: null });
    // A lesson with no video has nothing to watch.
    expect((await learn(c)).sessions.find((s: { id: string }) => s.id === c.noVideo.id).watch).toBeNull();
  });

  it('adds the stretches the player reports, no faster than 2x, and completes the lesson by itself', async () => {
    const c = await setup();
    await position(c, c.required1.id, { positionSec: 30, durationSec: 600, watched: [[0, 30]] }).expect(204);
    // Right away, 9 more minutes can't have been played: the stretch is ignored, the position kept.
    await position(c, c.required1.id, { positionSec: 590, durationSec: 600, watched: [[30, 590]] }).expect(204);
    let row = await prisma.lessonWatch.findUniqueOrThrow({ where: { userId_sessionId: { userId: c.student.id, sessionId: c.required1.id } } });
    expect(row).toMatchObject({ positionSec: 590, watchedSec: 30, maxReachedSec: 30 });
    // A shorter length reported later never makes it easier.
    await position(c, c.required1.id, { positionSec: 30, durationSec: 60 }).expect(204);
    expect((await prisma.lessonWatch.findUniqueOrThrow({ where: { userId_sessionId: { userId: c.student.id, sessionId: c.required1.id } } })).durationSec).toBe(600);

    // Five minutes later: 5 minutes at up to 2x is 10 minutes, so the rest counts.
    await prisma.$executeRaw`UPDATE "LessonWatch" SET "updatedAt" = now() - interval '5 minutes' WHERE "userId" = ${c.student.id} AND "sessionId" = ${c.required1.id}`;
    await position(c, c.required1.id, { positionSec: 600, durationSec: 600, watched: [[30, 600]] }).expect(204);
    row = await prisma.lessonWatch.findUniqueOrThrow({ where: { userId_sessionId: { userId: c.student.id, sessionId: c.required1.id } } });
    expect(row).toMatchObject({ watchedSec: 600, maxReachedSec: 600, watchedRanges: [[0, 600]] });
    const lesson = (await learn(c)).sessions.find((s: { id: string }) => s.id === c.required1.id);
    expect(lesson).toMatchObject({ lessonCompletion: 'WATCHED', watch: { percent: 100 } });

    // A live course's recording keeps only the position.
    const live = await setup({ selfPaced: false });
    await position(live, live.required1.id, { positionSec: 30, durationSec: 600, watched: [[0, 30]] }).expect(204);
    expect((await prisma.lessonWatch.findUniqueOrThrow({ where: { userId_sessionId: { userId: live.student.id, sessionId: live.required1.id } } })).watchedSec).toBe(0);
  });

  it('counts only required videos toward progress', async () => {
    const c = await setup();
    await finish(c, c.optional.id);
    expect((await learn(c)).progress).toEqual({ completed: 0, total: 2, percent: 0 });
    await finish(c, c.required1.id);
    expect((await learn(c)).progress).toEqual({ completed: 1, total: 2, percent: 50 });
  });

  it('plays a video the academy hosts like a YouTube lesson: a signed link, and it counts as required', async () => {
    const c = await setup();
    await prisma.courseSession.update({ where: { id: c.noVideo.id }, data: { videoKey: 'videos/lesson-4.mp4' } });
    // Free courses play YouTube only: no link even with a file set.
    expect((await learn(c)).sessions.find((s: { id: string }) => s.id === c.noVideo.id).hostedVideoUrl).toBeNull();
    await prisma.course.update({ where: { id: c.course.id }, data: { type: 'PAID' } });
    const body = await learn(c);
    const hosted = body.sessions.find((s: { id: string }) => s.id === c.noVideo.id);
    expect(hosted.hostedVideoUrl).toEqual(expect.stringContaining('videos/lesson-4.mp4'));
    expect(hosted.hostedVideoUrl).toEqual(expect.stringContaining('X-Amz-Signature='));
    expect(hosted.watch).toEqual({ percent: 0, maxReachedSec: 0 });
    expect(body.sessions.find((s: { id: string }) => s.id === c.required1.id).hostedVideoUrl).toBeNull();
    expect(body.progress.total).toBe(3);
    // Its position and watched stretches are saved like any video lesson.
    await http().put(`/api/learn/${c.course.slug}/sessions/${c.noVideo.id}/position`).set('Cookie', c.student.cookie).send({ positionSec: 10, durationSec: 600 }).expect(204);
  });

  it('completes a reading lesson only after it stayed open for its reading time, and counts it as required', async () => {
    const c = await setup();
    // 1,200 words: 2 minutes at skimming speed, 6 minutes to read.
    const text = `# Feature stores\n\n${'word '.repeat(1200)}`;
    await prisma.courseSession.update({ where: { id: c.noVideo.id }, data: { readingEn: text } });
    let body = await learn(c);
    let lesson = body.sessions.find((s: { id: string }) => s.id === c.noVideo.id);
    expect(lesson.reading).toEqual({ textEn: text, textAr: text, minutes: 7, minSeconds: 120, openedAt: null });
    expect(lesson.watch).toBeNull();
    expect(body.progress.total).toBe(3);
    // The course page says it is a reading, never its text.
    const pub = (await http().get(`/api/courses/${c.course.slug}`).expect(200)).body;
    expect(pub.sessions.find((s: { id: string }) => s.id === c.noVideo.id)).toMatchObject({ reading: true });
    expect(JSON.stringify(pub)).not.toContain('Feature stores');

    const opened = `/api/learn/${c.course.slug}/sessions/${c.noVideo.id}/reading-opened`;
    // Not opened yet, then opened just now: too soon either way.
    await put(c, c.noVideo.id, { completed: true, source: 'READ' }).expect(409);
    const first = (await http().post(opened).set('Cookie', c.student.cookie).expect(200)).body.openedAt;
    await put(c, c.noVideo.id, { completed: true, source: 'READ' }).expect(409);
    // Opening it again keeps the first time.
    expect((await http().post(opened).set('Cookie', c.student.cookie).expect(200)).body.openedAt).toBe(first);
    // A video's sources don't complete a reading.
    await prisma.lessonReading.update({ where: { userId_sessionId: { userId: c.student.id, sessionId: c.noVideo.id } }, data: { openedAt: new Date(Date.now() - 121_000) } });
    await put(c, c.noVideo.id, { completed: true, source: 'WATCHED' }).expect(409);
    await put(c, c.noVideo.id, { completed: true, source: 'MANUAL' }).expect(409);
    await put(c, c.noVideo.id, { completed: true, source: 'READ' }).expect(204);
    body = await learn(c);
    lesson = body.sessions.find((s: { id: string }) => s.id === c.noVideo.id);
    expect(lesson).toMatchObject({ completed: true, lessonCompletion: 'READ' });
    expect(body.progress).toEqual({ completed: 1, total: 3, percent: 33 });

    // READ never completes a video, and a video lesson is not a reading.
    await watched(c, c.required1.id);
    await put(c, c.required1.id, { completed: true, source: 'READ' }).expect(409);
    await http().post(`/api/learn/${c.course.slug}/sessions/${c.required1.id}/reading-opened`).set('Cookie', c.student.cookie).expect(409);
    // The certificate needs the reading too: videos and quiz alone are not enough.
    await put(c, c.noVideo.id, { completed: false, source: 'READ' }).expect(204);
    await finishRequired(c);
    await takeQuiz(c, c.quiz!.right);
    expect(await certOf(c)).toBeNull();
    await put(c, c.noVideo.id, { completed: true, source: 'READ' }).expect(204);
    expect((await certOf(c))?.kind).toBe('ATTENDANCE');
  });

  it('saves a reading lesson from the admin form with its reading time as its length', async () => {
    const c = await setup({ quiz: false });
    const admin = await createUser(app, prisma, { role: 'ADMIN' });
    const base = { titleEn: 'Read me', titleAr: 'اقرأني', startsAt: past.toISOString(), durationMin: 90, readingEn: 'word '.repeat(450) };
    const res = await http().post(`/api/admin/courses/${c.course.id}/sessions`).set('Cookie', admin.cookie).send(base).expect(201);
    expect(res.body).toMatchObject({ readingEn: base.readingEn.trim(), readingAr: null, durationMin: 3 });
    // A reading has no video, and Arabic text needs the English one.
    await http().post(`/api/admin/courses/${c.course.id}/sessions`).set('Cookie', admin.cookie).send({ ...base, recordingUrl: video('ddddddddddd') }).expect(400);
    await http().post(`/api/admin/courses/${c.course.id}/sessions`).set('Cookie', admin.cookie).send({ ...base, readingEn: null, readingAr: 'نص' }).expect(400);
    // Saving it again with its stored length (3 minutes) works; a video still needs 15.
    const url = `/api/admin/courses/${c.course.id}/sessions/${res.body.id}`;
    await http().put(url).set('Cookie', admin.cookie).send({ ...base, durationMin: 3, titleEn: 'Read me again' }).expect(200);
    await http().put(url).set('Cookie', admin.cookie).send({ ...base, durationMin: 3, readingEn: null }).expect(400);
    // A lesson with an uploaded video can't become a reading.
    await prisma.courseSession.update({ where: { id: c.required1.id }, data: { recordingUrl: null, videoKey: `videos/${c.required1.id}.mp4` } });
    await http().put(`/api/admin/courses/${c.course.id}/sessions/${c.required1.id}`).set('Cookie', admin.cookie).send(base).expect(400);
  });

  it('splits one long video into parts: the admin sets start and end, the part is the whole lesson', async () => {
    const c = await setup({ quiz: false });
    const admin = await createUser(app, prisma, { role: 'ADMIN' });
    const base = { titleEn: 'Session 3, part 2', titleAr: 'الجلسة 3، الجزء 2', startsAt: past.toISOString(), durationMin: 90, recordingUrl: video('aaaaaaaaaaa') };
    // A 20-minute part: its length is the part's, below the 15-minute minimum of a whole video too.
    const res = await http().post(`/api/admin/courses/${c.course.id}/sessions`).set('Cookie', admin.cookie).send({ ...base, videoStartSec: 1800, videoEndSec: 3000 }).expect(201);
    expect(res.body).toMatchObject({ videoStartSec: 1800, videoEndSec: 3000, durationMin: 20 });
    const short = await http().post(`/api/admin/courses/${c.course.id}/sessions`).set('Cookie', admin.cookie).send({ ...base, durationMin: 1, videoStartSec: 0, videoEndSec: 600 }).expect(201);
    expect(short.body).toMatchObject({ videoStartSec: null, videoEndSec: 600, durationMin: 10 });
    // An end before (or right after) the start, and a reading with a part, are refused.
    await http().post(`/api/admin/courses/${c.course.id}/sessions`).set('Cookie', admin.cookie).send({ ...base, videoStartSec: 600, videoEndSec: 630 }).expect(400);
    await http().post(`/api/admin/courses/${c.course.id}/sessions`).set('Cookie', admin.cookie).send({ ...base, recordingUrl: null, readingEn: 'word '.repeat(100), videoEndSec: 600 }).expect(400);

    const lesson = (await learn(c)).sessions.find((s: { id: string }) => s.id === res.body.id);
    expect(lesson).toMatchObject({ clip: { startSec: 1800, endSec: 3000 }, durationMin: 20 });
    // The player reports the whole video's length: the part's (1,200 s) counts for the 95% rule.
    await prisma.lessonWatch.create({ data: { userId: c.student.id, sessionId: res.body.id, positionSec: 0, durationSec: 5400, updatedAt: new Date(Date.now() - 20 * 60_000) } });
    await position(c, res.body.id, { positionSec: 1140, durationSec: 5400, watched: [[0, 1140]] }).expect(204);
    const row = await prisma.lessonWatch.findUniqueOrThrow({ where: { userId_sessionId: { userId: c.student.id, sessionId: res.body.id } } });
    expect(row).toMatchObject({ durationSec: 1200, watchedSec: 1140 });
    expect((await learn(c)).sessions.find((s: { id: string }) => s.id === res.body.id)).toMatchObject({ lessonCompletion: 'WATCHED', watch: { percent: 95 } });
    // A whole-video lesson has no part.
    expect((await learn(c)).sessions.find((s: { id: string }) => s.id === c.required1.id).clip).toBeNull();
  });

  it('refuses a lesson with no video, a live course, a stranger and an invalid source', async () => {
    const c = await setup();
    await put(c, c.noVideo.id, { completed: true, source: 'MANUAL' }).expect(409);
    await http()
      .put(`/api/learn/${c.course.slug}/sessions/${c.required1.id}/lesson-completion`)
      .set('Cookie', c.student.cookie)
      .send({ completed: true, source: 'OTHER' })
      .expect(400);
    const stranger = await createUser(app, prisma);
    await put(c, c.required1.id, { completed: true, source: 'MANUAL' }, stranger.cookie).expect(
      403,
    );

    const live = await setup({ selfPaced: false });
    await put(live, live.required1.id, { completed: true, source: 'MANUAL' }).expect(409);
  });

  it('issues the attendance certificate as soon as the quiz is passed after the videos', async () => {
    const c = await setup();
    await finishRequired(c);
    expect(await certOf(c)).toBeNull();
    await takeQuiz(c, c.quiz!.wrong);
    expect(await certOf(c)).toBeNull();
    await takeQuiz(c, c.quiz!.right);
    expect(await certOf(c)).toMatchObject({
      kind: 'ATTENDANCE',
      issuedById: null,
      nameOnCertificate: 'Sam Student',
    });
    const view = await http()
      .get(`/api/certificates/${(await certOf(c))!.serial}`)
      .expect(200);
    expect(view.body.kind).toBe('ATTENDANCE');
  });

  it('issues it when the last video is finished after the quiz, and does not need the optional one', async () => {
    const c = await setup();
    await takeQuiz(c, c.quiz!.right);
    await finish(c, c.required1.id);
    expect(await certOf(c)).toBeNull();
    await finish(c, c.required2.id);
    expect((await certOf(c))?.kind).toBe('ATTENDANCE');
  });

  it('never issues on watching alone: a course with no required quiz gives no certificate', async () => {
    const c = await setup({ quiz: false });
    await finishRequired(c);
    expect(await certOf(c)).toBeNull();
    const card = (
      await http()
        .get(`/api/learn/${c.course.slug}/certificate`)
        .set('Cookie', c.student.cookie)
        .expect(200)
    ).body;
    expect(card).toMatchObject({
      selfPaced: true,
      eligibility: { eligible: false },
      certificate: null,
    });
  });

  it('ignores completions that did not come from the lesson player', async () => {
    const c = await setup();
    await prisma.sessionProgress.createMany({
      data: [c.required1, c.required2].map((s) => ({ userId: c.student.id, sessionId: s.id })),
    });
    await prisma.sessionAttendance.create({
      data: {
        userId: c.student.id,
        sessionId: c.required2.id,
        minutes: 60,
        percent: 100,
        status: 'PRESENT',
        source: 'MANUAL',
      },
    });
    await takeQuiz(c, c.quiz!.right);
    expect(await certOf(c)).toBeNull();
    expect((await learn(c)).progress.completed).toBe(0);
  });

  it('issues a certificate held back by a missing name once the name is added and the course is opened', async () => {
    const c = await setup({ name: false });
    await finishRequired(c);
    await takeQuiz(c, c.quiz!.right);
    expect(await certOf(c)).toBeNull();
    await prisma.profile.update({
      where: { userId: c.student.id },
      data: { fullNameEn: 'Late Name' },
    });
    const card = (
      await http()
        .get(`/api/learn/${c.course.slug}/certificate`)
        .set('Cookie', c.student.cookie)
        .expect(200)
    ).body;
    expect(card.certificate).toMatchObject({ nameOnCertificate: 'Late Name', status: 'VALID' });
  });

  it('needs 80% on every required quiz, even below a lower pass mark, and no course feedback', async () => {
    const c = await setup({ quiz: false });
    const options = {
      create: [
        { labelEn: 'Yes', labelAr: 'نعم', correct: true, order: 0 },
        { labelEn: 'No', labelAr: 'لا', correct: false, order: 1 },
      ],
    };
    const a = await prisma.assessment.create({
      data: {
        courseId: c.course.id,
        type: 'QUIZ',
        status: 'PUBLISHED',
        titleEn: 'Four questions',
        titleAr: 'أربعة أسئلة',
        maxPoints: 4,
        passPercent: 70,
        attemptsAllowed: 0,
        countsForCertificate: true,
        questions: {
          create: [0, 1, 2, 3].map((order) => ({
            kind: 'SINGLE' as const,
            promptEn: `Q${order}`,
            promptAr: `س${order}`,
            weight: 1,
            order,
            options,
          })),
        },
      },
      include: { questions: { include: { options: true } } },
    });
    const answer = async (right: number) => {
      const base = `/api/learn/${c.course.slug}/assessments/${a.id}`;
      await http().post(`${base}/start`).set('Cookie', c.student.cookie).expect(200);
      const answers = Object.fromEntries(
        a.questions.map((q, i) => [q.id, [q.options.find((o) => o.correct === i < right)!.id]]),
      );
      await http()
        .post(`${base}/submit`)
        .set('Cookie', c.student.cookie)
        .send({ answers })
        .expect(200);
    };
    await finishRequired(c);
    await answer(3); // 75%: passes the quiz's own 70%, not the certificate's 80%
    expect(await certOf(c)).toBeNull();
    const card = (
      await http()
        .get(`/api/learn/${c.course.slug}/certificate`)
        .set('Cookie', c.student.cookie)
        .expect(200)
    ).body;
    expect(card.eligibility).toMatchObject({
      eligible: false,
      assessments: { required: 1, passed: 0, ok: false },
    });
    expect(card.eligibility).not.toHaveProperty('feedback');
    await answer(4);
    expect((await certOf(c))?.kind).toBe('ATTENDANCE');
  });

  it('raises a self-paced quiz pass mark below 80% when it is saved', async () => {
    const c = await setup({ quiz: false });
    const admin = await createUser(app, prisma, { role: 'ADMIN', prefix: 'pass-mark-admin' });
    const body = {
      type: 'QUIZ',
      status: 'DRAFT',
      titleEn: 'Check',
      maxPoints: 10,
      passPercent: 60,
      countsForCertificate: true,
      attemptsAllowed: 2,
      revealAnswers: 'AFTER_SUBMIT',
      questions: [
        {
          kind: 'SINGLE',
          promptEn: 'Q',
          weight: 1,
          options: [
            { labelEn: 'Yes', correct: true },
            { labelEn: 'No', correct: false },
          ],
        },
      ],
    };
    const res = await http()
      .post(`/api/admin/courses/${c.course.id}/assessments`)
      .set('Cookie', admin.cookie)
      .send(body);
    expect(res.status).toBe(201);
    expect(res.body.passPercent).toBe(80);
    const higher = await http()
      .post(`/api/admin/courses/${c.course.id}/assessments`)
      .set('Cookie', admin.cookie)
      .send({ ...body, passPercent: 90 })
      .expect(201);
    expect(higher.body.passPercent).toBe(90);
  });

  describe('testimonials', () => {
    const text = 'This course changed how I ship models to production.';
    const say = (c: Ctx, body: Record<string, unknown>, cookie = c.student.cookie) =>
      http().put(`/api/learn/${c.course.slug}/testimonial`).set('Cookie', cookie).send(body);
    const publicList = async (c: Ctx) =>
      (await http().get(`/api/courses/${c.course.slug}`).expect(200)).body.testimonials;
    const admin = () => createUser(app, prisma, { role: 'ADMIN', prefix: 'testimonial-admin' });
    const base = (c: Ctx) => `/api/admin/courses/${c.course.id}/testimonials`;

    it('needs consent, real text and an enrolment in a self-paced course', async () => {
      const c = await setup();
      await say(c, { body: text, consent: false }).expect(400);
      await say(c, { body: 'too short', consent: true }).expect(400);
      await say(c, { body: text, consent: true }, (await createUser(app, prisma)).cookie).expect(
        403,
      );
      const live = await setup({ selfPaced: false });
      await say(live, { body: text, consent: true }).expect(409);
    });

    it('is public only once approved, with the name and the words only', async () => {
      const c = await setup();
      const a = await admin();
      await say(c, { body: text, consent: true }).expect(204);
      expect(await publicList(c)).toEqual([]);
      expect((await learn(c)).testimonial).toEqual({ body: text, rating: null, status: 'PENDING' });

      await http().get(base(c)).set('Cookie', c.student.cookie).expect(403);
      const [row] = (await http().get(base(c)).set('Cookie', a.cookie).expect(200)).body;
      await http()
        .put(`${base(c)}/${row.id}/review`)
        .set('Cookie', c.student.cookie)
        .send({ status: 'APPROVED' })
        .expect(403);
      await http()
        .put(`${base(c)}/${row.id}/review`)
        .set('Cookie', a.cookie)
        .send({ status: 'APPROVED' })
        .expect(204);
      expect(await publicList(c)).toEqual([
        { id: row.id, name: 'Sam Student', nameAr: null, body: text, rating: null },
      ]);
      expect(
        await prisma.auditLog.count({
          where: { action: 'testimonial.reviewed', entityId: row.id },
        }),
      ).toBe(1);

      // An edit goes back to review and leaves the site.
      await say(c, { body: `${text} Edited.`, consent: true }).expect(204);
      expect(await publicList(c)).toEqual([]);
      expect((await learn(c)).testimonial.status).toBe('PENDING');
    });

    it('can be withdrawn, and a review cannot reach another course', async () => {
      const c = await setup();
      const other = await setup();
      const a = await admin();
      await say(c, { body: text, consent: true }).expect(204);
      const [row] = (await http().get(base(c)).set('Cookie', a.cookie).expect(200)).body;
      await http()
        .put(`${base(other)}/${row.id}/review`)
        .set('Cookie', a.cookie)
        .send({ status: 'APPROVED' })
        .expect(404);
      await http()
        .put(`${base(c)}/${row.id}/review`)
        .set('Cookie', a.cookie)
        .send({ status: 'APPROVED' })
        .expect(204);
      await http()
        .delete(`/api/learn/${c.course.slug}/testimonial`)
        .set('Cookie', c.student.cookie)
        .expect(204);
      expect(await publicList(c)).toEqual([]);
      expect(await prisma.testimonial.count({ where: { courseId: c.course.id } })).toBe(0);
    });

    it('is not needed for the certificate', async () => {
      const c = await setup();
      await finishRequired(c);
      await takeQuiz(c, c.quiz!.right);
      expect((await certOf(c))?.kind).toBe('ATTENDANCE');
      expect(await prisma.testimonial.count({ where: { courseId: c.course.id } })).toBe(0);
    });
  });

  it('keeps the videos behind enrolment even with public recordings ticked', async () => {
    const c = await setup();
    await prisma.course.update({ where: { id: c.course.id }, data: { publicRecordings: true } });
    const page = (await http().get(`/api/courses/${c.course.slug}`).expect(200)).body;
    expect(page.publicRecordings).toBe(false);
    expect(page.sessions.map((s: { recordingUrl: string | null }) => s.recordingUrl)).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(await learn(c)).toMatchObject({ selfPaced: true });
  });

  it('leaves live courses as they were: same rule, completion certificates, no automatic issue', async () => {
    const c = await setup({ selfPaced: false });
    await prisma.course.update({
      where: { id: c.course.id },
      data: { certMinSessionsPercent: null },
    });
    await takeQuiz(c, c.quiz!.right);
    expect(await certOf(c)).toBeNull();
    expect((await learn(c)).selfPaced).toBe(false);
  });
});
