import type { NestExpressApplication } from '@nestjs/platform-express';
import { PLACEMENT_DOMAIN_INFO, PLACEMENT_MIN_PER_LEVEL, PLACEMENT_TEST_LENGTH, parsePlacementSheet } from '@academy/shared';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, createUser } from './helpers';

/** `perLevel` questions at each level; the first option is always the right one. */
function sheet(domain: string, perLevel: number): string[][] {
  const rows = [['domain', 'level', 'subtopic', 'question', 'option1', 'option2', 'correct', 'explanation']];
  for (let level = 1; level <= 4; level++)
    for (let i = 0; i < perLevel; i++) rows.push([domain, String(level), `Sub ${i % 2}`, `${domain} L${level} #${i}`, 'right', 'wrong', '1', 'Because.']);
  return rows;
}

describe('placement test (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  let student: { id: string; cookie: string };
  let other: { id: string; cookie: string };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    const admin = await createUser(app, prisma, { role: 'ADMIN', adminPermissions: ['ACADEMIC'], prefix: 'placement-t-admin' });
    student = await createUser(app, prisma, { prefix: 'placement-t-student' });
    other = await createUser(app, prisma, { prefix: 'placement-t-other' });
    await prisma.placementQuestion.deleteMany({});
    const questions = [...parsePlacementSheet(sheet('NLP_LLMS', PLACEMENT_MIN_PER_LEVEL)).questions, ...parsePlacementSheet(sheet('MLOPS', 2)).questions];
    await http().post('/api/admin/placement/import').set('Cookie', admin.cookie).send({ mode: 'ADD', questions }).expect(200);
    // Self-rating 4 for the NLP skill: the test starts at level 3.
    const profile = await prisma.profile.findUniqueOrThrow({ where: { userId: student.id } });
    await prisma.skillRating.create({ data: { profileId: profile.id, skill: PLACEMENT_DOMAIN_INFO.NLP_LLMS.skill, level: 4 } });
  });
  afterAll(async () => {
    await prisma.placementAttempt.deleteMany({});
    await prisma.placementQuestion.deleteMany({});
    await app.close();
  });

  const levelOf = (prompt: string) => Number(/ L(\d) /.exec(prompt)![1]);

  it('lists domains and refuses ones without enough questions', async () => {
    const home = await http().get('/api/placement').set('Cookie', student.cookie).expect(200);
    const nlp = home.body.domains.find((d: { domain: string }) => d.domain === 'NLP_LLMS');
    const mlops = home.body.domains.find((d: { domain: string }) => d.domain === 'MLOPS');
    expect(nlp).toEqual({ domain: 'NLP_LLMS', ready: true, inProgressId: null, last: null, retakeAt: null });
    expect(mlops.ready).toBe(false);
    expect((await http().post('/api/placement/MLOPS/start').set('Cookie', student.cookie).expect(409)).body.code).toBe('NOT_READY');
    await http().post('/api/placement/NOPE/start').set('Cookie', student.cookie).expect(404);
    await http().get('/api/placement').expect(401);
  });

  it('runs an adaptive test to a result, one question at a time', async () => {
    let r = await http().post('/api/placement/NLP_LLMS/start').set('Cookie', student.cookie).expect(200);
    expect(r.body.status).toBe('IN_PROGRESS');
    const id: string = r.body.step.attemptId;
    expect(levelOf(r.body.step.question.promptEn)).toBe(3);
    // No answer key while the test runs.
    expect(JSON.stringify(r.body)).not.toContain('correct');
    // Start again resumes the same attempt and question.
    const again = await http().post('/api/placement/NLP_LLMS/start').set('Cookie', student.cookie).expect(200);
    expect(again.body.step).toMatchObject({ attemptId: id, index: 0, question: r.body.step.question });

    // Someone else can't see or answer it.
    await http().get(`/api/placement/attempts/${id}`).set('Cookie', other.cookie).expect(404);
    await http().post(`/api/placement/attempts/${id}/answer`).set('Cookie', other.cookie).send({ index: 0, chosen: ['0'], confidence: 'SURE' }).expect(404);

    // Leaving the page twice in a row counts once.
    await http().post(`/api/placement/attempts/${id}/integrity`).set('Cookie', student.cookie).send({ kind: 'PAGE_LEFT_QUESTION' }).expect(204);
    await http().post(`/api/placement/attempts/${id}/integrity`).set('Cookie', student.cookie).send({ kind: 'PAGE_LEFT_QUESTION' }).expect(204);

    const levels: number[] = [];
    for (let i = 0; i < PLACEMENT_TEST_LENGTH; i++) {
      levels.push(levelOf(r.body.step.question.promptEn));
      // Wrong (and sure) on the 3rd question, right on the rest.
      const chosen = i === 2 ? ['1'] : ['0'];
      r = await http()
        .post(`/api/placement/attempts/${id}/answer`)
        .set('Cookie', student.cookie)
        .send({ index: i, chosen, confidence: i === 2 ? 'SURE' : 'THINK' })
        .expect(200);
      if (i === 0) {
        // A repeated click on the same question is refused.
        const stale = await http().post(`/api/placement/attempts/${id}/answer`).set('Cookie', student.cookie).send({ index: 0, chosen: ['0'], confidence: 'SURE' }).expect(409);
        expect(stale.body.code).toBe('STALE');
      }
    }
    // 3 → two right → 4 → wrong → 3 → two right → 4 …
    expect(levels.slice(0, 4)).toEqual([3, 3, 4, 3]);
    expect(r.body.status).toBe('DONE');
    const result = r.body.result;
    expect(result).toMatchObject({ attemptId: id, domain: 'NLP_LLMS', answered: 12, score: 92, selfRating: 4, timedOut: false, integrity: { PAGE_LEFT_QUESTION: 1 } });
    expect(result.level).toBeGreaterThanOrEqual(3);
    expect(result.matrix.sureWrong).toBe(1);
    expect(result.subtopics[0].status).toBe('MISCONCEPTION');
    expect(result.review[2]).toMatchObject({ correct: false, chosen: ['1'], confidence: 'SURE', explanationEn: 'Because.' });
    expect(result.review[2].options[0]).toMatchObject({ id: '0', labelEn: 'right', correct: true });

    // Finished: no more answers, no retake for 30 days, the home page shows the result.
    expect((await http().post(`/api/placement/attempts/${id}/answer`).set('Cookie', student.cookie).send({ index: 0, chosen: ['0'], confidence: 'SURE' }).expect(409)).body.code).toBe('FINISHED');
    const retake = await http().post('/api/placement/NLP_LLMS/start').set('Cookie', student.cookie).expect(409);
    expect(retake.body.code).toBe('RETAKE_LATER');
    const home = await http().get('/api/placement').set('Cookie', student.cookie).expect(200);
    const nlp = home.body.domains.find((d: { domain: string }) => d.domain === 'NLP_LLMS');
    expect(nlp.last).toMatchObject({ attemptId: id, level: result.level, score: 92 });
    expect(nlp.retakeAt).toBe(result.retakeAt);
  });

  it('closes an attempt at the time limit with the answers given', async () => {
    let r = await http().post('/api/placement/NLP_LLMS/start').set('Cookie', other.cookie).expect(200);
    const id: string = r.body.step.attemptId;
    // No self-rating: starts at junior.
    expect(levelOf(r.body.step.question.promptEn)).toBe(2);
    r = await http().post(`/api/placement/attempts/${id}/answer`).set('Cookie', other.cookie).send({ index: 0, chosen: ['0'], confidence: 'GUESS' }).expect(200);
    await prisma.placementAttempt.update({ where: { id }, data: { startedAt: new Date(Date.now() - 50 * 60_000) } });
    r = await http().get(`/api/placement/attempts/${id}`).set('Cookie', other.cookie).expect(200);
    expect(r.body.status).toBe('DONE');
    expect(r.body.result).toMatchObject({ answered: 1, score: 100, timedOut: true, calibration: null });
    expect(r.body.result.matrix.unsureRight).toBe(1);
  });

  it('gives the latest result per domain for the roadmap', async () => {
    const r = await http().get('/api/placement/roadmap').set('Cookie', student.cookie).expect(200);
    expect(r.body.weeklyHours).toBeNull();
    expect(r.body.ready).toEqual(['NLP_LLMS']);
    expect(r.body.results).toHaveLength(1);
    expect(r.body.results[0]).toMatchObject({ domain: 'NLP_LLMS' });
    expect(r.body.results[0].subtopics.map((s: { subtopic: string }) => s.subtopic).sort()).toEqual(['Sub 0', 'Sub 1']);
    const fresh = await createUser(app, prisma, { prefix: 'placement-t-roadmap' });
    expect((await http().get('/api/placement/roadmap').set('Cookie', fresh.cookie).expect(200)).body.results).toEqual([]);
    await http().get('/api/placement/roadmap').expect(401);
  });

  it('drops an attempt that timed out without any answer (no result, no 30-day wait)', async () => {
    const fresh = await createUser(app, prisma, { prefix: 'placement-t-empty' });
    const r = await http().post('/api/placement/NLP_LLMS/start').set('Cookie', fresh.cookie).expect(200);
    const id: string = r.body.step.attemptId;
    // Two different signals at the same moment are both counted.
    await Promise.all([
      http().post(`/api/placement/attempts/${id}/integrity`).set('Cookie', fresh.cookie).send({ kind: 'PAGE_LEFT_QUESTION' }).expect(204),
      http().post(`/api/placement/attempts/${id}/integrity`).set('Cookie', fresh.cookie).send({ kind: 'COPY_QUESTION' }).expect(204),
    ]);
    expect(await prisma.placementAttempt.findUniqueOrThrow({ where: { id } })).toMatchObject({ pageLeftCount: 1, copyCount: 1 });
    await prisma.placementAttempt.update({ where: { id }, data: { startedAt: new Date(Date.now() - 50 * 60_000) } });
    expect((await http().get(`/api/placement/attempts/${id}`).set('Cookie', fresh.cookie).expect(404)).body.code).toBe('EXPIRED');
    const home = await http().get('/api/placement').set('Cookie', fresh.cookie).expect(200);
    expect(home.body.domains.find((d: { domain: string }) => d.domain === 'NLP_LLMS')).toMatchObject({ inProgressId: null, last: null, retakeAt: null });
    await http().post('/api/placement/NLP_LLMS/start').set('Cookie', fresh.cookie).expect(200);
  });

  it('rejects bad answers', async () => {
    const fresh = await createUser(app, prisma, { prefix: 'placement-t-bad' });
    const r = await http().post('/api/placement/NLP_LLMS/start').set('Cookie', fresh.cookie).expect(200);
    const id: string = r.body.step.attemptId;
    await http().post(`/api/placement/attempts/${id}/answer`).set('Cookie', fresh.cookie).send({ index: 0, chosen: ['5'], confidence: 'SURE' }).expect(400);
    await http().post(`/api/placement/attempts/${id}/answer`).set('Cookie', fresh.cookie).send({ index: 0, chosen: ['0', '1'], confidence: 'SURE' }).expect(400);
    await http().post(`/api/placement/attempts/${id}/answer`).set('Cookie', fresh.cookie).send({ index: 0, chosen: ['0'] }).expect(400);
    await http().post(`/api/placement/attempts/${id}/integrity`).set('Cookie', fresh.cookie).send({ kind: 'OTHER' }).expect(400);
  });
});
