import { Body, Controller, Get, Header, Param, ParseEnumPipe, Post, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  gameAnswerSchema,
  liveGameAnswerSchema,
  liveGameJoinSchema,
  type GameAnswerInput,
  type GameAnswerResultDto,
  type GameRoundDto,
  type GamesHomeDto,
  type LiveGameAnswerInput,
  type LiveGameJoinInput,
  type LiveGameStateDto,
  type LivePlayerDto,
  livePollAnswerSchema,
  pickedIds,
  type LivePollAnswerInput,
} from '@academy/shared';
import type { Response } from 'express';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { GamesService } from './games.service';
import { LiveGamesService } from './live-games.service';

/** Starting rounds and joining games; answers have their own, higher limit (a round is 10 quick answers). */
const START_LIMIT = { default: { limit: 20, ttl: 60_000 } };
const ANSWER_LIMIT = { default: { limit: 90, ttl: 60_000 } };
const JOIN_LIMIT = { default: { limit: 10, ttl: 60_000 } };

/** Quiz games for enrolled students: the course's games page, solo rounds and live games joined with a PIN. */
@ApiTags('games')
@Controller()
export class GamesController {
  constructor(
    private readonly games: GamesService,
    private readonly live: LiveGamesService,
  ) {}

  @Get('learn/:slug/games')
  @Header('Cache-Control', 'private, no-store')
  home(@CurrentUser() user: AuthUser, @Param('slug') slug: string): Promise<GamesHomeDto> {
    return this.games.home(user, slug);
  }

  /** 409 GAMES_NOT_READY (fewer than 5 game questions), 409 GAMES_DAILY_LIMIT (speed rounds), 409 GAMES_CUP_CLOSED (the Cup, not Friday). DAILY and CUP return today's round if already started. */
  @Post('learn/:slug/games/:mode')
  @Throttle(START_LIMIT)
  start(
    @CurrentUser() user: AuthUser,
    @Param('slug') slug: string,
    @Param('mode', new ParseEnumPipe({ speed: 'speed', daily: 'daily', cup: 'cup' })) mode: 'speed' | 'daily' | 'cup',
  ): Promise<GameRoundDto> {
    return this.games.start(user, slug, mode === 'daily' ? 'DAILY' : mode === 'cup' ? 'CUP' : 'SPEED');
  }

  @Get('games/rounds/:id')
  @Header('Cache-Control', 'private, no-store')
  round(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<GameRoundDto> {
    return this.games.get(user, id);
  }

  /** optionId "none" = the time ran out. */
  @Post('games/rounds/:id/answer')
  @Throttle(ANSWER_LIMIT)
  answer(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(gameAnswerSchema)) body: GameAnswerInput,
  ): Promise<GameAnswerResultDto> {
    return this.games.answer(user, id, pickedIds(body));
  }

  /** 404 LIVE_GAME_NOT_FOUND, 403 LIVE_GAME_NOT_ENROLLED, 409 LIVE_GAME_FULL. */
  @Post('live-games/join')
  @Throttle(JOIN_LIMIT)
  join(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(liveGameJoinSchema)) body: LiveGameJoinInput,
  ): Promise<{ gameId: string }> {
    return this.live.join(user, body.pin);
  }

  @Get('live-games/:id')
  @Header('Cache-Control', 'private, no-store')
  state(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ): Promise<LiveGameStateDto & { me: LivePlayerDto }> {
    return this.live.playerState(user, id);
  }

  /** Server-sent events: the game's state after every change (a player's own result comes from GET live-games/:id). */
  @Get('live-games/:id/events')
  async events(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    await this.live.openPlayerStream(user, id, res);
  }

  /** 409 LIVE_GAME_CLOSED (time's up or another question), LIVE_GAME_ANSWERED. */
  @Post('live-games/:id/answer')
  @Throttle(ANSWER_LIMIT)
  liveAnswer(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(liveGameAnswerSchema)) body: LiveGameAnswerInput,
  ): Promise<LivePlayerDto> {
    return this.live.answer(user, id, body.index, pickedIds(body));
  }

  /** A vote in the host's quick poll, or a word for the word cloud. 409 LIVE_POLL_CLOSED, LIVE_POLL_ANSWERED. */
  @Post('live-games/:id/poll')
  @Throttle(ANSWER_LIMIT)
  pollAnswer(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(livePollAnswerSchema)) body: LivePollAnswerInput,
  ): Promise<LivePlayerDto> {
    return this.live.pollAnswer(user, id, body);
  }
}
