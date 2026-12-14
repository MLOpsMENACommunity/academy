import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  LESSON_FILE_MAX_BYTES,
  LESSON_FILE_TYPES,
  LESSON_FILE_UPLOAD_TTL_SEC,
  LESSON_FILES_PER_LESSON,
  lessonFileExtension,
  type LessonFileAttachInput,
  type LessonFileDto,
  type LessonFileUploadDto,
  type LessonFileUploadInput,
} from '@academy/shared';
import type { LessonFile } from '@prisma/client';
import type { Actor } from '../applications/workflow.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

export function toLessonFile(
  f: Pick<LessonFile, 'id' | 'labelEn' | 'labelAr' | 'fileName' | 'size'>,
): LessonFileDto {
  return {
    id: f.id,
    labelEn: f.labelEn,
    labelAr: f.labelAr || f.labelEn,
    fileName: f.fileName,
    size: f.size,
  };
}

/**
 * Admin: files attached to a lesson (lesson-files.ts). The browser uploads the file straight to the
 * private bucket with a signed link, then attaches it with its label; removing it deletes the file.
 */
@Injectable()
export class AdminLessonFilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async list(courseId: string, sessionId: string): Promise<LessonFileDto[]> {
    await this.session(courseId, sessionId);
    const rows = await this.prisma.lessonFile.findMany({
      where: { sessionId },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toLessonFile);
  }

  private async session(courseId: string, sessionId: string) {
    const s = await this.prisma.courseSession.findFirst({
      where: { id: sessionId, courseId },
      select: { id: true, order: true },
    });
    if (!s) throw new NotFoundException('Session not found');
    return s;
  }

  private async full(sessionId: string): Promise<boolean> {
    return (
      (await this.prisma.lessonFile.count({ where: { sessionId } })) >= LESSON_FILES_PER_LESSON
    );
  }

  /** A signed link to upload one file to. Nothing changes until it is attached. */
  async uploadUrl(
    courseId: string,
    sessionId: string,
    input: LessonFileUploadInput,
  ): Promise<LessonFileUploadDto> {
    await this.session(courseId, sessionId);
    if (await this.full(sessionId))
      throw new BadRequestException({
        code: 'TOO_MANY_FILES',
        message: `A lesson has at most ${LESSON_FILES_PER_LESSON} files`,
      });
    const ext = lessonFileExtension(input.fileName)!;
    const contentType = LESSON_FILE_TYPES[ext];
    const { key, url } = await this.storage.lessonFileUploadUrl(
      ext,
      contentType,
      input.size,
      LESSON_FILE_UPLOAD_TTL_SEC,
    );
    return { key, url, contentType };
  }

  /** The upload finished: the file joins the lesson. A file that can't be attached is deleted. */
  async attach(
    courseId: string,
    sessionId: string,
    input: LessonFileAttachInput,
    actor: Actor,
  ): Promise<LessonFileDto[]> {
    const s = await this.session(courseId, sessionId);
    if (
      await this.prisma.lessonFile.findUnique({ where: { key: input.key }, select: { id: true } })
    ) {
      throw new BadRequestException({
        code: 'FILE_IN_USE',
        message: 'This file is already attached',
      });
    }
    const refuse = async (code: string, message: string): Promise<never> => {
      await this.storage.delete(input.key).catch(() => undefined);
      throw new BadRequestException({ code, message });
    };
    // The key's extension was chosen from the declared name when the link was signed.
    const ext = input.key.slice(input.key.lastIndexOf('.') + 1);
    if (ext !== lessonFileExtension(input.fileName))
      await refuse('BAD_FILE', 'The file name does not match the upload');
    if (await this.full(sessionId))
      await refuse('TOO_MANY_FILES', `A lesson has at most ${LESSON_FILES_PER_LESSON} files`);
    const size = await this.storage.size(input.key);
    if (size === null || size === 0) await refuse('FILE_NOT_UPLOADED', 'The file was not uploaded');
    if (size! > LESSON_FILE_MAX_BYTES)
      await refuse('FILE_TOO_BIG', 'The file is larger than 100 MB');
    const last = await this.prisma.lessonFile.findFirst({
      where: { sessionId },
      orderBy: { order: 'desc' },
      select: { order: true },
    });
    try {
      await this.prisma.lessonFile.create({
        data: {
          sessionId,
          key: input.key,
          fileName: input.fileName,
          contentType: LESSON_FILE_TYPES[ext as keyof typeof LESSON_FILE_TYPES],
          size: size!,
          labelEn: input.labelEn,
          labelAr: input.labelAr,
          order: (last?.order ?? -1) + 1,
        },
      });
    } catch (e) {
      // Attached at the same moment by another request (key is unique).
      if ((e as { code?: string }).code === 'P2002')
        throw new BadRequestException({
          code: 'FILE_IN_USE',
          message: 'This file is already attached',
        });
      throw e;
    }
    await this.audit.log({
      actorId: actor.id,
      action: 'course.lesson_file.attached',
      entityType: 'Course',
      entityId: courseId,
      metadata: { lesson: s.order, bytes: size },
    });
    return this.list(courseId, sessionId);
  }

  async remove(
    courseId: string,
    sessionId: string,
    fileId: string,
    actor: Actor,
  ): Promise<LessonFileDto[]> {
    const s = await this.session(courseId, sessionId);
    const file = await this.prisma.lessonFile.findFirst({
      where: { id: fileId, sessionId },
      select: { id: true, key: true },
    });
    if (file) {
      await this.prisma.lessonFile.delete({ where: { id: file.id } });
      await this.storage.delete(file.key).catch(() => undefined);
      await this.audit.log({
        actorId: actor.id,
        action: 'course.lesson_file.removed',
        entityType: 'Course',
        entityId: courseId,
        metadata: { lesson: s.order },
      });
    }
    return this.list(courseId, sessionId);
  }
}
