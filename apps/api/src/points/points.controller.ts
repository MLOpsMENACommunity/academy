import { Body, Controller, Get, Header, Param, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  academyBoardOptInSchema,
  academyBoardQuerySchema,
  type AcademyBoardDto,
  type AcademyBoardQuery,
  leaderboardOptInSchema,
  leaderboardQuerySchema,
  type LeaderboardDto,
  type LeaderboardQuery,
  type MyPointsDto,
  type PointsEntryDto,
  type StreakDto,
} from '@academy/shared';
import type { z } from 'zod';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AcademyBoardService } from './academy-board.service';
import { LeaderboardService } from './leaderboard.service';
import { PointsService } from './points.service';
import { StreakService } from './streak.service';

/** Students: their points and badges, and the course leaderboards. */
@ApiTags('points')
@Controller()
export class PointsController {
  constructor(
    private readonly points: PointsService,
    private readonly boards: LeaderboardService,
    private readonly academy: AcademyBoardService,
    private readonly streaks: StreakService,
  ) {}

  @Get('me/points')
  @Header('Cache-Control', 'private, no-store')
  mine(@CurrentUser() user: AuthUser): Promise<MyPointsDto> {
    return this.points.mine(user.id);
  }

  /** Learning streak (FEATURES.md 8.2): days in a row with learning, with a weekly freeze. */
  @Get('me/streak')
  @Header('Cache-Control', 'private, no-store')
  streak(@CurrentUser() user: AuthUser): Promise<StreakDto> {
    return this.streaks.mine(user.id);
  }

  @Get('me/points/history')
  @Header('Cache-Control', 'private, no-store')
  history(@CurrentUser() user: AuthUser): Promise<PointsEntryDto[]> {
    return this.points.history(user.id);
  }

  @Get('learn/:slug/leaderboard')
  @Header('Cache-Control', 'private, no-store')
  board(@CurrentUser() user: AuthUser, @Param('slug') slug: string, @Query(new ZodPipe(leaderboardQuerySchema)) q: LeaderboardQuery): Promise<LeaderboardDto> {
    return this.boards.board(user, slug, q);
  }

  @Put('learn/:slug/leaderboard/opt-in')
  optIn(@CurrentUser() user: AuthUser, @Param('slug') slug: string, @Body(new ZodPipe(leaderboardOptInSchema)) body: z.infer<typeof leaderboardOptInSchema>): Promise<{ optedIn: boolean }> {
    return this.boards.setOptIn(user, slug, body.optedIn);
  }

  @Get('leaderboard')
  @Header('Cache-Control', 'private, no-store')
  academyBoard(@CurrentUser() user: AuthUser, @Query(new ZodPipe(academyBoardQuerySchema)) q: AcademyBoardQuery): Promise<AcademyBoardDto> {
    return this.academy.board(user, q);
  }

  @Put('leaderboard/opt-in')
  academyOptIn(@CurrentUser() user: AuthUser, @Body(new ZodPipe(academyBoardOptInSchema)) body: z.infer<typeof academyBoardOptInSchema>): Promise<{ show: boolean }> {
    return this.academy.setShow(user, body.show);
  }
}
