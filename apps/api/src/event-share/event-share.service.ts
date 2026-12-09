import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { eventShareLine, eventShareTemplate, isEventShareId, type EventShareInfoDto, type PublicEventShareDto } from '@academy/shared';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { detectImageType } from '../storage/file-type';
import { StorageService } from '../storage/storage.service';
import { assertSharePng } from './share-png';

export interface StoredImage {
  body: Buffer;
  contentType: string;
}

/** 16 random bytes, base64url: 22 characters, unguessable. */
export const newShareCardId = (): string => randomBytes(16).toString('base64url');

/**
 * Deletes every share card of an account and its image (account deletion and anonymisation).
 * A card whose image can't be deleted stays (its public page is already hidden once the account
 * is deleted), so the next anonymisation run retries it. Returns false when any is left.
 */
export async function removeShareCardsForUser(
  prisma: Pick<PrismaService, 'eventShareCard'>,
  deleteObject: (key: string) => Promise<boolean>,
  userId: string,
): Promise<boolean> {
  const cards = await prisma.eventShareCard.findMany({ where: { attendance: { userId } }, select: { id: true, imageKey: true } });
  const done: string[] = [];
  for (const c of cards) if (await deleteObject(c.imageKey)) done.push(c.id);
  if (done.length) await prisma.eventShareCard.deleteMany({ where: { id: { in: done } } });
  return done.length === cards.length;
}

/**
 * The "I attended …" share image of a community event. The attendee's browser draws it from the
 * event's template; this service gives it the data (and their photo), stores the PNG it sends
 * back behind an unguessable id, and serves that PNG and its public page until it's deleted.
 */
@Injectable()
export class EventShareService {
  private readonly logger = new Logger(EventShareService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** The signed-in user's attendance at a community event, or null. */
  private async attendance(userId: string, slug: string) {
    return this.prisma.eventAttendance.findFirst({
      where: { userId, event: { slug, inEvents: true } },
      include: { event: true, shareCard: true },
    });
  }

  async info(userId: string, slug: string): Promise<EventShareInfoDto> {
    const a = await this.attendance(userId, slug);
    if (!a) return { attending: false };
    const e = a.event;
    return {
      attending: true,
      template: eventShareTemplate(e.shareTemplate),
      event: {
        slug: e.slug,
        titleEn: e.titleEn,
        startsAt: e.startsAt.toISOString(),
        mode: e.mode,
        venueEn: e.venueEn,
        city: e.city,
        partnerName: e.partnerName,
        // The key's random file name changes with every new upload: a safe cache-buster.
        backgroundUrl: e.shareBackgroundKey ? `/api/event-share/events/${e.slug}/background?v=${encodeURIComponent(e.shareBackgroundKey.split('/').pop() ?? '')}` : null,
      },
      line: eventShareLine(e.shareTextEn, e.titleEn),
      attendee: { name: a.fullName, headline: a.headline, hasPhoto: Boolean(a.photoKey) },
      card: a.shareCard ? { id: a.shareCard.id, updatedAt: a.shareCard.updatedAt.toISOString() } : null,
    };
  }

  /** The attendee's own check-in photo (private: only they get it, for drawing their image). */
  async photo(userId: string, slug: string): Promise<StoredImage> {
    const a = await this.attendance(userId, slug);
    if (!a?.photoKey) throw new NotFoundException('No photo');
    return this.image(a.photoKey);
  }

  /** The event's custom background (chosen by the team, the same for everyone). */
  async background(slug: string): Promise<StoredImage> {
    const e = await this.prisma.liveEvent.findFirst({ where: { slug, inEvents: true, status: { not: 'DRAFT' } }, select: { shareBackgroundKey: true } });
    if (!e?.shareBackgroundKey) throw new NotFoundException('No background');
    return this.image(e.shareBackgroundKey);
  }

  private async image(key: string): Promise<StoredImage> {
    const body = await this.storage.get(key);
    const contentType = body ? detectImageType(body) : null;
    if (!body || !contentType) throw new NotFoundException('Not found');
    return { body, contentType };
  }

  /** Saves the attendee's rendered image; one card per attendance (a new render replaces the image, the link stays). */
  async save(userId: string, slug: string, file: Express.Multer.File | undefined): Promise<{ id: string; updatedAt: string }> {
    const a = await this.attendance(userId, slug);
    // Only the attendee can make their card; anyone else learns nothing about the event's attendees.
    if (!a) throw new NotFoundException('Not an attendee of this event');
    const png = assertSharePng(file);
    const key = await this.storage.put('share-cards', png, 'image/png');
    const old = a.shareCard?.imageKey;
    const card = a.shareCard
      ? await this.prisma.eventShareCard.update({ where: { id: a.shareCard.id }, data: { imageKey: key } })
      : await this.prisma.eventShareCard.create({ data: { id: newShareCardId(), attendanceId: a.id, imageKey: key } });
    if (old) await this.safeDelete(old);
    return { id: card.id, updatedAt: card.updatedAt.toISOString() };
  }

  /** Deletes the attendee's card: the public page and the image stop at once. */
  async remove(userId: string, slug: string): Promise<void> {
    const a = await this.attendance(userId, slug);
    if (!a?.shareCard) throw new NotFoundException('No share image');
    await this.prisma.eventShareCard.delete({ where: { id: a.shareCard.id } });
    await this.safeDelete(a.shareCard.imageKey);
  }

  private async card(id: string) {
    if (!isEventShareId(id)) return null;
    const card = await this.prisma.eventShareCard.findUnique({
      where: { id },
      include: { attendance: { include: { event: true, user: { select: { deletedAt: true } } } } },
    });
    // A deleted account's card is gone for the public at once (the rows go with anonymisation).
    if (!card || card.attendance.user.deletedAt) return null;
    return card;
  }

  async publicCard(id: string): Promise<PublicEventShareDto> {
    const card = await this.card(id);
    if (!card) throw new NotFoundException('Not found');
    const { attendance: a } = card;
    const e = a.event;
    return {
      id: card.id,
      name: a.fullName,
      headline: a.headline,
      event: { slug: e.slug, titleEn: e.titleEn, titleAr: e.titleAr, startsAt: e.startsAt.toISOString(), city: e.city, partnerName: e.partnerName },
      line: eventShareLine(e.shareTextEn, e.titleEn),
      version: String(card.updatedAt.getTime()),
    };
  }

  async publicImage(id: string): Promise<Buffer> {
    const card = await this.card(id);
    const body = card ? await this.storage.get(card.imageKey) : null;
    if (!body) throw new NotFoundException('Not found');
    return body;
  }

  private async safeDelete(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (err) {
      // Keys are random (no personal data), so logging one for manual cleanup is safe.
      this.logger.warn(`Orphaned share image needs manual deletion: ${key} (${(err as Error).name})`);
    }
  }
}
