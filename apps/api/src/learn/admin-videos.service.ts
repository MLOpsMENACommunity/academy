import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { HOSTED_VIDEO_MAX_BYTES, HOSTED_VIDEO_UPLOAD_TTL_SEC, youtubeId, type AdminHostedVideoDto, type HostedVideoAttachInput, type HostedVideoUploadDto, type HostedVideoUploadInput } from '@academy/shared';
import type { Actor } from '../applications/workflow.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

/**
 * Admin: lesson videos the academy hosts (hosted-video.ts). The browser uploads the file straight
 * to the private bucket with a signed link, then attaches it to the lesson; replacing or removing
 * a lesson's video deletes the old file. Only paid self-paced courses play them (free ones use YouTube).
 */
@Injectable()
export class AdminVideosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async list(courseId: string): Promise<AdminHostedVideoDto[]> {
    const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
    if (!course) throw new NotFoundException('Course not found');
    const rows = await this.prisma.courseSession.findMany({
      where: { courseId },
      orderBy: [{ order: 'asc' }, { startsAt: 'asc' }],
      select: { id: true, order: true, titleEn: true, titleAr: true, videoKey: true, recordingUrl: true },
    });
    return rows.map((s) => ({
      sessionId: s.id,
      lesson: s.order,
      titleEn: s.titleEn,
      titleAr: s.titleAr,
      hosted: Boolean(s.videoKey),
      youtube: Boolean(s.recordingUrl && youtubeId(s.recordingUrl)),
    }));
  }

  private async session(courseId: string, sessionId: string) {
    const s = await this.prisma.courseSession.findFirst({ where: { id: sessionId, courseId }, select: { id: true, order: true, videoKey: true, course: { select: { selfPaced: true, type: true } } } });
    if (!s) throw new NotFoundException('Session not found');
    return s;
  }

  /** A signed link to upload one lesson's video to. Nothing changes until it is attached. */
  async uploadUrl(courseId: string, sessionId: string, input: HostedVideoUploadInput): Promise<HostedVideoUploadDto> {
    const s = await this.session(courseId, sessionId);
    if (!s.course.selfPaced || s.course.type !== 'PAID') throw new BadRequestException({ code: 'NOT_SELF_PACED', message: 'Only paid self-paced courses play hosted videos' });
    const { key, url } = await this.storage.videoUploadUrl(input.contentType, input.size, HOSTED_VIDEO_UPLOAD_TTL_SEC);
    return { key, url, contentType: input.contentType };
  }

  /**
   * The upload finished: the lesson plays this file from now on (the previous one is deleted).
   * A file that can't be attached is deleted, unless another lesson plays it, so nothing is left
   * in the bucket unused.
   */
  async attach(courseId: string, sessionId: string, input: HostedVideoAttachInput, actor: Actor): Promise<AdminHostedVideoDto[]> {
    const s = await this.session(courseId, sessionId);
    if (s.videoKey === input.key) return this.list(courseId);
    const taken = await this.prisma.courseSession.findFirst({ where: { videoKey: input.key }, select: { id: true } });
    if (taken) throw new BadRequestException({ code: 'IN_USE', message: 'This file belongs to another lesson' });
    const refuse = async (code: string, message: string): Promise<never> => {
      await this.storage.delete(input.key).catch(() => undefined);
      throw new BadRequestException({ code, message });
    };
    if (!s.course.selfPaced || s.course.type !== 'PAID') await refuse('NOT_SELF_PACED', 'Only paid self-paced courses play hosted videos');
    const size = await this.storage.size(input.key);
    if (size === null || size === 0) await refuse('NOT_UPLOADED', 'The video was not uploaded');
    if (size! > HOSTED_VIDEO_MAX_BYTES) await refuse('TOO_BIG', 'The video is larger than 5 GB');
    try {
      await this.prisma.courseSession.update({ where: { id: s.id }, data: { videoKey: input.key } });
    } catch (e) {
      // Attached to another lesson at the same moment (videoKey is unique).
      if ((e as { code?: string }).code === 'P2002') throw new BadRequestException({ code: 'IN_USE', message: 'This file belongs to another lesson' });
      throw e;
    }
    if (s.videoKey) await this.storage.delete(s.videoKey).catch(() => undefined);
    await this.audit.log({ actorId: actor.id, action: 'course.video.attached', entityType: 'Course', entityId: courseId, metadata: { lesson: s.order, bytes: size, replaced: Boolean(s.videoKey) } });
    return this.list(courseId);
  }

  /** The lesson goes back to its YouTube link (if any); the file is deleted. */
  async remove(courseId: string, sessionId: string, actor: Actor): Promise<AdminHostedVideoDto[]> {
    const s = await this.session(courseId, sessionId);
    if (s.videoKey) {
      await this.prisma.courseSession.update({ where: { id: s.id }, data: { videoKey: null } });
      await this.storage.delete(s.videoKey).catch(() => undefined);
      await this.audit.log({ actorId: actor.id, action: 'course.video.removed', entityType: 'Course', entityId: courseId, metadata: { lesson: s.order } });
    }
    return this.list(courseId);
  }
}
