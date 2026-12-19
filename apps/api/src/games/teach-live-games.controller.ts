import { Body, Controller, Get, Header, Param, Post, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  liveGameActionSchema,
  liveGameCreateSchema,
  livePollActionSchema,
  livePollCreateSchema,
  type LiveGameCreateInput,
  type LiveGameSummaryDto,
  type LiveHostDto,
  type LivePollActionInput,
  type LivePollCreateInput,
} from '@academy/shared';
import type { Response } from 'express';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { CourseCan, CoursePermissionGuard } from '../course-access/course-permission.guard';
import { LiveGamesService } from './live-games.service';

const WRITE_LIMIT = { default: { limit: 60, ttl: 60_000 } };

/**
 * Teaching → {course} → Live game: staff who manage the course's assessments (and SUPER/ACADEMIC
 * admins) host a live game on a shared screen. A game of another course is a 404.
 */
@ApiTags('teach')
@UseGuards(CoursePermissionGuard)
@Controller('teach/courses')
export class TeachLiveGamesController {
  constructor(private readonly live: LiveGamesService) {}

  @Get(':courseId/live-games/pool')
  @CourseCan('MANAGE_ASSESSMENTS')
  @Header('Cache-Control', 'private, no-store')
  async pool(@Param('courseId') courseId: string): Promise<{ poolSize: number }> {
    return { poolSize: await this.live.poolSize(courseId) };
  }

  /** The course's last 10 live games (to open a finished one's report). */
  @Get(':courseId/live-games')
  @CourseCan('MANAGE_ASSESSMENTS')
  @Header('Cache-Control', 'private, no-store')
  list(@Param('courseId') courseId: string): Promise<LiveGameSummaryDto[]> {
    return this.live.list(courseId);
  }

  /** 409 GAMES_NOT_READY. Ends any game of the course still open. */
  @Post(':courseId/live-games')
  @CourseCan('MANAGE_ASSESSMENTS')
  @Throttle(WRITE_LIMIT)
  create(
    @CurrentUser() user: AuthUser,
    @Param('courseId') courseId: string,
    @Body(new ZodPipe(liveGameCreateSchema)) body: LiveGameCreateInput,
  ): Promise<LiveHostDto> {
    return this.live.create(courseId, body, user);
  }

  @Get(':courseId/live-games/:id')
  @CourseCan('MANAGE_ASSESSMENTS')
  @Header('Cache-Control', 'private, no-store')
  get(@Param('courseId') courseId: string, @Param('id') id: string): Promise<LiveHostDto> {
    return this.live.hostState(courseId, id);
  }

  /** START (from the lobby), REVEAL (close the question now), NEXT (after a reveal; past the last one, ends), END. */
  @Post(':courseId/live-games/:id/action')
  @CourseCan('MANAGE_ASSESSMENTS')
  @Throttle(WRITE_LIMIT)
  act(
    @Param('courseId') courseId: string,
    @Param('id') id: string,
    @Body(new ZodPipe(liveGameActionSchema)) body: { action: 'START' | 'NEXT' | 'REVEAL' | 'END' },
  ): Promise<LiveHostDto> {
    return this.live.act(courseId, id, body.action);
  }

  /** Opens a quick poll or word cloud (in the lobby or after a question). 409 LIVE_POLL_NOW. */
  @Post(':courseId/live-games/:id/poll')
  @CourseCan('MANAGE_ASSESSMENTS')
  @Throttle(WRITE_LIMIT)
  openPoll(
    @Param('courseId') courseId: string,
    @Param('id') id: string,
    @Body(new ZodPipe(livePollCreateSchema)) body: LivePollCreateInput,
  ): Promise<LiveHostDto> {
    return this.live.openPoll(courseId, id, body);
  }

  /** CLOSE (stop answers, keep the results up), CLEAR (back to the game), HIDE_WORD (take a word off the cloud). */
  @Post(':courseId/live-games/:id/poll/action')
  @CourseCan('MANAGE_ASSESSMENTS')
  @Throttle(WRITE_LIMIT)
  pollAction(
    @Param('courseId') courseId: string,
    @Param('id') id: string,
    @Body(new ZodPipe(livePollActionSchema)) body: LivePollActionInput,
  ): Promise<LiveHostDto> {
    return this.live.pollAction(courseId, id, body);
  }

  @Get(':courseId/live-games/:id/events')
  @CourseCan('MANAGE_ASSESSMENTS')
  async events(
    @Param('courseId') courseId: string,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    await this.live.openHostStream(courseId, id, res);
  }
}
