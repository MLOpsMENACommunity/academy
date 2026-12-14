import type { NestExpressApplication } from '@nestjs/platform-express';
import { parsePlacementSheet, PLACEMENT_MIN_PER_LEVEL } from '@academy/shared';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, createUser } from './helpers';

/** Rows for one domain: `perLevel` single-choice questions at each level 1–4. */
function sheet(domain: string, perLevel: number, prefix = 'Q'): string[][] {
  const rows = [
    ['domain', 'level', 'subtopic', 'question', 'option1', 'option2', 'correct', 'explanation'],
  ];
  for (let level = 1; level <= 4; level++) {
    for (let i = 0; i < perLevel; i++)
      rows.push([
        domain,
        String(level),
        `Sub ${i % 2}`,
        `${prefix} ${domain} L${level} #${i}`,
        'right',
        'wrong',
        '1',
        'Because.',
      ]);
  }
  return rows;
}

describe('placement question bank (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  let admin: { cookie: string };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    admin = await createUser(app, prisma, {
      role: 'ADMIN',
      adminPermissions: ['ACADEMIC'],
      prefix: 'placement-admin',
    });
    await prisma.placementQuestion.deleteMany({});
  });
  afterAll(async () => {
    await prisma.placementQuestion.deleteMany({});
    await app.close();
  });

  const importRows = (rows: string[][], mode: 'ADD' | 'REPLACE') =>
    http()
      .post('/api/admin/placement/import')
      .set('Cookie', admin.cookie)
      .send({ mode, questions: parsePlacementSheet(rows).questions });

  it('imports, reports coverage, replaces per domain and lists', async () => {
    const added = await importRows(
      [...sheet('NLP_LLMS', PLACEMENT_MIN_PER_LEVEL), ...sheet('MLOPS', 2).slice(1)],
      'ADD',
    ).expect(200);
    expect(added.body).toEqual({ added: PLACEMENT_MIN_PER_LEVEL * 4 + 8, removed: 0 });

    let overview = await http().get('/api/admin/placement').set('Cookie', admin.cookie).expect(200);
    const nlp = overview.body.domains.find((d: { domain: string }) => d.domain === 'NLP_LLMS');
    const mlops = overview.body.domains.find((d: { domain: string }) => d.domain === 'MLOPS');
    expect(nlp).toMatchObject({ byLevel: Array(4).fill(PLACEMENT_MIN_PER_LEVEL), ready: true });
    expect(mlops).toMatchObject({ byLevel: [2, 2, 2, 2], active: 8, ready: false });

    // REPLACE touches only the domains in the upload.
    const replaced = await importRows(sheet('MLOPS', 1, 'New'), 'REPLACE').expect(200);
    expect(replaced.body).toEqual({ added: 4, removed: 8 });
    const list = await http()
      .get('/api/admin/placement/questions?domain=MLOPS')
      .set('Cookie', admin.cookie)
      .expect(200);
    expect(list.body.map((q: { promptEn: string }) => q.promptEn)).toEqual([
      'New MLOPS L1 #0',
      'New MLOPS L2 #0',
      'New MLOPS L3 #0',
      'New MLOPS L4 #0',
    ]);
    expect(list.body[0]).toMatchObject({
      level: 1,
      subtopic: 'Sub 0',
      kind: 'SINGLE',
      options: [
        { labelEn: 'right', correct: true },
        { labelEn: 'wrong', correct: false },
      ],
      active: true,
    });
    expect(await prisma.placementQuestion.count({ where: { domain: 'NLP_LLMS' } })).toBe(
      PLACEMENT_MIN_PER_LEVEL * 4,
    );

    // Deactivate one NLP question: the domain is no longer ready.
    const all = await http()
      .get('/api/admin/placement/questions')
      .set('Cookie', admin.cookie)
      .expect(200);
    expect(all.body).toHaveLength(PLACEMENT_MIN_PER_LEVEL * 4 + 4);
    const one = all.body.find((q: { domain: string }) => q.domain === 'NLP_LLMS');
    await http()
      .patch(`/api/admin/placement/questions/${one.id}`)
      .set('Cookie', admin.cookie)
      .send({ active: false })
      .expect(200);
    overview = await http().get('/api/admin/placement').set('Cookie', admin.cookie).expect(200);
    expect(
      overview.body.domains.find((d: { domain: string }) => d.domain === 'NLP_LLMS'),
    ).toMatchObject({ inactive: 1, ready: false });

    await http()
      .delete(`/api/admin/placement/questions/${one.id}`)
      .set('Cookie', admin.cookie)
      .expect(204);
    await http()
      .delete(`/api/admin/placement/questions/${one.id}`)
      .set('Cookie', admin.cookie)
      .expect(404);
    await http()
      .get('/api/admin/placement/questions?domain=COOKING')
      .set('Cookie', admin.cookie)
      .expect(400);
  });

  it('rejects invalid uploads whole', async () => {
    await http()
      .post('/api/admin/placement/import')
      .set('Cookie', admin.cookie)
      .send({
        mode: 'ADD',
        questions: [
          {
            domain: 'MLOPS',
            level: 5,
            question: {
              kind: 'SINGLE',
              promptEn: 'x',
              weight: 1,
              options: [
                { labelEn: 'a', correct: true },
                { labelEn: 'b', correct: false },
              ],
            },
          },
        ],
      })
      .expect(400);
    await http()
      .post('/api/admin/placement/import')
      .set('Cookie', admin.cookie)
      .send({ mode: 'ADD', questions: [] })
      .expect(400);
  });

  it('only ACADEMIC admins manage the bank', async () => {
    const finance = await createUser(app, prisma, {
      role: 'ADMIN',
      adminPermissions: ['FINANCE'],
      prefix: 'placement-finance',
    });
    const student = await createUser(app, prisma, { prefix: 'placement-student' });
    await http().get('/api/admin/placement').set('Cookie', finance.cookie).expect(403);
    await http().get('/api/admin/placement').set('Cookie', student.cookie).expect(403);
    await http().get('/api/admin/placement').expect(401);
  });
});
