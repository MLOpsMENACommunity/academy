import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ArchiveService } from '../src/archive/archive.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, createUser } from './helpers';

describe('recordings library and speaker pages (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: { id: string; cookie: string };
  const http = () => request(app.getHttpServer());
  const run = Date.now().toString(36);
  // A tag unique to this run, so other tests' data can't change the counts.
  const tag = `t${run}`;
  const days = (n: number) => new Date(Date.now() + n * 86_400_000);

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    admin = await createUser(app, prisma, { role: 'ADMIN', prefix: 'arc-admin' });

    const speaker = await prisma.instructor.create({
      data: { slug: `speaker-${run}`, name: `Speaker ${run}`, titleEn: 'Engineer', bioEn: 'Builds things.', githubUrl: 'https://github.com/x' },
    });
    const event = (slug: string, over: Record<string, unknown> = {}) =>
      prisma.liveEvent.create({
        data: {
          slug: `${slug}-${run}`,
          status: 'PUBLISHED',
          titleEn: `${slug} talk ${run}`,
          titleAr: 'محاضرة',
          startsAt: days(-10),
          durationMin: 60,
          recordingUrl: `https://www.youtube.com/watch?v=${slug}`,
          topics: [tag],
          ...over,
        },
      });
    const older = await event('older', { startsAt: days(-20), speakerId: speaker.id, topics: [tag, 'docker'] });
    // A host with an Arabic name, written "عبد الله" with a space (searches spell it both ways).
    const host = await prisma.instructor.create({ data: { slug: `host-${run}`, name: `Abdallah Host ${run}`, nameAr: 'عبد الله المضيف', titleEn: 'Host', bioEn: '' } });
    await prisma.liveEventSpeaker.create({ data: { eventId: older.id, instructorId: host.id, role: 'HOST' } });
    await event('newer', { startsAt: days(-5), speakerName: 'Guest Person' });
    await event('draft', { status: 'DRAFT' });
    await event('norec', { recordingUrl: null });
    await event('soon', { startsAt: days(3), speakerId: speaker.id });

    const course = (slug: string, publicRecordings: boolean) =>
      prisma.course.create({
        data: {
          slug: `${slug}-${run}`,
          titleEn: `${slug} course`,
          titleAr: 'دورة',
          shortDescriptionEn: 'x',
          shortDescriptionAr: 'x',
          longDescriptionEn: '',
          longDescriptionAr: '',
          type: 'FREE',
          status: 'COMPLETED',
          publicRecordings,
          cohortNumber: 1,
          targetAudience: { en: '', ar: '' },
          notFor: { en: '', ar: '' },
          learningOutcomes: { en: [], ar: [] },
          prerequisites: { en: [], ar: [] },
          outline: [],
          faq: [],
          included: {},
          instructors: { create: { instructorId: speaker.id } },
          sessions: {
            create: [
              { order: 1, titleEn: `${slug} lesson 1`, titleAr: 'درس', startsAt: days(-8), recordingUrl: `https://www.youtube.com/watch?v=${slug}PRIVATE`, topics: [tag] },
            ],
          },
        },
      });
    await course('public', true);
    await course('private', false);
  });
  afterAll(() => app.close());

  it('lists past sessions and public course lessons with a recording, newest first', async () => {
    const res = await http().get(`/api/recordings?topic=${tag}`).expect(200);
    const ids = (res.body.items as { id: string }[]).map((i) => i.id);
    expect(ids).toEqual([`event:newer-${run}`, `course:public-${run}:1`, `event:older-${run}`]);
    // Drafts, sessions without a recording, upcoming ones and private course recordings never show.
    expect(JSON.stringify(res.body)).not.toMatch(/draft-|norec-|soon-|privatePRIVATE/);
    const older = res.body.items.find((i: { id: string }) => i.id === `event:older-${run}`);
    // The main speaker first, then the host.
    expect(older).toMatchObject({ path: `/sessions/older-${run}`, youtubeId: 'older', speakers: [{ slug: `speaker-${run}`, name: `Speaker ${run}` }, { slug: `host-${run}` }] });
    const lesson = res.body.items.find((i: { id: string }) => i.id === `course:public-${run}:1`);
    expect(lesson).toMatchObject({ path: `/courses/public-${run}`, course: { slug: `public-${run}`, order: 1 }, speakers: [{ slug: `speaker-${run}` }] });
    expect(res.body.items.find((i: { id: string }) => i.id === `event:newer-${run}`).speakers).toEqual([expect.objectContaining({ slug: null, name: 'Guest Person' })]);
    expect(res.body.topics).toEqual(expect.arrayContaining([{ tag, count: 3 }]));
  });

  it('filters by category: course lessons are course recordings, sessions their own category', async () => {
    await prisma.liveEvent.update({ where: { slug: `older-${run}` }, data: { category: 'INDUSTRY' } });
    await prisma.liveEvent.update({ where: { slug: `newer-${run}` }, data: { category: 'HANDS_ON' } });
    // The library is cached for a minute: read it through a fresh service.
    const fresh = new ArchiveService(prisma);
    const ids = async (category?: string) => (await fresh.recordings({ topic: tag, ...(category ? { category: category as never } : {}) })).items.map((i) => i.id);
    expect(await ids('INDUSTRY')).toEqual([`event:older-${run}`]);
    expect(await ids('HANDS_ON')).toEqual([`event:newer-${run}`]);
    expect(await ids('COURSE_RECORDING')).toEqual([`course:public-${run}:1`]);
    expect(await ids('TALK')).toEqual([]);
    expect((await fresh.recordings({ topic: tag })).categories).toEqual(
      expect.arrayContaining([expect.objectContaining({ category: 'INDUSTRY' }), expect.objectContaining({ category: 'COURSE_RECORDING' })]),
    );
    await http().get('/api/recordings?category=COOKING').expect(400);
    expect((await http().get(`/api/recordings?topic=${tag}&category=`).expect(200)).body.items.length).toBeGreaterThan(0);

    // Admins set it in the session form; a save that leaves it out keeps it.
    const ev = await prisma.liveEvent.findUniqueOrThrow({ where: { slug: `newer-${run}` } });
    const body = { slug: ev.slug, status: 'PUBLISHED', titleEn: ev.titleEn, titleAr: ev.titleAr, startsAt: ev.startsAt.toISOString(), durationMin: 60, language: 'AR', platform: 'YOUTUBE_LIVE', recordingUrl: ev.recordingUrl, topics: ev.topics, speakerName: 'Guest Person' };
    await http().put(`/api/admin/events/${ev.id}`).set('Cookie', admin.cookie).send({ ...body, category: 'TALK' }).expect(200);
    expect((await prisma.liveEvent.findUniqueOrThrow({ where: { id: ev.id } })).category).toBe('TALK');
    await http().put(`/api/admin/events/${ev.id}`).set('Cookie', admin.cookie).send(body).expect(200);
    expect((await prisma.liveEvent.findUniqueOrThrow({ where: { id: ev.id } })).category).toBe('TALK');
    const pub = await http().get(`/api/events/${ev.slug}`).expect(200);
    expect(pub.body.category).toBe('TALK');
    await http().put(`/api/admin/events/${ev.id}`).set('Cookie', admin.cookie).send({ ...body, category: 'HANDS_ON' }).expect(200);
  });

  it('filters by topic and by text', async () => {
    const docker = await http().get(`/api/recordings?topic=docker&q=${run}`).expect(200);
    expect(docker.body.items.map((i: { id: string }) => i.id)).toEqual([`event:older-${run}`]);
    const bySpeaker = await http().get(`/api/recordings?topic=${tag}&q=guest%20person`).expect(200);
    expect(bySpeaker.body.items.map((i: { id: string }) => i.id)).toEqual([`event:newer-${run}`]);
    const byCourse = await http().get(`/api/recordings?topic=${tag}&q=public%20course`).expect(200);
    expect(byCourse.body.items.map((i: { id: string }) => i.id)).toEqual([`course:public-${run}:1`]);
    await http().get('/api/recordings?topic=Not%20A%20Tag!').expect(400);
  });

  // QA L16: Arabic spellings of tools and names find English recordings.
  it('searches Arabic spellings of topics and speaker names', async () => {
    const ids = async (q: string) => ((await http().get(`/api/recordings?topic=${tag}&q=${encodeURIComponent(q)}`).expect(200)).body.items as { id: string }[]).map((i) => i.id);
    expect(await ids('دوكر')).toEqual([`event:older-${run}`]);
    expect(await ids('DOCKER')).toEqual([`event:older-${run}`]);
    expect(await ids('عبدالله')).toEqual([`event:older-${run}`]);
    expect(await ids('عبد الله')).toEqual([`event:older-${run}`]);
    expect(await ids('كوبرنيتيس')).toEqual([]);
    const search = await http().get(`/api/recordings/search?q=${encodeURIComponent('دوكر')}`).expect(200);
    expect(search.body.ids).toContain(`event:older-${run}`);
  });

  // QA L20: an unknown topic (a typo, an old link) is ignored instead of matching nothing.
  it('ignores a topic the library does not have', async () => {
    const all = (await http().get(`/api/recordings?q=${run}`).expect(200)).body.items.length;
    expect(all).toBeGreaterThan(0);
    expect((await http().get(`/api/recordings?topic=nope-${run}&q=${run}`).expect(200)).body.items).toHaveLength(all);
  });

  it('lists hosts and guests on the session, in the library and on their own page', async () => {
    const ev = await http().get(`/api/events/older-${run}`).expect(200);
    expect(ev.body.coSpeakers).toEqual([expect.objectContaining({ slug: `host-${run}`, nameAr: 'عبد الله المضيف', role: 'HOST' })]);
    const lib = await http().get(`/api/recordings?topic=${tag}`).expect(200);
    const item = lib.body.items.find((i: { id: string }) => i.id === `event:older-${run}`);
    expect(item.speakers.map((x: { slug: string }) => x.slug)).toEqual([`speaker-${run}`, `host-${run}`]);
    const page = await http().get(`/api/speakers/host-${run}`).expect(200);
    expect(page.body.events).toEqual([expect.objectContaining({ slug: `older-${run}`, role: 'HOST' })]);
    expect((await http().get(`/api/speakers/speaker-${run}`).expect(200)).body.events.every((e: { role: unknown }) => e.role === null)).toBe(true);
  });

  it('serves a speaker page with their sessions and courses', async () => {
    const res = await http().get(`/api/speakers/speaker-${run}`).expect(200);
    expect(res.body).toMatchObject({ slug: `speaker-${run}`, name: `Speaker ${run}`, githubUrl: 'https://github.com/x', skills: [] });
    expect(res.body.events.map((e: { slug: string }) => e.slug)).toEqual([`soon-${run}`, `older-${run}`]);
    expect(res.body.events[0]).toMatchObject({ past: false, recordingUrl: null });
    expect(res.body.courses.map((c: { slug: string }) => c.slug).sort()).toEqual([`private-${run}`, `public-${run}`]);
    expect(res.body.courses[0]).toMatchObject({ completed: true, cohortNumber: 1 });
    expect(res.body.consultations).toBe(false);
    const slugs = await http().get('/api/speakers').expect(200);
    expect(slugs.body.map((s: { slug: string }) => s.slug)).toContain(`speaker-${run}`);
  });

  it('says when a speaker takes consultations', async () => {
    const sp = await prisma.instructor.findFirstOrThrow({ where: { slug: `speaker-${run}` } });
    const profile = await prisma.consultantProfile.create({ data: { instructorId: sp.id, enabled: false } });
    expect((await http().get(`/api/speakers/speaker-${run}`).expect(200)).body.consultations).toBe(false);
    await prisma.consultantProfile.update({ where: { id: profile.id }, data: { enabled: true } });
    expect((await http().get(`/api/speakers/speaker-${run}`).expect(200)).body.consultations).toBe(true);
    await prisma.consultantProfile.delete({ where: { id: profile.id } });
  });

  it('hides speakers with nothing public', async () => {
    await prisma.instructor.create({ data: { slug: `hidden-${run}`, name: 'Hidden', titleEn: 'x', bioEn: '' } });
    await http().get(`/api/speakers/hidden-${run}`).expect(404);
    await http().get('/api/speakers/does-not-exist').expect(404);
  });

  it('links a session to its speaker profile and exposes a completed course\'s public recordings', async () => {
    const ev = await http().get(`/api/events/older-${run}`).expect(200);
    expect(ev.body).toMatchObject({ speakerName: `Speaker ${run}`, speaker: { slug: `speaker-${run}` }, topics: [tag, 'docker'] });
    const pub = await http().get(`/api/courses/public-${run}`).expect(200);
    expect(pub.body).toMatchObject({ completed: true, cohortNumber: 1, publicRecordings: true });
    expect(pub.body.sessions[0].recordingUrl).toBe('https://www.youtube.com/watch?v=publicPRIVATE');
    expect(pub.body.instructors[0].slug).toBe(`speaker-${run}`);
    const priv = await http().get(`/api/courses/private-${run}`).expect(200);
    expect(priv.body.sessions[0].recordingUrl).toBeNull();
    // Nobody can apply to a completed cohort.
    const student = await createUser(app, prisma, { prefix: 'arc-st' });
    await http().post('/api/applications').set('Cookie', student.cookie).send({ courseSlug: `public-${run}`, answers: {} }).expect(409);
  });

  it('lets admins save a past session without a join link, with topics and a speaker', async () => {
    const speaker = await prisma.instructor.findUniqueOrThrow({ where: { slug: `speaker-${run}` } });
    const body = {
      slug: `archived-${run}`,
      status: 'PUBLISHED',
      titleEn: 'Archived talk',
      titleAr: 'محاضرة مؤرشفة',
      startsAt: days(-30).toISOString(),
      durationMin: 60,
      language: 'AR',
      platform: 'YOUTUBE_LIVE',
      recordingUrl: 'https://www.youtube.com/watch?v=abc',
      topics: ['Model Serving', 'docker', 'docker'],
      speakerId: speaker.id,
    };
    const created = await http().post('/api/admin/events').set('Cookie', admin.cookie).send(body).expect(201);
    expect(created.body).toMatchObject({ topics: ['model-serving', 'docker'], speakerId: speaker.id, liveUrl: null });
    // An upcoming session still needs one.
    await http().post('/api/admin/events').set('Cookie', admin.cookie).send({ ...body, slug: `upcoming-${run}`, startsAt: days(2).toISOString() }).expect(400);
    await http().post('/api/admin/events').set('Cookie', admin.cookie).send({ ...body, slug: 'recordings' }).expect(400);
    await http().post('/api/admin/events').set('Cookie', admin.cookie).send({ ...body, slug: `ghost-${run}`, speakerId: 'nope' }).expect(400);

    // Hosts and guests: saved in order, kept when a save leaves them out, cleared with an empty list.
    const host = await prisma.instructor.findUniqueOrThrow({ where: { slug: `host-${run}` } });
    const id = created.body.id as string;
    const put = (extra: Record<string, unknown>) => http().put(`/api/admin/events/${id}`).set('Cookie', admin.cookie).send({ ...body, ...extra });
    await put({ coSpeakers: [{ instructorId: host.id, role: 'GUEST' }] }).expect(200);
    const rows = () => prisma.liveEventSpeaker.findMany({ where: { eventId: id }, orderBy: { order: 'asc' } });
    expect((await rows()).map((r) => [r.instructorId, r.role])).toEqual([[host.id, 'GUEST']]);
    expect((await http().get(`/api/admin/events/${id}`).set('Cookie', admin.cookie).expect(200)).body.coSpeakers).toEqual([expect.objectContaining({ instructorId: host.id, role: 'GUEST' })]);
    await put({}).expect(200);
    expect(await rows()).toHaveLength(1);
    await put({ coSpeakers: [{ instructorId: host.id, role: 'HOST' }, { instructorId: host.id, role: 'GUEST' }] }).expect(400);
    await put({ coSpeakers: [] }).expect(200);
    expect(await rows()).toHaveLength(0);
  });

  it('marks an imported record as the admin\'s on every admin save, so the import leaves it alone', async () => {
    const ev = await prisma.liveEvent.update({ where: { slug: `older-${run}` }, data: { source: 'import', importHash: 'h' } });
    const body = {
      slug: ev.slug, status: 'PUBLISHED', titleEn: ev.titleEn, titleAr: ev.titleAr, startsAt: ev.startsAt.toISOString(),
      durationMin: ev.durationMin, language: 'BILINGUAL', platform: 'YOUTUBE_LIVE', recordingUrl: ev.recordingUrl, topics: ev.topics,
    };
    await http().put(`/api/admin/events/${ev.id}`).set('Cookie', admin.cookie).send(body).expect(200);
    expect((await prisma.liveEvent.findUniqueOrThrow({ where: { id: ev.id } })).importHash).toBeNull();

    // Any change to a course's lessons, including deleting or reordering one, takes the course over.
    const course = await prisma.course.update({ where: { slug: `public-${run}` }, data: { source: 'import', importHash: 'h' }, include: { sessions: true } });
    await http().put(`/api/admin/courses/${course.id}/sessions/order`).set('Cookie', admin.cookie).send({ ids: course.sessions.map((x) => x.id) }).expect(200);
    expect((await prisma.course.findUniqueOrThrow({ where: { id: course.id } })).importHash).toBeNull();
    await prisma.course.update({ where: { id: course.id }, data: { importHash: 'h' } });
    const extra = await prisma.courseSession.create({ data: { courseId: course.id, order: 9, titleEn: 'Extra', titleAr: 'إضافي', startsAt: days(-1) } });
    await http().delete(`/api/admin/courses/${course.id}/sessions/${extra.id}`).set('Cookie', admin.cookie).expect(204);
    expect((await prisma.course.findUniqueOrThrow({ where: { id: course.id } })).importHash).toBeNull();

    const sp = await prisma.instructor.update({ where: { slug: `speaker-${run}` }, data: { source: 'import', importHash: 'h' } });
    await http().put(`/api/admin/instructors/${sp.id}`).set('Cookie', admin.cookie).send({ name: sp.name, titleEn: sp.titleEn, slug: sp.slug, linkedinUrl: 'https://www.linkedin.com/in/x' }).expect(200);
    expect((await prisma.instructor.findUniqueOrThrow({ where: { id: sp.id } })).importHash).toBeNull();
  });

  it('lets admins manage speakers, with a slug made from the name', async () => {
    const created = await http()
      .post('/api/admin/instructors')
      .set('Cookie', admin.cookie)
      .send({ name: `New Speaker ${run}`, titleEn: 'Engineer', photoUrl: '/speakers/new.webp', githubUrl: 'https://github.com/new', linkedinUrl: 'https://www.linkedin.com/in/x' })
      .expect(201);
    expect(created.body).toMatchObject({ slug: `new-speaker-${run}`, bioEn: '', photoUrl: '/speakers/new.webp' });
    const again = await http().post('/api/admin/instructors').set('Cookie', admin.cookie).send({ name: `New Speaker ${run}`, titleEn: 'Engineer', linkedinUrl: 'https://www.linkedin.com/in/x' }).expect(201);
    expect(again.body.slug).toBe(`new-speaker-${run}-2`);
    await http().put(`/api/admin/instructors/${again.body.id}`).set('Cookie', admin.cookie).send({ name: 'x y', titleEn: 'Engineer', slug: `new-speaker-${run}`, linkedinUrl: 'https://www.linkedin.com/in/x' }).expect(409);
    const one = await http().get(`/api/admin/instructors/${created.body.id}`).set('Cookie', admin.cookie).expect(200);
    expect(one.body).toMatchObject({ source: null, courses: 0, events: 0, skills: [] });
    // Skills: cleaned, and a save that leaves them out keeps them.
    const base = { name: `New Speaker ${run}`, titleEn: 'Engineer', linkedinUrl: 'https://www.linkedin.com/in/x' };
    const withSkills = await http().put(`/api/admin/instructors/${created.body.id}`).set('Cookie', admin.cookie).send({ ...base, skills: [' Kubernetes ', 'kubernetes', 'MLflow'] }).expect(200);
    expect(withSkills.body.skills).toEqual(['Kubernetes', 'MLflow']);
    const kept = await http().put(`/api/admin/instructors/${created.body.id}`).set('Cookie', admin.cookie).send(base).expect(200);
    expect(kept.body.skills).toEqual(['Kubernetes', 'MLflow']);
    await http().post('/api/admin/instructors').set('Cookie', admin.cookie).send({ name: 'Bad Photo', titleEn: 'x x', photoUrl: 'javascript:alert(1)', linkedinUrl: 'https://www.linkedin.com/in/x' }).expect(400);
  });

  // Owner (10 Oct 2026): LinkedIn is required for every instructor and speaker, stored without ?utm_….
  it('requires a linkedin.com profile for a speaker and stores it without tracking parameters', async () => {
    const post = (body: Record<string, unknown>) => http().post('/api/admin/instructors').set('Cookie', admin.cookie).send({ name: `Linked ${run}`, ...body });
    await post({}).expect(400);
    await post({ linkedinUrl: '' }).expect(400);
    await post({ linkedinUrl: 'https://example.com/in/someone' }).expect(400);
    await post({ linkedinUrl: 'http://www.linkedin.com/in/someone' }).expect(400);
    const ok = await post({ linkedinUrl: 'https://www.linkedin.com/in/omar-khalil-10om01?utm_source=share&utm_medium=member_desktop' }).expect(201);
    // No title or bio yet: name and LinkedIn are enough.
    expect(ok.body).toMatchObject({ linkedinUrl: 'https://www.linkedin.com/in/omar-khalil-10om01', titleEn: '', bioEn: '' });
    await http().put(`/api/admin/instructors/${ok.body.id}`).set('Cookie', admin.cookie).send({ name: `Linked ${run}`, linkedinUrl: null }).expect(400);
  });

  it('searches for the static recordings page with ids only', async () => {
    const res = await http().get(`/api/recordings/search?topic=${tag}&q=guest%20person`).expect(200);
    expect(res.body).toEqual({ ids: [`event:newer-${run}`] });
    await http().get('/api/recordings/search?topic=Not%20A%20Tag!').expect(400);
  });

  it('throttles text searches from browsers, but not plain library reads', async () => {
    // Plain reads come from the web server for every visitor: never throttled.
    for (let i = 0; i < 70; i++) await http().get(`/api/recordings?topic=${tag}`).expect(200);
    // Searches come from browsers: 60 a minute per IP.
    let status = 200;
    for (let i = 0; i < 70 && status === 200; i++) status = (await http().get(`/api/recordings/search?q=x${i}`)).status;
    expect(status).toBe(429);
    status = 200;
    for (let i = 0; i < 70 && status === 200; i++) status = (await http().get(`/api/recordings?q=x${i}`)).status;
    expect(status).toBe(429);
  });
});
