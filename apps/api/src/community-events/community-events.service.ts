import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  adminEditAttendeeSchema,
  canWriteAttendance,
  checkInState,
  checkInWindow,
  cleanTracks,
  eventAttendanceInputSchema,
  eventCheckInSchema,
  EVENT_PHOTO_MAX_BYTES,
  readTracks,
  type AdminAddAttendeeInput,
  type AdminAttendeeDto,
  type CheckInStatusDto,
  type CommunityEventDto,
  type EventAttendanceDto,
} from '@academy/shared';
import type { EventAttendance, EventPhoto, LiveEvent } from '@prisma/client';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { ZodTypeAny, z } from 'zod';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/decorators';
import { EventsService, withCount, type EventWithCount } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';
import { photoOrder, toPhotoDto } from './event-photos.service';
import { detectFileType, detectImageType } from '../storage/file-type';
import { StorageService } from '../storage/storage.service';

const PUBLIC_STATUSES = ['PUBLISHED', 'CANCELLED'] as const;
/** Sessions last at most 10 hours (schema max). */
const MAX_DURATION_MS = 600 * 60_000;
const PAST_LIMIT = 100;
/** Storage prefixes: random keys in the private bucket (never public). */
const PHOTO_PREFIX = 'submissions';
const FILE_PREFIX = 'submissions';
const PROJECT_FILE_MAX_BYTES = 10 * 1024 * 1024;

/** Validates like ZodPipe (multipart bodies are parsed here, after the file). */
function parse<T extends ZodTypeAny>(schema: T, value: unknown): z.infer<T> {
  const r = schema.safeParse(value);
  if (!r.success) {
    throw new BadRequestException({
      statusCode: 400,
      message: 'Validation failed',
      errors: r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  return r.data;
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** A code that is easy to type from a printed sheet: no 0/O/1/I/L. */
export function newCheckInCode(length = 10): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(length);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export function toAttendanceDto(a: EventAttendance): EventAttendanceDto {
  return {
    fullName: a.fullName,
    headline: a.headline,
    linkedinUrl: a.linkedinUrl,
    tracks: a.tracks,
    hasPhoto: Boolean(a.photoKey),
    source: a.source,
    checkedInAt: a.checkedInAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

/**
 * The Events section (/events): community events the team runs or joins, the venue QR
 * check-in, and the attendee list. A community event is a LiveEvent with inEvents = true.
 */
@Injectable()
export class CommunityEventsService {
  private readonly logger = new Logger(CommunityEventsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  toDto(e: EventWithCount & { photos?: EventPhoto[]; _count: { photos?: number } }, now = new Date()): CommunityEventDto {
    const base = this.events.toDto(e, undefined, now);
    return {
      ...base,
      inEvents: true,
      mode: e.mode,
      eventKind: e.kind,
      venueEn: e.venueEn,
      venueAr: e.venueAr || e.venueEn,
      city: e.city,
      venueMapUrl: e.venueMapUrl,
      partnerName: e.partnerName,
      tracks: readTracks(e.tracks),
      endsAt: new Date(e.startsAt.getTime() + e.durationMin * 60_000).toISOString(),
      hasProject: e.projectEnabled,
      projectDeadline: e.projectDeadline?.toISOString() ?? null,
      photos: (e.photos ?? []).map(toPhotoDto),
      photoCount: e.photos?.length ?? e._count.photos ?? 0,
    };
  }

  /** Upcoming and past community events, optionally one tab (a hybrid event is in both). */
  async list(mode?: 'ONLINE' | 'OFFLINE', now = new Date()): Promise<{ upcoming: CommunityEventDto[]; past: CommunityEventDto[] }> {
    const where = { status: 'PUBLISHED' as const, inEvents: true, ...(mode ? { mode: { in: [mode, 'HYBRID' as const] } } : {}) };
    const include = { ...withCount, _count: { select: { ...withCount._count.select, photos: true } } };
    const [current, past] = await Promise.all([
      this.prisma.liveEvent.findMany({
        where: { ...where, startsAt: { gte: new Date(now.getTime() - MAX_DURATION_MS) } },
        orderBy: { startsAt: 'asc' },
        include,
      }),
      this.prisma.liveEvent.findMany({ where: { ...where, startsAt: { lte: now } }, orderBy: { startsAt: 'desc' }, take: PAST_LIMIT, include }),
    ]);
    return {
      upcoming: current.map((e) => this.toDto(e, now)).filter((e) => !e.past),
      past: past.map((e) => this.toDto(e, now)).filter((e) => e.past),
    };
  }

  private async find(slug: string): Promise<EventWithCount & { photos: EventPhoto[] }> {
    if (!/^[a-z0-9-]{1,80}$/.test(slug)) throw new NotFoundException('Event not found');
    const e = await this.prisma.liveEvent.findUnique({ where: { slug }, include: { ...withCount, photos: photoOrder } });
    if (!e || !e.inEvents || !(PUBLIC_STATUSES as readonly string[]).includes(e.status)) throw new NotFoundException('Event not found');
    return e;
  }

  get(slug: string): Promise<CommunityEventDto> {
    return this.find(slug).then((e) => this.toDto(e));
  }

  private attendance(eventId: string, userId: string) {
    return this.prisma.eventAttendance.findUnique({ where: { eventId_userId: { eventId, userId } } });
  }

  // ------------------------------------------------------------------ check-in

  /** Whether the code opens the form now; the signed-in viewer's record if they checked in already. */
  async checkInStatus(slug: string, code: string | undefined, viewer?: AuthUser): Promise<CheckInStatusDto> {
    const e = await this.find(slug);
    const dto = this.toDto(e);
    const { opensAt, closesAt } = checkInWindow(e);
    const mine = viewer ? await this.attendance(e.id, viewer.id) : null;
    return {
      state: checkInState(e, code, new Date(), safeEqual),
      opensAt: opensAt.toISOString(),
      closesAt: closesAt.toISOString(),
      event: {
        slug: dto.slug,
        titleEn: dto.titleEn,
        titleAr: dto.titleAr,
        startsAt: dto.startsAt,
        venueEn: dto.venueEn,
        venueAr: dto.venueAr,
        city: dto.city,
        tracks: dto.tracks,
        partnerName: dto.partnerName,
      },
      attendance: mine ? toAttendanceDto(mine) : null,
    };
  }

  /** Checks a photo upload; returns its type or throws. */
  private photoType(file: Express.Multer.File): 'image/jpeg' | 'image/png' | 'image/webp' {
    if (file.size > EVENT_PHOTO_MAX_BYTES) throw new BadRequestException({ code: 'FILE_TOO_LARGE', message: 'The photo must be 5 MB or smaller' });
    const type = detectImageType(file.buffer);
    if (!type) throw new BadRequestException({ code: 'FILE_TYPE', message: 'Upload a JPG, PNG or WebP image' });
    return type;
  }

  private async safeDelete(key: string | null | undefined): Promise<void> {
    if (!key) return;
    try {
      await this.storage.delete(key);
    } catch (err) {
      // Keys are random (no personal data), so logging one for manual cleanup is safe.
      this.logger.warn(`Orphaned event object needs manual deletion: ${key} (${(err as Error).name})`);
    }
  }

  /**
   * The venue QR form. A first check-in needs the code inside the window; someone already
   * checked in may send it again (it updates their record). Email verification is not needed.
   */
  async checkIn(user: AuthUser, slug: string, body: unknown, file?: Express.Multer.File): Promise<EventAttendanceDto> {
    const input = parse(eventCheckInSchema, body);
    const e = await this.find(slug);
    const state = checkInState(e, input.code, new Date(), safeEqual);
    const existing = await this.attendance(e.id, user.id);
    if (!canWriteAttendance(state, Boolean(existing), false) && !existing) {
      throw new ForbiddenException({ code: `CHECK_IN_${state}`, message: checkInMessage(state) });
    }
    return this.write(e, user.id, input, file, existing);
  }

  /** Editing one's own record after checking in: no code needed. */
  async editMine(user: AuthUser, slug: string, body: unknown, file?: Express.Multer.File): Promise<EventAttendanceDto> {
    const input = parse(eventAttendanceInputSchema, body);
    const e = await this.find(slug);
    const existing = await this.attendance(e.id, user.id);
    if (!existing) throw new NotFoundException({ code: 'NOT_CHECKED_IN', message: 'You have not checked in to this event' });
    return this.write(e, user.id, input, file, existing);
  }

  private async write(
    e: LiveEvent,
    userId: string,
    input: z.infer<typeof eventAttendanceInputSchema>,
    file: Express.Multer.File | undefined,
    existing: EventAttendance | null,
  ): Promise<EventAttendanceDto> {
    const type = file?.buffer?.length ? this.photoType(file) : null;
    const photoKey = type && file ? await this.storage.put(PHOTO_PREFIX, file.buffer, type) : undefined;
    const removePhoto = Boolean(input.removePhoto) && !photoKey;
    const data = {
      fullName: input.fullName,
      headline: input.headline,
      linkedinUrl: input.linkedinUrl,
      tracks: cleanTracks(input.tracks, readTracks(e.tracks)),
      ...(photoKey ? { photoKey } : removePhoto ? { photoKey: null } : {}),
    };
    const saved = await this.prisma.eventAttendance.upsert({
      where: { eventId_userId: { eventId: e.id, userId } },
      create: { eventId: e.id, userId, source: 'CHECK_IN', ...data },
      update: data,
    });
    if (existing?.photoKey && (photoKey || removePhoto)) await this.safeDelete(existing.photoKey);
    if (!existing) {
      await this.audit.log({ actorId: userId, action: 'event.checked_in', entityType: 'LiveEvent', entityId: e.id, metadata: { slug: e.slug } });
    }
    return toAttendanceDto(saved);
  }

  async mine(user: AuthUser, slug: string): Promise<EventAttendanceDto | null> {
    const e = await this.find(slug);
    const a = await this.attendance(e.id, user.id);
    return a ? toAttendanceDto(a) : null;
  }

  /** The bytes of one's own photo (also used by the share image, drawn in the browser). */
  async myPhoto(user: AuthUser, slug: string): Promise<{ body: Buffer; contentType: string }> {
    const e = await this.find(slug);
    const a = await this.attendance(e.id, user.id);
    return this.photoBytes(a?.photoKey);
  }

  private async photoBytes(key: string | null | undefined): Promise<{ body: Buffer; contentType: string }> {
    if (!key) throw new NotFoundException('No photo');
    const body = await this.storage.get(key);
    if (!body) throw new NotFoundException('No photo');
    const contentType = detectImageType(body);
    if (!contentType) throw new NotFoundException('No photo');
    return { body, contentType };
  }

  // ------------------------------------------------------------------ admin

  private async adminEvent(id: string): Promise<LiveEvent> {
    const e = await this.prisma.liveEvent.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Event not found');
    return e;
  }

  /** Generates or rotates the venue code: the old QR stops working at once. */
  async rotateCode(id: string, actorId: string): Promise<{ checkInCode: string }> {
    const e = await this.adminEvent(id);
    const checkInCode = newCheckInCode();
    await this.prisma.liveEvent.update({ where: { id }, data: { checkInCode } });
    await this.audit.log({ actorId, action: e.checkInCode ? 'event.check_in_code_rotated' : 'event.check_in_code_created', entityType: 'LiveEvent', entityId: id, metadata: { slug: e.slug } });
    return { checkInCode };
  }

  /** The full check-in link in the venue QR (no locale: the visitor's language is picked on arrival), or null when closed. */
  async checkInLink(id: string, webUrl: string): Promise<{ url: string | null; code: string | null; slug: string }> {
    const e = await this.adminEvent(id);
    if (!e.checkInCode) return { url: null, code: null, slug: e.slug };
    return { url: `${webUrl.replace(/\/$/, '')}/events/${e.slug}/check-in?code=${encodeURIComponent(e.checkInCode)}`, code: e.checkInCode, slug: e.slug };
  }

  /** Closes check-in (no code: every QR stops working). */
  async closeCode(id: string, actorId: string): Promise<void> {
    const e = await this.adminEvent(id);
    await this.prisma.liveEvent.update({ where: { id }, data: { checkInCode: null } });
    await this.audit.log({ actorId, action: 'event.check_in_closed', entityType: 'LiveEvent', entityId: id, metadata: { slug: e.slug } });
  }

  async attendees(id: string): Promise<AdminAttendeeDto[]> {
    await this.adminEvent(id);
    const rows = await this.prisma.eventAttendance.findMany({
      where: { eventId: id, user: { deletedAt: null } },
      orderBy: { checkedInAt: 'asc' },
      include: { user: { select: { email: true, role: true } } },
    });
    return rows.map((r) => ({ ...toAttendanceDto(r), id: r.id, userId: r.userId, email: r.user.email, teamAccount: r.user.role === 'ADMIN' }));
  }

  /** Adds an existing account by email (source ADMIN). */
  async addAttendee(id: string, input: AdminAddAttendeeInput, actorId: string): Promise<AdminAttendeeDto> {
    const e = await this.adminEvent(id);
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: input.email, mode: 'insensitive' }, deletedAt: null },
      select: { id: true, email: true, role: true, profile: { select: { fullNameEn: true, jobTitle: true } } },
    });
    if (!user) throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'No account uses this email. Ask them to sign up first.' });
    if (await this.attendance(e.id, user.id)) throw new ConflictException({ code: 'ALREADY_ATTENDING', message: 'This person is already on the list' });
    const a = await this.prisma.eventAttendance.create({
      data: {
        eventId: e.id,
        userId: user.id,
        source: 'ADMIN',
        addedById: actorId,
        fullName: input.fullName?.trim() || user.profile?.fullNameEn || user.email.split('@')[0]!,
        headline: input.headline?.trim() || user.profile?.jobTitle || '',
      },
    });
    await this.audit.log({ actorId, action: 'event.attendee_added', entityType: 'LiveEvent', entityId: e.id, metadata: { userId: user.id } });
    return { ...toAttendanceDto(a), id: a.id, userId: user.id, email: user.email, teamAccount: user.role === 'ADMIN' };
  }

  private async adminAttendance(id: string, attendanceId: string) {
    const a = await this.prisma.eventAttendance.findFirst({ where: { id: attendanceId, eventId: id }, include: { user: { select: { email: true, role: true } } } });
    if (!a) throw new NotFoundException('Attendee not found');
    return a;
  }

  async editAttendee(id: string, attendanceId: string, body: unknown, actorId: string): Promise<AdminAttendeeDto> {
    const input = parse(adminEditAttendeeSchema, body);
    const e = await this.adminEvent(id);
    const a = await this.adminAttendance(id, attendanceId);
    const saved = await this.prisma.eventAttendance.update({
      where: { id: a.id },
      data: { fullName: input.fullName, headline: input.headline, linkedinUrl: input.linkedinUrl, tracks: cleanTracks(input.tracks, readTracks(e.tracks)) },
    });
    await this.audit.log({ actorId, action: 'event.attendee_edited', entityType: 'LiveEvent', entityId: id, metadata: { userId: a.userId } });
    return { ...toAttendanceDto(saved), id: saved.id, userId: saved.userId, email: a.user.email, teamAccount: a.user.role === 'ADMIN' };
  }

  /** A wrongly added attendee (a manual admin action only; nothing removes attendees automatically). */
  async removeAttendee(id: string, attendanceId: string, actorId: string): Promise<void> {
    const a = await this.adminAttendance(id, attendanceId);
    const certs = await this.prisma.eventCertificate.count({ where: { attendanceId: a.id } });
    if (certs > 0) {
      throw new ConflictException({ code: 'ATTENDEE_HAS_CERTIFICATE', message: 'This attendee already has a certificate. Revoke it instead of removing them.' });
    }
    await this.prisma.eventAttendance.delete({ where: { id: a.id } });
    await this.safeDelete(a.photoKey);
    await this.audit.log({ actorId, action: 'event.attendee_removed', entityType: 'LiveEvent', entityId: id, metadata: { userId: a.userId, source: a.source } });
  }

  async attendeePhoto(id: string, attendanceId: string): Promise<{ body: Buffer; contentType: string }> {
    const a = await this.adminAttendance(id, attendanceId);
    return this.photoBytes(a.photoKey);
  }

  /** The final project's data file (PDF): replaces the previous one. */
  async uploadProjectFile(id: string, file: Express.Multer.File | undefined, actorId: string): Promise<{ projectDataName: string }> {
    const e = await this.adminEvent(id);
    if (!file?.buffer?.length) throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'Choose a PDF file' });
    if (file.size > PROJECT_FILE_MAX_BYTES) throw new BadRequestException({ code: 'FILE_TOO_LARGE', message: 'The file must be 10 MB or smaller' });
    if (detectFileType(file.buffer) !== 'application/pdf') throw new BadRequestException({ code: 'FILE_TYPE', message: 'The data file must be a PDF' });
    const key = await this.storage.put(FILE_PREFIX, file.buffer, 'application/pdf');
    const name = (file.originalname || 'data.pdf').replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'data.pdf';
    await this.prisma.liveEvent.update({ where: { id }, data: { projectDataKey: key, projectDataName: name } });
    await this.safeDelete(e.projectDataKey);
    await this.audit.log({ actorId, action: 'event.project_file_uploaded', entityType: 'LiveEvent', entityId: id, metadata: { bytes: file.size } });
    return { projectDataName: name };
  }

  async removeProjectFile(id: string, actorId: string): Promise<void> {
    const e = await this.adminEvent(id);
    await this.prisma.liveEvent.update({ where: { id }, data: { projectDataKey: null, projectDataName: null } });
    await this.safeDelete(e.projectDataKey);
    await this.audit.log({ actorId, action: 'event.project_file_removed', entityType: 'LiveEvent', entityId: id });
  }

  /** The share image background (JPG, PNG or WebP). */
  async uploadShareBackground(id: string, file: Express.Multer.File | undefined, actorId: string): Promise<{ ok: true }> {
    const e = await this.adminEvent(id);
    if (!file?.buffer?.length) throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'Choose an image to upload' });
    const type = this.photoType(file);
    const key = await this.storage.put(PHOTO_PREFIX, file.buffer, type);
    await this.prisma.liveEvent.update({ where: { id }, data: { shareBackgroundKey: key } });
    await this.safeDelete(e.shareBackgroundKey);
    await this.audit.log({ actorId, action: 'event.share_background_uploaded', entityType: 'LiveEvent', entityId: id, metadata: { bytes: file.size } });
    return { ok: true };
  }

  async removeShareBackground(id: string, actorId: string): Promise<void> {
    const e = await this.adminEvent(id);
    await this.prisma.liveEvent.update({ where: { id }, data: { shareBackgroundKey: null } });
    await this.safeDelete(e.shareBackgroundKey);
    await this.audit.log({ actorId, action: 'event.share_background_removed', entityType: 'LiveEvent', entityId: id });
  }
}

export function checkInMessage(state: string): string {
  if (state === 'NOT_YET') return 'Check-in for this event has not opened yet';
  if (state === 'CLOSED') return 'Check-in for this event has closed';
  return 'This check-in code is not valid';
}
