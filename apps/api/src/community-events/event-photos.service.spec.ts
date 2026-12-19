import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EventPhotosService } from './event-photos.service';

const url = (n: number) =>
  `/api/media/0f8fad5b-d9cb-469f-a165-7086772895${String(n).padStart(2, '0')}.jpg`;

function setup(cover: string | null, photos: { id: string; url: string; order: number }[] = []) {
  const rows = photos.map((p) => ({
    ...p,
    eventId: 'e1',
    captionEn: '',
    captionAr: '',
    createdAt: new Date(),
  }));
  const prisma = {
    liveEvent: {
      findUnique: jest.fn().mockResolvedValue({ id: 'e1', coverImageUrl: cover }),
      update: jest.fn(),
    },
    eventPhoto: {
      findMany: jest.fn().mockResolvedValue(rows),
      count: jest.fn().mockResolvedValue(rows.length),
      findFirst: jest
        .fn()
        .mockImplementation(({ where }: { where: { id?: string } }) =>
          Promise.resolve(
            where.id
              ? (rows.find((r) => r.id === where.id) ?? null)
              : (rows[rows.length - 1] ?? null),
          ),
        ),
      createMany: jest.fn(),
      delete: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const audit = { log: jest.fn() };
  return { svc: new EventPhotosService(prisma as never, audit as never), prisma, audit };
}

describe('event photo gallery (admin)', () => {
  it('appends photos after the last one and makes the first the main photo when there is no cover', async () => {
    const { svc, prisma } = setup(null, [{ id: 'p1', url: url(1), order: 4 }]);
    await svc.add('e1', { urls: [url(2), url(3), url(2)] }, 'admin');
    expect(prisma.eventPhoto.createMany).toHaveBeenCalledWith({
      data: [
        { eventId: 'e1', url: url(2), order: 5 },
        { eventId: 'e1', url: url(3), order: 6 },
      ],
    });
    expect(prisma.liveEvent.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { coverImageUrl: url(2) },
    });
  });

  it('keeps an existing cover when adding photos', async () => {
    const { svc, prisma } = setup(url(9));
    await svc.add('e1', { urls: [url(1)] }, 'admin');
    expect(prisma.liveEvent.update).not.toHaveBeenCalled();
  });

  it('refuses more than the limit', async () => {
    const { svc, prisma } = setup(null);
    prisma.eventPhoto.count.mockResolvedValue(119);
    await expect(svc.add('e1', { urls: [url(1), url(2)] }, 'admin')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('makes a photo the main photo (the cover)', async () => {
    const { svc, prisma, audit } = setup(url(1), [
      { id: 'p1', url: url(1), order: 0 },
      { id: 'p2', url: url(2), order: 1 },
    ]);
    const r = await svc.makeMain('e1', 'p2', 'admin');
    expect(prisma.liveEvent.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { coverImageUrl: url(2) },
    });
    expect(r.coverImageUrl).toBe(url(2));
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'event.main_photo_set' }),
    );
  });

  it("refuses another event's photo", async () => {
    const { svc } = setup(null, [{ id: 'p1', url: url(1), order: 0 }]);
    await expect(svc.makeMain('e1', 'nope', 'admin')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('removing the main photo makes the next one main', async () => {
    const { svc, prisma } = setup(url(1), [
      { id: 'p1', url: url(1), order: 0 },
      { id: 'p2', url: url(2), order: 1 },
    ]);
    prisma.eventPhoto.count.mockResolvedValue(0);
    prisma.eventPhoto.findFirst.mockImplementation(({ where }: { where: { id?: string } }) =>
      Promise.resolve(where.id === 'p1' ? { id: 'p1', url: url(1) } : { id: 'p2', url: url(2) }),
    );
    const r = await svc.remove('e1', 'p1', 'admin');
    expect(prisma.eventPhoto.delete).toHaveBeenCalledWith({ where: { id: 'p1' } });
    expect(prisma.liveEvent.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { coverImageUrl: url(2) },
    });
    expect(r.coverImageUrl).toBe(url(2));
  });

  it('the home strip lists marked photos of published community events, with their event', async () => {
    const { svc, prisma } = setup(null);
    prisma.eventPhoto.findMany.mockResolvedValue([
      {
        id: 'p1',
        url: url(1),
        captionEn: 'Keynote',
        captionAr: '',
        event: { slug: 'gdg', titleEn: 'GDG day', titleAr: '' },
      },
    ]);
    const r = await svc.home();
    expect(prisma.eventPhoto.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { showOnHome: true, event: { inEvents: true, status: 'PUBLISHED' } },
        take: 30,
      }),
    );
    expect(r).toEqual([
      {
        id: 'p1',
        url: url(1),
        captionEn: 'Keynote',
        captionAr: '',
        eventSlug: 'gdg',
        eventTitleEn: 'GDG day',
        eventTitleAr: 'GDG day',
      },
    ]);
  });

  it('a reorder must name every photo once', async () => {
    const { svc, prisma } = setup(null, [
      { id: 'p1', url: url(1), order: 0 },
      { id: 'p2', url: url(2), order: 1 },
    ]);
    await expect(svc.reorder('e1', { ids: ['p1'] }, 'admin')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(svc.reorder('e1', { ids: ['p1', 'p1'] }, 'admin')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await svc.reorder('e1', { ids: ['p2', 'p1'] }, 'admin');
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.eventPhoto.update).toHaveBeenCalledWith({
      where: { id: 'p2' },
      data: { order: 0 },
    });
  });
});
