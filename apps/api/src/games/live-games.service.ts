import { randomInt } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  ANSWER_GRACE_MS,
  answerPoints,
  GAME_MIN_QUESTIONS,
  LIVE_GAME_IDLE_MIN,
  LIVE_GAME_MAX_PLAYERS,
  livePoints,
  pickQuestions,
  POINTS_SOURCES,
  type LiveGameAction,
  type LiveGameCreateInput,
  type LiveGameStateDto,
  type LiveHostDto,
  type LivePlayerDto,
} from '@academy/shared';
import { Prisma, type LiveGame } from '@prisma/client';
import type { Response } from 'express';
import type { AuthUser } from '../common/decorators';
import { PointsService } from '../points/points.service';
import { PrismaService } from '../prisma/prisma.service';
import { correctIds, playerName, poolIds, questionDto, questionWithOptions } from './game-pool';
import { LiveHub } from './live-hub';

type GameWithCourse = LiveGame & { course: { slug: string; titleEn: string; titleAr: string } };

const BOARD_TOP = 5;
/** Answers arriving together are announced at most this often (the "12 answered" counter). */
const ANSWER_PUBLISH_MS = 400;

const notFound = () =>
  new NotFoundException({
    code: 'LIVE_GAME_NOT_FOUND',
    message: 'No game with this PIN is running',
  });

/**
 * Live games, like Kahoot: course staff open a game on a projector or a shared screen, students
 * join on their phones with a 6-digit PIN, everyone gets the same question with a countdown, a
 * fast right answer earns more, and a leaderboard follows each question. The host moves the
 * game on; the server closes each question when its time is up (or everyone answered). Screens
 * get updates over server-sent events, so no one polls. Ending the game gives each player course
 * points (one per right answer, plus 10/6/3 for the podium).
 */
@Injectable()
export class LiveGamesService implements OnModuleDestroy {
  private readonly logger = new Logger(LiveGamesService.name);
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly pending = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly points: PointsService,
    private readonly hub: LiveHub,
  ) {}

  onModuleDestroy(): void {
    for (const t of [...this.timers.values(), ...this.pending.values()]) clearTimeout(t);
  }

  // ------------------------------------------------------------------ host

  async poolSize(courseId: string): Promise<number> {
    return (await poolIds(this.prisma, courseId)).length;
  }

  async create(
    courseId: string,
    input: LiveGameCreateInput,
    user: AuthUser,
    now = new Date(),
  ): Promise<LiveHostDto> {
    const pool = await poolIds(this.prisma, courseId);
    if (pool.length < GAME_MIN_QUESTIONS)
      throw new ConflictException({
        code: 'GAMES_NOT_READY',
        message: 'This course has no game questions yet',
      });
    // One open game per course: opening a new one ends the old one.
    const open = await this.prisma.liveGame.findMany({
      where: { courseId, status: { not: 'ENDED' } },
      select: { id: true },
    });
    for (const g of open) await this.end(g.id, now);
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        const game = await this.prisma.liveGame.create({
          data: {
            courseId,
            hostId: user.id,
            pin: String(randomInt(100_000, 1_000_000)),
            questionIds: pickQuestions(pool, input.questions),
            secondsPerQuestion: input.seconds,
            createdAt: now,
          },
        });
        return this.hostState(courseId, game.id, now);
      } catch (err) {
        // That PIN is taken by another open game: draw again.
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'))
          throw err;
      }
    }
    throw new ConflictException({ code: 'LIVE_GAME_PIN', message: 'Try again' });
  }

  async hostState(courseId: string, gameId: string, now = new Date()): Promise<LiveHostDto> {
    const game = await this.load(gameId, now);
    if (game.courseId !== courseId) throw notFound();
    return this.buildHost(game, now);
  }

  async act(
    courseId: string,
    gameId: string,
    action: LiveGameAction,
    now = new Date(),
  ): Promise<LiveHostDto> {
    const game = await this.load(gameId, now);
    if (game.courseId !== courseId) throw notFound();
    if (action === 'END') await this.end(game.id, now);
    else if (action === 'START' && game.status === 'LOBBY') await this.ask(game, 0, now);
    else if (action === 'REVEAL' && game.status === 'QUESTION')
      await this.reveal(game.id, game.index);
    else if (action === 'NEXT' && game.status === 'REVEAL') {
      if (game.index + 1 < game.questionIds.length) await this.ask(game, game.index + 1, now);
      else await this.end(game.id, now);
    } else if (game.status === 'ENDED')
      throw new ConflictException({ code: 'LIVE_GAME_ENDED', message: 'This game has ended' });
    return this.hostState(courseId, gameId, now);
  }

  async openHostStream(courseId: string, gameId: string, res: Response): Promise<void> {
    const state = await this.hostState(courseId, gameId);
    this.hub.open(gameId, 'host', res, state);
  }

  // ------------------------------------------------------------------ players

  async join(user: AuthUser, pin: string, now = new Date()): Promise<{ gameId: string }> {
    const found = await this.prisma.liveGame.findFirst({
      where: { pin, status: { not: 'ENDED' } },
      select: { id: true },
    });
    if (!found) throw notFound();
    const game = await this.load(found.id, now);
    if (game.status === 'ENDED') throw notFound();
    const enrolled = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: game.courseId } },
      select: { userId: true },
    });
    if (!enrolled)
      throw new ForbiddenException({
        code: 'LIVE_GAME_NOT_ENROLLED',
        message: 'This game is for the students of its course',
      });
    const already = await this.prisma.liveGamePlayer.findUnique({
      where: { gameId_userId: { gameId: game.id, userId: user.id } },
      select: { userId: true },
    });
    if (!already) {
      const count = await this.prisma.liveGamePlayer.count({ where: { gameId: game.id } });
      if (count >= LIVE_GAME_MAX_PLAYERS)
        throw new ConflictException({ code: 'LIVE_GAME_FULL', message: 'This game is full' });
      await this.prisma.liveGamePlayer.upsert({
        where: { gameId_userId: { gameId: game.id, userId: user.id } },
        create: {
          gameId: game.id,
          userId: user.id,
          name: await playerName(this.prisma, user.id),
          joinedAt: now,
        },
        update: {},
      });
      this.schedulePublish(game.id);
    }
    return { gameId: game.id };
  }

  async playerState(
    user: AuthUser,
    gameId: string,
    now = new Date(),
  ): Promise<LiveGameStateDto & { me: LivePlayerDto }> {
    const game = await this.load(gameId, now);
    const me = await this.player(game, user.id);
    return { ...(await this.buildState(game, now)), me };
  }

  async openPlayerStream(user: AuthUser, gameId: string, res: Response): Promise<void> {
    const game = await this.load(gameId);
    await this.player(game, user.id);
    this.hub.open(gameId, 'player', res, await this.buildState(game, new Date()));
  }

  async answer(
    user: AuthUser,
    gameId: string,
    index: number,
    optionId: string,
    now = new Date(),
  ): Promise<LivePlayerDto> {
    const game = await this.load(gameId, now);
    const me = await this.prisma.liveGamePlayer.findUnique({
      where: { gameId_userId: { gameId, userId: user.id } },
    });
    if (!me) throw notFound();
    if (game.status !== 'QUESTION' || game.index !== index || !game.questionStartedAt) {
      throw new ConflictException({
        code: 'LIVE_GAME_CLOSED',
        message: 'Time’s up for this question',
      });
    }
    const limitMs = game.secondsPerQuestion * 1000;
    const ms = now.getTime() - game.questionStartedAt.getTime();
    if (ms > limitMs + ANSWER_GRACE_MS)
      throw new ConflictException({
        code: 'LIVE_GAME_CLOSED',
        message: 'Time’s up for this question',
      });
    const q = await this.prisma.quizQuestion.findUnique({
      where: { id: game.questionIds[index]! },
      include: questionWithOptions,
    });
    if (!q?.options.some((o) => o.id === optionId))
      throw new ConflictException({ code: 'LIVE_GAME_OPTION', message: 'Pick one of the options' });
    const correct = correctIds(q).includes(optionId);
    const points = answerPoints(correct, ms, limitMs, me.streak);
    try {
      await this.prisma.$transaction([
        this.prisma.liveGameAnswer.create({
          data: { gameId, userId: user.id, index, optionId, correct, points, ms, at: now },
        }),
        this.prisma.liveGamePlayer.update({
          where: { gameId_userId: { gameId, userId: user.id } },
          data: {
            score: { increment: points },
            streak: correct ? { increment: 1 } : 0,
            correct: { increment: correct ? 1 : 0 },
          },
        }),
      ]);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException({
          code: 'LIVE_GAME_ANSWERED',
          message: 'You already answered',
        });
      }
      throw err;
    }
    // Everyone answered: no need to wait for the clock.
    const [answered, players] = await Promise.all([
      this.prisma.liveGameAnswer.count({ where: { gameId, index } }),
      this.prisma.liveGamePlayer.count({ where: { gameId } }),
    ]);
    if (answered >= players) await this.reveal(gameId, index);
    else this.schedulePublish(gameId);
    return this.player(await this.load(gameId), user.id);
  }

  // ------------------------------------------------------------------ the game's steps

  private async ask(game: LiveGame, index: number, now: Date): Promise<void> {
    const moved = await this.prisma.liveGame.updateMany({
      where: { id: game.id, status: index === 0 ? 'LOBBY' : 'REVEAL', index: index - 1 },
      data: { status: 'QUESTION', index, questionStartedAt: now },
    });
    if (!moved.count) return;
    this.clearTimer(game.id);
    // Closes the question when its time is up (with the grace for slow networks).
    const t = setTimeout(
      () => {
        this.timers.delete(game.id);
        this.reveal(game.id, index).catch((err: unknown) =>
          this.logger.warn(`live game reveal failed: ${String(err)}`),
        );
      },
      game.secondsPerQuestion * 1000 + ANSWER_GRACE_MS,
    );
    t.unref();
    this.timers.set(game.id, t);
    await this.publish(game.id);
  }

  private async reveal(gameId: string, index: number): Promise<void> {
    const moved = await this.prisma.liveGame.updateMany({
      where: { id: gameId, status: 'QUESTION', index },
      data: { status: 'REVEAL' },
    });
    if (!moved.count) return;
    this.clearTimer(gameId);
    // No answer breaks the streak too.
    const answered = await this.prisma.liveGameAnswer.findMany({
      where: { gameId, index },
      select: { userId: true },
    });
    await this.prisma.liveGamePlayer.updateMany({
      where: { gameId, userId: { notIn: answered.map((a) => a.userId) } },
      data: { streak: 0 },
    });
    await this.publish(gameId);
  }

  private async end(gameId: string, now: Date): Promise<void> {
    const moved = await this.prisma.liveGame.updateMany({
      where: { id: gameId, status: { not: 'ENDED' } },
      data: { status: 'ENDED', endedAt: now },
    });
    if (!moved.count) return;
    this.clearTimer(gameId);
    const game = await this.prisma.liveGame.findUniqueOrThrow({ where: { id: gameId } });
    const players = await this.prisma.liveGamePlayer.findMany({
      where: { gameId },
      orderBy: [{ score: 'desc' }, { joinedAt: 'asc' }],
    });
    // Only a game that was played gives points (a lobby that never started gives none).
    if (game.index >= 0) {
      for (const [i, p] of players.entries()) {
        const rank = p.score > 0 ? i + 1 : null;
        await this.points
          .syncGame(
            p.userId,
            game.courseId,
            POINTS_SOURCES.LIVE_GAME,
            gameId,
            livePoints(p.correct, rank),
            now,
          )
          .catch((err: unknown) => this.logger.warn(`live game points failed: ${String(err)}`));
      }
    }
    await this.publish(gameId);
    setTimeout(() => this.hub.close(gameId), 5_000).unref();
  }

  // ------------------------------------------------------------------ state

  /** The game; a question whose time is up is closed first, and a game idle too long is ended. */
  private async load(gameId: string, now = new Date()): Promise<GameWithCourse> {
    const get = () =>
      this.prisma.liveGame.findUnique({
        where: { id: gameId },
        include: { course: { select: { slug: true, titleEn: true, titleAr: true } } },
      });
    let game = await get();
    if (!game) throw notFound();
    if (
      game.status === 'QUESTION' &&
      game.questionStartedAt &&
      now.getTime() >
        game.questionStartedAt.getTime() + game.secondsPerQuestion * 1000 + ANSWER_GRACE_MS
    ) {
      await this.reveal(game.id, game.index);
      game = (await get())!;
    }
    const lastMove = game.questionStartedAt ?? game.createdAt;
    if (
      game.status !== 'ENDED' &&
      now.getTime() - lastMove.getTime() > LIVE_GAME_IDLE_MIN * 60_000
    ) {
      await this.end(game.id, now);
      game = (await get())!;
    }
    return game;
  }

  private async player(game: LiveGame, userId: string): Promise<LivePlayerDto> {
    const me = await this.prisma.liveGamePlayer.findUnique({
      where: { gameId_userId: { gameId: game.id, userId } },
    });
    if (!me) throw notFound();
    const [ahead, ans] = await Promise.all([
      this.prisma.liveGamePlayer.count({ where: { gameId: game.id, score: { gt: me.score } } }),
      game.index >= 0
        ? this.prisma.liveGameAnswer.findUnique({
            where: { gameId_userId_index: { gameId: game.id, userId, index: game.index } },
          })
        : null,
    ]);
    // Whether it was right stays hidden until the question closes, as on the big screen.
    const open = game.status === 'QUESTION';
    return {
      name: me.name,
      score: me.score,
      rank: ahead + 1,
      streak: me.streak,
      correct: me.correct,
      answer: ans && {
        index: ans.index,
        optionId: ans.optionId,
        correct: open ? null : ans.correct,
        points: open ? null : ans.points,
      },
    };
  }

  private async buildState(game: GameWithCourse, now: Date): Promise<LiveGameStateDto> {
    const showQuestion = game.status === 'QUESTION' || game.status === 'REVEAL';
    const q = showQuestion
      ? await this.prisma.quizQuestion.findUnique({
          where: { id: game.questionIds[game.index]! },
          include: questionWithOptions,
        })
      : null;
    const [players, answered, top, counts] = await Promise.all([
      this.prisma.liveGamePlayer.count({ where: { gameId: game.id } }),
      showQuestion
        ? this.prisma.liveGameAnswer.count({ where: { gameId: game.id, index: game.index } })
        : 0,
      game.status === 'REVEAL' || game.status === 'ENDED'
        ? this.prisma.liveGamePlayer.findMany({
            where: { gameId: game.id },
            orderBy: [{ score: 'desc' }, { joinedAt: 'asc' }],
            take: BOARD_TOP,
            select: { name: true, score: true },
          })
        : [],
      game.status === 'REVEAL'
        ? this.prisma.liveGameAnswer.groupBy({
            by: ['optionId'],
            where: { gameId: game.id, index: game.index },
            _count: { _all: true },
          })
        : [],
    ]);
    return {
      id: game.id,
      pin: game.pin,
      course: game.course,
      status: game.status,
      index: game.index,
      total: game.questionIds.length,
      seconds: game.secondsPerQuestion,
      deadline:
        game.status === 'QUESTION' && game.questionStartedAt
          ? new Date(
              game.questionStartedAt.getTime() + game.secondsPerQuestion * 1000,
            ).toISOString()
          : null,
      serverNow: now.toISOString(),
      question: q ? questionDto(q, game.id) : null,
      reveal:
        game.status === 'REVEAL' && q
          ? {
              correctOptionIds: correctIds(q),
              counts: Object.fromEntries(counts.map((c) => [c.optionId, c._count._all])),
              explanationEn: q.explanationEn,
              explanationAr: q.explanationAr,
            }
          : null,
      players,
      answered,
      board: top.map((p, i) => ({ rank: i + 1, name: p.name, score: p.score })),
    };
  }

  private async buildHost(game: GameWithCourse, now: Date): Promise<LiveHostDto> {
    const [state, names, poolSize] = await Promise.all([
      this.buildState(game, now),
      this.prisma.liveGamePlayer.findMany({
        where: { gameId: game.id },
        orderBy: { joinedAt: 'desc' },
        take: 100,
        select: { name: true },
      }),
      this.poolSize(game.courseId),
    ]);
    return { ...state, names: names.map((n) => n.name), poolSize };
  }

  /** Builds the state once and pushes it to every open screen of the game. */
  private async publish(gameId: string): Promise<void> {
    const game = await this.prisma.liveGame.findUnique({
      where: { id: gameId },
      include: { course: { select: { slug: true, titleEn: true, titleAr: true } } },
    });
    if (!game) return;
    const now = new Date();
    const state = await this.buildState(game, now);
    const host = this.hub.hasHost(gameId) ? await this.buildHost(game, now) : state;
    this.hub.publish(gameId, state, host);
  }

  private schedulePublish(gameId: string): void {
    if (this.pending.has(gameId)) return;
    const t = setTimeout(() => {
      this.pending.delete(gameId);
      this.publish(gameId).catch((err: unknown) =>
        this.logger.warn(`live game publish failed: ${String(err)}`),
      );
    }, ANSWER_PUBLISH_MS);
    t.unref();
    this.pending.set(gameId, t);
  }

  private clearTimer(gameId: string): void {
    const t = this.timers.get(gameId);
    if (t) clearTimeout(t);
    this.timers.delete(gameId);
  }
}
