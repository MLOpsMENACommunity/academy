import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  lessonFileAttachSchema,
  lessonFileDiscardSchema,
  lessonFileUploadSchema,
  type LessonFileAttachInput,
  type LessonFileDiscardInput,
  type LessonFileDto,
  type LessonFileUploadDto,
  type LessonFileUploadInput,
} from '@academy/shared';
import { AdminCan, CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AdminLessonFilesService } from './admin-lesson-files.service';

/** Admin: files attached to a lesson, kept in the academy's private storage (the course's Sessions tab). */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('ACADEMIC', 'COURSE_BUILDER')
@Controller('admin/courses/:id/sessions/:sessionId/files')
export class AdminLessonFilesController {
  constructor(private readonly files: AdminLessonFilesService) {}

  @Get()
  list(@Param('id') id: string, @Param('sessionId') sessionId: string): Promise<LessonFileDto[]> {
    return this.files.list(id, sessionId);
  }

  @Post('upload')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  upload(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Body(new ZodPipe(lessonFileUploadSchema)) body: LessonFileUploadInput,
  ): Promise<LessonFileUploadDto> {
    return this.files.uploadUrl(id, sessionId, body);
  }

  @Post('discard')
  @HttpCode(204)
  async discard(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Body(new ZodPipe(lessonFileDiscardSchema)) body: LessonFileDiscardInput,
  ): Promise<void> {
    await this.files.discard(id, sessionId, body.key);
  }

  @Post()
  attach(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Body(new ZodPipe(lessonFileAttachSchema)) body: LessonFileAttachInput,
  ): Promise<LessonFileDto[]> {
    return this.files.attach(id, sessionId, body, user);
  }

  @Delete(':fileId')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Param('fileId') fileId: string,
  ): Promise<LessonFileDto[]> {
    return this.files.remove(id, sessionId, fileId, user);
  }
}
