import { describe, expect, it } from 'vitest';
import {
  addEventPhotosSchema,
  galleryOrder,
  updateEventPhotoSchema,
  canWriteAttendance,
  checkInState,
  checkInWindow,
  cleanTracks,
  communityEventsQuerySchema,
  eventAttendanceInputSchema,
  eventCheckInSchema,
} from './community-events';
import { eventInputSchema, eventPublishMissing } from './events';

const startsAt = new Date('2026-12-10T08:00:00Z'); // 10:00 Cairo
const event = { startsAt, durationMin: 240, checkInCode: 'ABC123XYZ9', inEvents: true, status: 'PUBLISHED', checkInOpensAt: null, checkInClosesAt: null };
const at = (iso: string) => new Date(iso);

describe('check-in window', () => {
  it('defaults to 1 h before the start until 3 h after the end', () => {
    const w = checkInWindow(event);
    expect(w.opensAt.toISOString()).toBe('2026-12-10T07:00:00.000Z');
    expect(w.closesAt.toISOString()).toBe('2026-12-10T15:00:00.000Z');
  });

  it('uses the team overrides when set', () => {
    const w = checkInWindow({ ...event, checkInOpensAt: at('2026-12-09T20:00:00Z'), checkInClosesAt: at('2026-12-12T00:00:00Z') });
    expect(w.opensAt.toISOString()).toBe('2026-12-09T20:00:00.000Z');
    expect(w.closesAt.toISOString()).toBe('2026-12-12T00:00:00.000Z');
  });
});

describe('check-in state', () => {
  it('is open with the right code inside the window', () => {
    expect(checkInState(event, 'ABC123XYZ9', at('2026-12-10T07:30:00Z'))).toBe('OPEN');
    expect(checkInState(event, ' ABC123XYZ9 ', at('2026-12-10T14:59:00Z'))).toBe('OPEN');
  });

  it('needs the code', () => {
    expect(checkInState(event, undefined, at('2026-12-10T08:30:00Z'))).toBe('INVALID_CODE');
    expect(checkInState(event, '', at('2026-12-10T08:30:00Z'))).toBe('INVALID_CODE');
    expect(checkInState(event, 'WRONG', at('2026-12-10T08:30:00Z'))).toBe('INVALID_CODE');
  });

  it('is closed when the team closed it (no code), or the event is not a published community event', () => {
    expect(checkInState({ ...event, checkInCode: null }, 'ABC123XYZ9', at('2026-12-10T08:30:00Z'))).toBe('INVALID_CODE');
    expect(checkInState({ ...event, inEvents: false }, 'ABC123XYZ9', at('2026-12-10T08:30:00Z'))).toBe('INVALID_CODE');
    expect(checkInState({ ...event, status: 'DRAFT' }, 'ABC123XYZ9', at('2026-12-10T08:30:00Z'))).toBe('INVALID_CODE');
  });

  it('says not yet / closed outside the window', () => {
    expect(checkInState(event, 'ABC123XYZ9', at('2026-12-10T06:59:00Z'))).toBe('NOT_YET');
    expect(checkInState(event, 'ABC123XYZ9', at('2026-12-10T15:01:00Z'))).toBe('CLOSED');
  });
});

describe('who may write an attendance', () => {
  it('a first check-in needs an open code', () => {
    expect(canWriteAttendance('OPEN', false, false)).toBe(true);
    for (const s of ['INVALID_CODE', 'NOT_YET', 'CLOSED'] as const) expect(canWriteAttendance(s, false, false)).toBe(false);
  });

  it('editing needs only an existing own record, not the code', () => {
    expect(canWriteAttendance('INVALID_CODE', true, true)).toBe(true);
    expect(canWriteAttendance('CLOSED', true, true)).toBe(true);
    expect(canWriteAttendance('OPEN', false, true)).toBe(false);
  });
});

describe('check-in form', () => {
  it('requires name and headline; LinkedIn optional but checked and normalised', () => {
    expect(eventAttendanceInputSchema.safeParse({ fullName: '', headline: 'x' }).success).toBe(false);
    expect(eventAttendanceInputSchema.safeParse({ fullName: 'Aya Salama', headline: '' }).success).toBe(false);
    const ok = eventAttendanceInputSchema.parse({ fullName: ' Aya Salama ', headline: 'ML engineer', linkedinUrl: '' });
    expect(ok).toMatchObject({ fullName: 'Aya Salama', linkedinUrl: null, tracks: [] });
    expect(eventAttendanceInputSchema.parse({ fullName: 'Aya', headline: 'BUA', linkedinUrl: 'https://www.linkedin.com/in/aya?utm_source=x' }).linkedinUrl).toBe(
      'https://www.linkedin.com/in/aya',
    );
    expect(eventAttendanceInputSchema.safeParse({ fullName: 'Aya', headline: 'BUA', linkedinUrl: 'https://example.com/in/aya' }).success).toBe(false);
  });

  it('reads tracks from multipart strings', () => {
    expect(eventAttendanceInputSchema.parse({ fullName: 'Aya', headline: 'BUA', tracks: 'rag,mlops' }).tracks).toEqual(['rag', 'mlops']);
    expect(eventAttendanceInputSchema.parse({ fullName: 'Aya', headline: 'BUA', tracks: '["rag"]' }).tracks).toEqual(['rag']);
    expect(eventAttendanceInputSchema.parse({ fullName: 'Aya', headline: 'BUA', removePhoto: 'true' }).removePhoto).toBe(true);
  });

  it('the check-in needs a code', () => {
    expect(eventCheckInSchema.safeParse({ fullName: 'Aya', headline: 'BUA' }).success).toBe(false);
    expect(eventCheckInSchema.safeParse({ fullName: 'Aya', headline: 'BUA', code: 'X' }).success).toBe(true);
  });

  it('keeps only the event’s track keys, in its order', () => {
    expect(cleanTracks(['b', 'zzz', 'a', 'a'], [{ key: 'a' }, { key: 'b' }])).toEqual(['a', 'b']);
    expect(cleanTracks(['a'], [])).toEqual([]);
  });
});

describe('admin session input with community fields', () => {
  const base = {
    slug: 'gdg-assiut',
    status: 'PUBLISHED',
    titleEn: 'GDG Assiut workshop',
    titleAr: 'ورشة GDG أسيوط',
    startsAt: '2026-12-10T08:00:00Z',
    durationMin: 240,
    language: 'AR',
    platform: 'GOOGLE_MEET',
  };

  it('an offline event publishes without a live link', () => {
    expect(eventPublishMissing({ titleAr: 'x y', liveUrl: null, startsAt: '2030-01-01', durationMin: 60, mode: 'OFFLINE' })).toEqual([]);
    expect(eventPublishMissing({ titleAr: 'x y', liveUrl: null, startsAt: '2030-01-01', durationMin: 60, mode: 'ONLINE' })).toEqual(['liveUrl']);
    const r = eventInputSchema.safeParse({ ...base, inEvents: true, mode: 'OFFLINE', kind: 'WORKSHOP', venueEn: 'Badr University in Assiut', tracks: [] });
    expect(r.success).toBe(true);
  });

  it('checks tracks, rubric keys and the check-in override order', () => {
    expect(eventInputSchema.safeParse({ ...base, mode: 'OFFLINE', tracks: [{ key: 'a', en: 'A' }, { key: 'a', en: 'B' }] }).success).toBe(false);
    expect(
      eventInputSchema.safeParse({ ...base, mode: 'OFFLINE', checkInOpensAt: '2026-12-10T10:00:00Z', checkInClosesAt: '2026-12-10T09:00:00Z' }).success,
    ).toBe(false);
    expect(
      eventInputSchema.safeParse({ ...base, mode: 'OFFLINE', projectRubric: [{ key: 'retrieval', en: 'Retrieval', points: 30 }], projectPassScore: '60' }).success,
    ).toBe(true);
  });

  it('reserves the slugs of the /events pages', () => {
    for (const slug of ['share', 'check-in', 'recordings']) expect(eventInputSchema.safeParse({ ...base, mode: 'OFFLINE', slug }).success).toBe(false);
  });

  it('leaves the community fields out when not sent (kept as they are)', () => {
    const r = eventInputSchema.parse({ ...base, status: 'DRAFT' });
    expect('inEvents' in r && r.inEvents !== undefined).toBe(false);
  });
});

describe('list query', () => {
  it('accepts online/offline in any case', () => {
    expect(communityEventsQuerySchema.parse({ mode: 'offline' }).mode).toBe('OFFLINE');
    expect(communityEventsQuerySchema.parse({}).mode).toBeUndefined();
    expect(communityEventsQuerySchema.safeParse({ mode: 'hybrid' }).success).toBe(false);
  });
});

describe('event photo gallery', () => {
  const photo = (id: string) => ({ id, url: `/api/media/${id}.jpg`, captionEn: '', captionAr: '', showOnHome: false });
  const photos = [photo('a'), photo('b'), photo('c')];

  it('puts the main photo (the cover) first, then the rest in order', () => {
    const { main, rest } = galleryOrder('/api/media/b.jpg', photos);
    expect(main?.id).toBe('b');
    expect(rest.map((p) => p.id)).toEqual(['a', 'c']);
  });

  it('uses the first photo when there is no cover', () => {
    const { main, rest } = galleryOrder(null, photos);
    expect(main?.id).toBe('a');
    expect(rest.map((p) => p.id)).toEqual(['b', 'c']);
  });

  it('shows a cover that is not one of the photos above all of them', () => {
    const { main, rest } = galleryOrder('https://example.com/cover.png', photos);
    expect(main?.url).toBe('https://example.com/cover.png');
    expect(rest).toHaveLength(3);
  });

  it('has nothing to show without a cover or photos', () => {
    expect(galleryOrder(null, [])).toEqual({ main: null, rest: [] });
  });

  it('accepts only uploaded images', () => {
    expect(addEventPhotosSchema.safeParse({ urls: ['/api/media/0f8fad5b-d9cb-469f-a165-70867728950e.jpg'] }).success).toBe(true);
    expect(addEventPhotosSchema.safeParse({ urls: ['https://evil.example/x.jpg'] }).success).toBe(false);
    expect(addEventPhotosSchema.safeParse({ urls: [] }).success).toBe(false);
  });

  it('limits captions to 200 characters', () => {
    expect(updateEventPhotoSchema.safeParse({ captionEn: 'x'.repeat(201) }).success).toBe(false);
    expect(updateEventPhotoSchema.parse({})).toEqual({});
    expect(updateEventPhotoSchema.parse({ showOnHome: true })).toEqual({ showOnHome: true });
  });
});
