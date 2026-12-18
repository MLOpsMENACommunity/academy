import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  hostedVideoAttachSchema,
  hostedVideoUploadSchema,
  type AdminHostedVideoDto,
  type HostedVideoAttachInput,
  type HostedVideoUploadDto,
  type HostedVideoUploadInput,
} from '@academy/shared';
import { AdminCan, CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AdminVideosService } from './admin-videos.service';

/** Admin: lesson videos the academy hosts in its private storage (the course's Sessions tab). */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('ACADEMIC', 'COURSE_BUILDER')
@Controller('admin/courses/:id/videos')
export class AdminVideosController {
  constructor(private readonly videos: AdminVideosService) {}

  @Get()
  list(@Param('id') id: string): Promise<AdminHostedVideoDto[]> {
    return this.videos.list(id);
  }

  @Post(':sessionId/upload')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  upload(@Param('id') id: string, @Param('sessionId') sessionId: string, @Body(new ZodPipe(hostedVideoUploadSchema)) body: HostedVideoUploadInput): Promise<HostedVideoUploadDto> {
    return this.videos.uploadUrl(id, sessionId, body);
  }

  @Put(':sessionId')
  attach(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('sessionId') sessionId: string, @Body(new ZodPipe(hostedVideoAttachSchema)) body: HostedVideoAttachInput): Promise<AdminHostedVideoDto[]> {
    return this.videos.attach(id, sessionId, body, user);
  }

  @Delete(':sessionId')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('sessionId') sessionId: string): Promise<AdminHostedVideoDto[]> {
    return this.videos.remove(id, sessionId, user);
  }
}
