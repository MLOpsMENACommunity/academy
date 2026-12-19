import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  EVENT_PHOTOS_MAX,
  HOME_EVENT_PHOTOS_MAX,
  type AddEventPhotosInput,
  type AdminEventPhotosDto,
  type EventPhotoDto,
  type HomeEventPhotoDto,
  type ReorderEventPhotosInput,
  type UpdateEventPhotoInput,
} from '@academy/shared';
import type { EventPhoto, LiveEvent } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

export const photoOrder = { orderBy: [{ order: 'asc' as const }, { createdAt: 'asc' as const }] };

export function toPhotoDto(p: EventPhoto): EventPhotoDto {
  return {
    id: p.id,
    url: p.url,
    captionEn: p.captionEn,
    captionAr: p.captionAr,
    showOnHome: p.showOnHome,
  };
}

/**
 * An event's photo gallery. Photos are public images uploaded through Admin → Media
 * (/api/media/…), so removing one from the gallery leaves the file (it may be used elsewhere).
 * The main photo is the event's cover image: "Make main photo" copies the photo's address there.
 */
@Injectable()
export class EventPhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async event(id: string): Promise<LiveEvent> {
    const e = await this.prisma.liveEvent.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Event not found');
    return e;
  }

  private async view(id: string, cover?: string | null): Promise<AdminEventPhotosDto> {
    const photos = await this.prisma.eventPhoto.findMany({ where: { eventId: id }, ...photoOrder });
    const coverImageUrl = cover !== undefined ? cover : (await this.event(id)).coverImageUrl;
    return { coverImageUrl, photos: photos.map(toPhotoDto) };
  }

  /** The home page strip: photos marked "Show on home page" from published community events, newest event first. */
  async home(): Promise<HomeEventPhotoDto[]> {
    const rows = await this.prisma.eventPhoto.findMany({
      where: { showOnHome: true, event: { inEvents: true, status: 'PUBLISHED' } },
      orderBy: [{ event: { startsAt: 'desc' } }, { order: 'asc' }, { createdAt: 'asc' }],
      take: HOME_EVENT_PHOTOS_MAX,
      include: { event: { select: { slug: true, titleEn: true, titleAr: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      url: r.url,
      captionEn: r.captionEn,
      captionAr: r.captionAr,
      eventSlug: r.event.slug,
      eventTitleEn: r.event.titleEn,
      eventTitleAr: r.event.titleAr || r.event.titleEn,
    }));
  }

  async list(id: string): Promise<AdminEventPhotosDto> {
    const e = await this.event(id);
    return this.view(id, e.coverImageUrl);
  }

  /** Appends photos in the given order. The first photo of an event without a cover becomes its main photo. */
  async add(id: string, input: AddEventPhotosInput, actorId: string): Promise<AdminEventPhotosDto> {
    const e = await this.event(id);
    const urls = [...new Set(input.urls)];
    const [count, last] = await Promise.all([
      this.prisma.eventPhoto.count({ where: { eventId: id } }),
      this.prisma.eventPhoto.findFirst({
        where: { eventId: id },
        orderBy: { order: 'desc' },
        select: { order: true },
      }),
    ]);
    if (count + urls.length > EVENT_PHOTOS_MAX) {
      throw new BadRequestException({
        code: 'TOO_MANY_PHOTOS',
        message: `An event can have at most ${EVENT_PHOTOS_MAX} photos`,
      });
    }
    const start = (last?.order ?? -1) + 1;
    await this.prisma.eventPhoto.createMany({
      data: urls.map((url, i) => ({ eventId: id, url, order: start + i })),
    });
    const cover = e.coverImageUrl ?? urls[0]!;
    if (!e.coverImageUrl)
      await this.prisma.liveEvent.update({ where: { id }, data: { coverImageUrl: cover } });
    await this.audit.log({
      actorId,
      action: 'event.photos_added',
      entityType: 'LiveEvent',
      entityId: id,
      metadata: { count: urls.length },
    });
    return this.view(id, cover);
  }

  private async photo(id: string, photoId: string): Promise<EventPhoto> {
    const p = await this.prisma.eventPhoto.findFirst({ where: { id: photoId, eventId: id } });
    if (!p) throw new NotFoundException('Photo not found');
    return p;
  }

  async update(
    id: string,
    photoId: string,
    input: UpdateEventPhotoInput,
    actorId: string,
  ): Promise<EventPhotoDto> {
    await this.photo(id, photoId);
    const p = await this.prisma.eventPhoto.update({
      where: { id: photoId },
      data: {
        captionEn: input.captionEn,
        captionAr: input.captionAr,
        showOnHome: input.showOnHome,
      },
    });
    await this.audit.log({
      actorId,
      action: 'event.photo_edited',
      entityType: 'LiveEvent',
      entityId: id,
      metadata: {
        photoId,
        ...(input.showOnHome !== undefined ? { showOnHome: input.showOnHome } : {}),
      },
    });
    return toPhotoDto(p);
  }

  /** The new order must name every photo of the event exactly once. */
  async reorder(
    id: string,
    input: ReorderEventPhotosInput,
    actorId: string,
  ): Promise<AdminEventPhotosDto> {
    const e = await this.event(id);
    const current = await this.prisma.eventPhoto.findMany({
      where: { eventId: id },
      select: { id: true },
    });
    const known = new Set(current.map((p) => p.id));
    if (
      new Set(input.ids).size !== input.ids.length ||
      input.ids.length !== known.size ||
      input.ids.some((x) => !known.has(x))
    ) {
      throw new BadRequestException({
        code: 'PHOTOS_CHANGED',
        message: 'The photos changed meanwhile. Reload the page and try again.',
      });
    }
    await this.prisma.$transaction(
      input.ids.map((photoId, order) =>
        this.prisma.eventPhoto.update({ where: { id: photoId }, data: { order } }),
      ),
    );
    await this.audit.log({
      actorId,
      action: 'event.photos_reordered',
      entityType: 'LiveEvent',
      entityId: id,
    });
    return this.view(id, e.coverImageUrl);
  }

  /** Makes a photo the main photo (the event's cover: top of the event page, cards and link previews). */
  async makeMain(id: string, photoId: string, actorId: string): Promise<AdminEventPhotosDto> {
    const p = await this.photo(id, photoId);
    await this.prisma.liveEvent.update({ where: { id }, data: { coverImageUrl: p.url } });
    await this.audit.log({
      actorId,
      action: 'event.main_photo_set',
      entityType: 'LiveEvent',
      entityId: id,
      metadata: { photoId },
    });
    return this.view(id, p.url);
  }

  /** Removes a photo from the gallery. Removing the main photo makes the next one main (or clears the cover). */
  async remove(id: string, photoId: string, actorId: string): Promise<AdminEventPhotosDto> {
    const e = await this.event(id);
    const p = await this.photo(id, photoId);
    await this.prisma.eventPhoto.delete({ where: { id: p.id } });
    let cover = e.coverImageUrl;
    if (
      cover === p.url &&
      !(await this.prisma.eventPhoto.count({ where: { eventId: id, url: p.url } }))
    ) {
      const next = await this.prisma.eventPhoto.findFirst({
        where: { eventId: id },
        ...photoOrder,
      });
      cover = next?.url ?? null;
      await this.prisma.liveEvent.update({ where: { id }, data: { coverImageUrl: cover } });
    }
    await this.audit.log({
      actorId,
      action: 'event.photo_removed',
      entityType: 'LiveEvent',
      entityId: id,
      metadata: { photoId },
    });
    return this.view(id, cover);
  }
}
