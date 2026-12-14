import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { IS_PUBLIC } from '../common/decorators';
import type { PrismaService } from '../prisma/prisma.service';
import type { StorageService } from '../storage/storage.service';
import { EventShareController } from './event-share.controller';
import { EventShareService, newShareCardId, removeShareCardsForUser } from './event-share.service';
import { assertSharePng, pngSize } from './share-png';

/** A PNG header with the given IHDR size (enough for the checks; the bytes after don't matter). */
function png(width: number, height: number, extra = 0): Buffer {
  const b = Buffer.alloc(33 + extra);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}
const file = (buffer: Buffer) => ({ buffer, size: buffer.length }) as Express.Multer.File;

describe('share image upload validation', () => {
  it('reads the size of a PNG and refuses anything else', () => {
    expect(pngSize(png(1200, 627))).toEqual({ width: 1200, height: 627 });
    expect(pngSize(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(pngSize(Buffer.from('%PDF-1.7'))).toBeNull();
  });

  it('accepts a 1200×627 PNG up to 2 MB', () => {
    expect(assertSharePng(file(png(1200, 627)))).toBeInstanceOf(Buffer);
    expect(assertSharePng(file(png(1200, 627, 2 * 1024 * 1024 - 40)))).toBeInstanceOf(Buffer);
  });

  it('refuses a missing file, a JPEG, the wrong size and anything over 2 MB', () => {
    const code = (f: Express.Multer.File | undefined) => {
      try {
        assertSharePng(f);
        return 'ok';
      } catch (e) {
        expect(e).toBeInstanceOf(BadRequestException);
        return ((e as BadRequestException).getResponse() as { code: string }).code;
      }
    };
    expect(code(undefined)).toBe('FILE_REQUIRED');
    expect(code(file(Buffer.alloc(0)))).toBe('FILE_REQUIRED');
    expect(code(file(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])))).toBe('FILE_TYPE');
    expect(code(file(png(1080, 1080)))).toBe('IMAGE_SIZE');
    expect(code(file(png(1200, 627, 2 * 1024 * 1024)))).toBe('FILE_TOO_LARGE');
  });
});

describe('EventShareService', () => {
  const attendanceFind = jest.fn();
  const cardFindUnique = jest.fn();
  const cardCreate = jest.fn();
  const cardUpdate = jest.fn();
  const cardDelete = jest.fn();
  const put = jest.fn();
  const get = jest.fn();
  const del = jest.fn();
  const prisma = {
    eventAttendance: { findFirst: attendanceFind },
    eventShareCard: { findUnique: cardFindUnique, create: cardCreate, update: cardUpdate, delete: cardDelete },
  } as unknown as PrismaService;
  const storage = { put, get, delete: del } as unknown as StorageService;
  const svc = new EventShareService(prisma, storage);

  const event = {
    slug: 'gdg-assiut',
    titleEn: 'GDG Assiut',
    titleAr: 'جي دي جي أسيوط',
    startsAt: new Date('2026-12-10T08:00:00Z'),
    mode: 'OFFLINE',
    venueEn: 'Badr University in Assiut (BUA)',
    city: 'Assiut',
    partnerName: 'GDG Assiut',
    shareTemplate: 'classic',
    shareBackgroundKey: null,
    shareTextEn: '',
  };
  const attendance = (shareCard: unknown = null) => ({ id: 'att1', userId: 'u1', fullName: 'Mona Ali', headline: 'ML engineer', photoKey: null, event, shareCard });

  beforeEach(() => jest.resetAllMocks());

  it('tells a non-attendee only that they did not attend', async () => {
    attendanceFind.mockResolvedValue(null);
    expect(await svc.info('u2', 'gdg-assiut')).toEqual({ attending: false });
    expect(attendanceFind.mock.calls[0][0].where).toEqual({ userId: 'u2', event: { slug: 'gdg-assiut', inEvents: true } });
  });

  it('gives the attendee the line with the event title and the default text', async () => {
    attendanceFind.mockResolvedValue(attendance());
    const info = await svc.info('u1', 'gdg-assiut');
    expect(info).toMatchObject({
      attending: true,
      template: 'classic',
      line: 'I attended GDG Assiut with MLOps MENA',
      attendee: { name: 'Mona Ali', headline: 'ML engineer', hasPhoto: false },
      card: null,
    });
  });

  it('lets only an attendee save a card, and refuses bad images before storing anything', async () => {
    attendanceFind.mockResolvedValue(null);
    await expect(svc.save('u2', 'gdg-assiut', file(png(1200, 627)))).rejects.toBeInstanceOf(NotFoundException);
    attendanceFind.mockResolvedValue(attendance());
    await expect(svc.save('u1', 'gdg-assiut', file(png(10, 10)))).rejects.toBeInstanceOf(BadRequestException);
    expect(put).not.toHaveBeenCalled();
  });

  it('creates one card per attendance with an unguessable id, and a new render replaces the image only', async () => {
    attendanceFind.mockResolvedValue(attendance());
    put.mockResolvedValue('share-cards/new.png');
    cardCreate.mockImplementation(({ data }) => ({ ...data, updatedAt: new Date() }));
    const first = await svc.save('u1', 'gdg-assiut', file(png(1200, 627)));
    expect(first.id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(cardCreate.mock.calls[0][0].data).toMatchObject({ attendanceId: 'att1', imageKey: 'share-cards/new.png' });
    expect(put).toHaveBeenCalledWith('share-cards', expect.any(Buffer), 'image/png');

    attendanceFind.mockResolvedValue(attendance({ id: first.id, imageKey: 'share-cards/old.png' }));
    put.mockResolvedValue('share-cards/newer.png');
    cardUpdate.mockImplementation(({ where, data }) => ({ id: where.id, ...data, updatedAt: new Date() }));
    const again = await svc.save('u1', 'gdg-assiut', file(png(1200, 627)));
    expect(again.id).toBe(first.id);
    expect(del).toHaveBeenCalledWith('share-cards/old.png');
  });

  it('serves the public card until it is deleted, then answers 404', async () => {
    const id = newShareCardId();
    const row = { id, imageKey: 'share-cards/a.png', updatedAt: new Date(5), attendance: { ...attendance(), user: { deletedAt: null } } };
    cardFindUnique.mockResolvedValue(row);
    get.mockResolvedValue(png(1200, 627));
    expect(await svc.publicCard(id)).toMatchObject({ id, name: 'Mona Ali', line: 'I attended GDG Assiut with MLOps MENA', version: '5' });
    expect(await svc.publicImage(id)).toBeInstanceOf(Buffer);

    attendanceFind.mockResolvedValue(attendance({ id, imageKey: 'share-cards/a.png' }));
    await svc.remove('u1', 'gdg-assiut');
    expect(cardDelete).toHaveBeenCalledWith({ where: { id } });
    expect(del).toHaveBeenCalledWith('share-cards/a.png');

    cardFindUnique.mockResolvedValue(null);
    await expect(svc.publicCard(id)).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.publicImage(id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('hides a deleted account’s card and never looks up malformed ids', async () => {
    const id = newShareCardId();
    cardFindUnique.mockResolvedValue({ id, imageKey: 'k', updatedAt: new Date(), attendance: { ...attendance(), user: { deletedAt: new Date() } } });
    await expect(svc.publicImage(id)).rejects.toBeInstanceOf(NotFoundException);
    cardFindUnique.mockReset();
    await expect(svc.publicCard('../../etc')).rejects.toBeInstanceOf(NotFoundException);
    expect(cardFindUnique).not.toHaveBeenCalled();
  });

  it('a user without a card cannot delete one', async () => {
    attendanceFind.mockResolvedValue(attendance());
    await expect(svc.remove('u1', 'gdg-assiut')).rejects.toBeInstanceOf(NotFoundException);
    expect(cardDelete).not.toHaveBeenCalled();
  });
});

describe('removeShareCardsForUser', () => {
  it('deletes the images and the rows, keeping a card whose image could not be deleted', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { id: 'a', imageKey: 'k1' },
      { id: 'b', imageKey: 'k2' },
    ]);
    const deleteMany = jest.fn();
    const prisma = { eventShareCard: { findMany, deleteMany } } as unknown as PrismaService;
    const ok = await removeShareCardsForUser(prisma, async (k) => k === 'k1', 'u1');
    expect(ok).toBe(false);
    expect(findMany.mock.calls[0][0].where).toEqual({ attendance: { userId: 'u1' } });
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['a'] } } });
  });
});

describe('EventShareController access', () => {
  const isPublic = (name: keyof EventShareController) => Boolean(Reflect.getMetadata(IS_PUBLIC, EventShareController.prototype[name]));

  it('signs in for everything about the attendee, and is public only for the card and the background', () => {
    expect(isPublic('info')).toBe(false);
    expect(isPublic('photo')).toBe(false);
    expect(isPublic('save')).toBe(false);
    expect(isPublic('remove')).toBe(false);
    expect(isPublic('card')).toBe(true);
    expect(isPublic('image')).toBe(true);
    expect(isPublic('background')).toBe(true);
  });
});
