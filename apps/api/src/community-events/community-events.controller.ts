import { Body, Controller, Delete, Get, Header, HttpCode, Inject, NotFoundException, Param, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import {
  addEventPhotosSchema,
  adminAddAttendeeSchema,
  communityEventsQuerySchema,
  EVENT_PHOTO_MAX_BYTES,
  reorderEventPhotosSchema,
  toCsv,
  updateEventPhotoSchema,
  type AddEventPhotosInput,
  type AdminAddAttendeeInput,
  type AdminEventPhotosDto,
  type AdminAttendeeDto,
  type CheckInStatusDto,
  type CommunityEventDto,
  type EventAttendanceDto,
  type EventPhotoDto,
  type HomeEventPhotoDto,
  type ReorderEventPhotosInput,
  type UpdateEventPhotoInput,
} from '@academy/shared';
import type { Response } from 'express';
import qrcode from 'qrcode-generator';
import { AuditService } from '../audit/audit.service';
import { AdminCan, CurrentUser, Public, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { CommunityEventsService } from './community-events.service';
import { EventPhotosService } from './event-photos.service';

const photoUpload = FileInterceptor('photo', { limits: { fileSize: EVENT_PHOTO_MAX_BYTES, files: 1, fields: 10, fieldSize: 4_000 } });

function sendImage(res: Response, img: { body: Buffer; contentType: string }): void {
  res.setHeader('Content-Type', img.contentType);
  // Personal data: never kept by a shared cache.
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(img.body);
}

/** The Events section (/events) and the venue QR check-in. */
@ApiTags('community-events')
@Controller('community-events')
export class CommunityEventsController {
  constructor(
    private readonly events: CommunityEventsService,
    private readonly photos: EventPhotosService,
  ) {}

  /** The home page strip of event photos (before :slug). */
  @Public()
  @SkipThrottle()
  @Get('home-photos')
  homePhotos(): Promise<HomeEventPhotoDto[]> {
    return this.photos.home();
  }

  @Public()
  @SkipThrottle()
  @Get()
  list(@Query(new ZodPipe(communityEventsQuerySchema)) q: { mode?: 'ONLINE' | 'OFFLINE' }) {
    return this.events.list(q.mode);
  }

  @Public()
  @SkipThrottle()
  @Get(':slug')
  get(@Param('slug') slug: string): Promise<CommunityEventDto> {
    return this.events.get(slug);
  }

  /** Whether a code opens the form now (and the viewer's record, when signed in). */
  @Public()
  @Get(':slug/check-in')
  @Header('Cache-Control', 'private, no-store')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  status(@Param('slug') slug: string, @Query('code') code: string | undefined, @CurrentUser() user?: AuthUser): Promise<CheckInStatusDto> {
    return this.events.checkInStatus(slug, typeof code === 'string' ? code : undefined, user);
  }

  /** The check-in form (multipart: fields + optional `photo`). Signed in; email verification not needed. */
  @Post(':slug/check-in')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(photoUpload)
  checkIn(
    @CurrentUser() user: AuthUser,
    @Param('slug') slug: string,
    @Body() body: Record<string, unknown>,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<EventAttendanceDto> {
    return this.events.checkIn(user, slug, body, file);
  }

  @Get(':slug/attendance')
  @Header('Cache-Control', 'private, no-store')
  async mine(@CurrentUser() user: AuthUser, @Param('slug') slug: string): Promise<{ attendance: EventAttendanceDto | null }> {
    return { attendance: await this.events.mine(user, slug) };
  }

  /** Edit one's own record (no code needed once checked in). */
  @Put(':slug/attendance')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(photoUpload)
  editMine(
    @CurrentUser() user: AuthUser,
    @Param('slug') slug: string,
    @Body() body: Record<string, unknown>,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<EventAttendanceDto> {
    return this.events.editMine(user, slug, body, file);
  }

  /** One's own photo (bytes, same origin: the share image draws it on a canvas). */
  @Get(':slug/attendance/photo')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async myPhoto(@CurrentUser() user: AuthUser, @Param('slug') slug: string, @Res() res: Response): Promise<void> {
    sendImage(res, await this.events.myPhoto(user, slug));
  }
}

@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('ACADEMIC')
@Controller('admin/community-events')
export class AdminCommunityEventsController {
  constructor(
    private readonly events: CommunityEventsService,
    private readonly audit: AuditService,
    private readonly photos: EventPhotosService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ---- Photo gallery: upload the images with /admin/media/upload, then add their addresses here.

  @Get(':id/photos')
  listPhotos(@Param('id') id: string): Promise<AdminEventPhotosDto> {
    return this.photos.list(id);
  }

  @Post(':id/photos')
  addPhotos(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(addEventPhotosSchema)) body: AddEventPhotosInput): Promise<AdminEventPhotosDto> {
    return this.photos.add(id, body, user.id);
  }

  @Put(':id/photos-order')
  reorderPhotos(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(reorderEventPhotosSchema)) body: ReorderEventPhotosInput): Promise<AdminEventPhotosDto> {
    return this.photos.reorder(id, body, user.id);
  }

  @Put(':id/photos/:photoId')
  editPhoto(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('photoId') photoId: string,
    @Body(new ZodPipe(updateEventPhotoSchema)) body: UpdateEventPhotoInput,
  ): Promise<EventPhotoDto> {
    return this.photos.update(id, photoId, body, user.id);
  }

  /** Makes this photo the main photo (the event's cover). */
  @Post(':id/photos/:photoId/main')
  @HttpCode(200)
  mainPhoto(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('photoId') photoId: string): Promise<AdminEventPhotosDto> {
    return this.photos.makeMain(id, photoId, user.id);
  }

  @Delete(':id/photos/:photoId')
  removePhoto(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('photoId') photoId: string): Promise<AdminEventPhotosDto> {
    return this.photos.remove(id, photoId, user.id);
  }

  /** The venue check-in link and code (null when check-in is closed). */
  @Get(':id/check-in')
  @Header('Cache-Control', 'private, no-store')
  checkIn(@Param('id') id: string) {
    return this.events.checkInLink(id, this.env.WEB_URL);
  }

  /** The venue QR as SVG (print it large). */
  @Get(':id/check-in-qr.svg')
  async qr(@Param('id') id: string, @Res() res: Response): Promise<void> {
    const { url } = await this.events.checkInLink(id, this.env.WEB_URL);
    if (!url) throw new NotFoundException({ code: 'CHECK_IN_CLOSED', message: 'Check-in is closed: generate a code first' });
    const code = qrcode(0, 'M');
    code.addData(url);
    code.make();
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(code.createSvgTag({ cellSize: 8, margin: 4, scalable: true }));
  }

  /** Generates or rotates the venue check-in code. */
  @Post(':id/check-in-code')
  @HttpCode(200)
  rotate(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<{ checkInCode: string }> {
    return this.events.rotateCode(id, user.id);
  }

  /** Closes check-in. */
  @Delete(':id/check-in-code')
  @HttpCode(204)
  close(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    return this.events.closeCode(id, user.id);
  }

  @Get(':id/attendees')
  @Header('Cache-Control', 'private, no-store')
  attendees(@Param('id') id: string): Promise<AdminAttendeeDto[]> {
    return this.events.attendees(id);
  }

  @Get(':id/attendees.csv')
  async csv(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response): Promise<void> {
    const rows = await this.events.attendees(id);
    await this.audit.log({ actorId: user.id, action: 'event.attendees_exported', entityType: 'LiveEvent', entityId: id, metadata: { count: rows.length } });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="event-attendees-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(
      toCsv(
        ['Name', 'Email', 'Headline', 'LinkedIn', 'Tracks', 'Source', 'Checked in at', 'Has photo'],
        rows.map((r) => [r.fullName, r.email, r.headline, r.linkedinUrl, r.tracks.join(' '), r.source, r.checkedInAt, r.hasPhoto ? 'yes' : 'no']),
      ),
    );
  }

  @Post(':id/attendees')
  addAttendee(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(adminAddAttendeeSchema)) body: AdminAddAttendeeInput): Promise<AdminAttendeeDto> {
    return this.events.addAttendee(id, body, user.id);
  }

  @Put(':id/attendees/:attendanceId')
  editAttendee(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('attendanceId') attendanceId: string, @Body() body: unknown): Promise<AdminAttendeeDto> {
    return this.events.editAttendee(id, attendanceId, body, user.id);
  }

  @Delete(':id/attendees/:attendanceId')
  @HttpCode(204)
  removeAttendee(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('attendanceId') attendanceId: string): Promise<void> {
    return this.events.removeAttendee(id, attendanceId, user.id);
  }

  @Get(':id/attendees/:attendanceId/photo')
  async photo(@Param('id') id: string, @Param('attendanceId') attendanceId: string, @Res() res: Response): Promise<void> {
    sendImage(res, await this.events.attendeePhoto(id, attendanceId));
  }

  @Post(':id/project-file')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 1 } }))
  projectFile(@CurrentUser() user: AuthUser, @Param('id') id: string, @UploadedFile() file?: Express.Multer.File) {
    return this.events.uploadProjectFile(id, file, user.id);
  }

  @Delete(':id/project-file')
  @HttpCode(204)
  removeProjectFile(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    return this.events.removeProjectFile(id, user.id);
  }

  @Post(':id/share-background')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: EVENT_PHOTO_MAX_BYTES, files: 1, fields: 1 } }))
  shareBackground(@CurrentUser() user: AuthUser, @Param('id') id: string, @UploadedFile() file?: Express.Multer.File) {
    return this.events.uploadShareBackground(id, file, user.id);
  }

  @Delete(':id/share-background')
  @HttpCode(204)
  removeShareBackground(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    return this.events.removeShareBackground(id, user.id);
  }
}
