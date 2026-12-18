import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { checkpointImportSchema, type AdminLessonCheckpointsDto, type CheckpointImportInput } from '@academy/shared';
import { AdminCan, CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AdminCheckpointsService } from './admin-checkpoints.service';

/** Admin: the questions that pause a self-paced course's videos (the course's Sessions tab). */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('ACADEMIC', 'COURSE_BUILDER')
@Controller('admin/courses/:id/checkpoints')
export class AdminCheckpointsController {
  constructor(private readonly checkpoints: AdminCheckpointsService) {}

  @Get()
  list(@Param('id') id: string): Promise<AdminLessonCheckpointsDto[]> {
    return this.checkpoints.list(id);
  }

  /** The spreadsheet upload (parsed in the browser): each lesson in it gets exactly its rows. */
  @Put()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  replace(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(checkpointImportSchema)) body: CheckpointImportInput): Promise<AdminLessonCheckpointsDto[]> {
    return this.checkpoints.replace(id, body, user);
  }

  @Delete(':sessionId')
  clear(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('sessionId') sessionId: string): Promise<AdminLessonCheckpointsDto[]> {
    return this.checkpoints.clear(id, sessionId, user);
  }
}
