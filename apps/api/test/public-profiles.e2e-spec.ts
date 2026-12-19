import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { StorageService } from '../src/storage/storage.service';
import { createTestApp, createUser } from './helpers';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);

describe('public profile pages (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const files = new Map<string, Buffer>();

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    const storage = app.get(StorageService);
    let n = 0;
    jest.spyOn(storage, 'put').mockImplementation(async (prefix, body) => {
      const key = `${prefix}/k${++n}abcdefghijklmnop`;
      files.set(key, body);
      return key;
    });
    jest.spyOn(storage, 'get').mockImplementation(async (key) => files.get(key) ?? null);
    jest.spyOn(storage, 'delete').mockImplementation(async (key) => void files.delete(key));
  });
  afterAll(async () => {
    await app.close();
  });

  it('stays private until turned on, shows only what the student chose, and stops when taken down', async () => {
    const s = await createUser(app, prisma, { prefix: 'pp' });
    const handle = `pp-${Date.now().toString(36)}`;
    await prisma.profile.update({ where: { userId: s.id }, data: { fullNameEn: 'Nour Public Ibrahim', linkedinUrl: 'https://www.linkedin.com/in/nour-x', githubUrl: 'https://github.com/nourx' } });
    await prisma.pointsEntry.create({ data: { userId: s.id, points: 42, reason: 'MANUAL_OTHER' } });

    const mine = (await http().get('/api/me/public-profile').set('Cookie', s.cookie).expect(200)).body;
    expect(mine).toMatchObject({ saved: false, enabled: false, suggestedHandle: 'nour-public-ibrahim' });
    // A photo needs a saved page.
    await http().post('/api/me/public-profile/photo').set('Cookie', s.cookie).attach('photo', PNG, 'me.png').expect(409);

    await http().put('/api/me/public-profile').set('Cookie', s.cookie).send({ enabled: false, handle, headline: 'ML engineer', bio: 'Hi' }).expect(200);
    await http().get(`/api/u/${handle}`).expect(404);
    await http().put('/api/me/public-profile').set('Cookie', s.cookie).send({ enabled: false, handle: 'admin' }).expect(400);

    const withPhoto = (await http().post('/api/me/public-profile/photo').set('Cookie', s.cookie).attach('photo', PNG, 'me.png').expect(201)).body;
    expect(withPhoto.photo).toBeTruthy();
    await http().post('/api/me/public-profile/photo').set('Cookie', s.cookie).attach('photo', Buffer.from('<svg/>'), 'x.svg').expect(400);
    await http().get(`/api/u/${handle}/photo`).expect(404);

    await http().put('/api/me/public-profile').set('Cookie', s.cookie).send({ enabled: true, handle, headline: 'ML engineer', bio: 'Hi', showPoints: false }).expect(200);
    const page = (await http().get(`/api/u/${handle.toUpperCase()}`).expect(200)).body;
    expect(page).toMatchObject({ handle, name: 'Nour Public Ibrahim', headline: 'ML engineer', points: null, certificates: [], badges: [] });
    expect(page.links).toEqual([
      { kind: 'linkedin', url: 'https://www.linkedin.com/in/nour-x' },
      { kind: 'github', url: 'https://github.com/nourx' },
    ]);
    expect(JSON.stringify(page)).not.toContain(s.email);
    // Skills stay hidden until the student turns them on; then strongest first, with their tools.
    expect(page).toMatchObject({ skills: null, tools: null });
    const prof = await prisma.profile.update({ where: { userId: s.id }, data: { productionTools: ['MLflow', ' '] } });
    await prisma.skillRating.createMany({ data: [{ profileId: prof.id, skill: 'SQL', level: 3 }, { profileId: prof.id, skill: 'PYTHON', level: 5 }] });
    await http().put('/api/me/public-profile').set('Cookie', s.cookie).send({ enabled: true, handle, headline: 'ML engineer', bio: 'Hi', showPoints: false, showSkills: true }).expect(200);
    const withSkills = (await http().get(`/api/u/${handle}`).expect(200)).body;
    expect(withSkills.skills).toEqual([{ skill: 'PYTHON', level: 5 }, { skill: 'SQL', level: 3 }]);
    expect(withSkills.tools).toEqual(['MLflow']);
    const img = await http().get(`/api/u/${handle}/photo`).expect(200);
    expect(img.headers['content-type']).toBe('image/png');

    // Another student can't take the same address.
    const other = await createUser(app, prisma, { prefix: 'pp2' });
    const taken = await http().put('/api/me/public-profile').set('Cookie', other.cookie).send({ enabled: true, handle }).expect(409);
    expect(taken.body.code).toBe('HANDLE_TAKEN');

    // Admin takes it down: gone for the public, the student is told.
    const admin = await createUser(app, prisma, { role: 'ADMIN', prefix: 'ppadmin' });
    const list = (await http().get('/api/admin/public-profiles').set('Cookie', admin.cookie).expect(200)).body;
    expect(list.some((r: { handle: string }) => r.handle === handle)).toBe(true);
    await http().get('/api/admin/public-profiles').set('Cookie', s.cookie).expect(403);
    await http().put(`/api/admin/public-profiles/${s.id}/hidden`).set('Cookie', admin.cookie).send({ hidden: true }).expect(204);
    await http().get(`/api/u/${handle}`).expect(404);
    await http().get(`/api/u/${handle}/photo`).expect(404);
    expect((await http().get('/api/me/public-profile').set('Cookie', s.cookie).expect(200)).body.hiddenByAdmin).toBe(true);
    await http().put(`/api/admin/public-profiles/${s.id}/hidden`).set('Cookie', admin.cookie).send({ hidden: false }).expect(204);
    await http().get(`/api/u/${handle}`).expect(200);

    // The feature switch closes every page.
    await prisma.setting.upsert({ where: { key: 'publicProfiles' }, update: { value: false }, create: { key: 'publicProfiles', value: false } });
    try {
      await http().get(`/api/u/${handle}`).expect(404);
      const off = await http().put('/api/me/public-profile').set('Cookie', s.cookie).send({ enabled: true, handle }).expect(403);
      expect(off.body.code).toBe('PUBLIC_PROFILES_OFF');
    } finally {
      await prisma.setting.delete({ where: { key: 'publicProfiles' } });
    }

    // Removing the photo deletes the file.
    const before = files.size;
    await http().delete('/api/me/public-profile/photo').set('Cookie', s.cookie).expect(200);
    expect(files.size).toBe(before - 1);
  });
});
