import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  answerPoints,
  isRightPick,
  boardName,
  cupPrizes,
  CUP_PRIZES,
  dayStreak,
  isCupDay,
  lastCupDay,
  nextCupDay,
  GAME_DAILY_POINTS_CAP,
  GAME_MIN_QUESTIONS,
  GAME_RULES,
  gameDayKey,
  pickQuestions,
  POINTS_SOURCES,
  SPEED_ROUNDS_PER_DAY,
  type GameAnswerResultDto,
  type GameBoardRowDto,
  type GameMode,
  type GameRoundDto,
  type GamesHomeDto,
} from '@academy/shared';
import { Prisma, type GameRound } from '@prisma/client';
import type { AuthUser } from '../common/decorators';
import { PointsService } from '../points/points.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  correctIds,
  courseForPlayer,
  poolIds,
  questionDto,
  questionWithOptions,
} from './game-pool';

interface StoredAnswer {
  questionId: string;
  optionId: string | null;
  /** Every option ticked (multiple select). */
  optionIds?: string[];
  correct: boolean;
  points: number;
  ms: number;
}

const BOARD_SIZE = 10;
const DAY_MS = 86_400_000;

/**
 * Solo quiz games: the speed round (10 questions, 20 s each, play as often as you like) and the
 * daily challenge (5 questions, the same for everyone in the course that Cairo day, once a
 * day). The server times every answer from when it sent the question and keeps the key until
 * the student answers. Course points: one per right answer, at most GAME_DAILY_POINTS_CAP a day.
 */
@Injectable()
export class GamesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly points: PointsService,
  ) {}

  async home(user: AuthUser, slug: string, now = new Date()): Promise<GamesHomeDto> {
    const { course, canPlay } = await courseForPlayer(this.prisma, user, slug);
    const today = gameDayKey(now);
    const [pool, todayRounds, dailyKeys, speedBest, dailyBoard, live, pointsToday] =
      await Promise.all([
        poolIds(this.prisma, course.id),
        this.roundsOfDay(user.id, course.id, now),
        this.prisma.gameRound.findMany({
          where: { userId: user.id, courseId: course.id, mode: 'DAILY', finishedAt: { not: null } },
          select: { dayKey: true },
          orderBy: { startedAt: 'desc' },
          take: 400,
        }),
        this.prisma.gameRound.groupBy({
          by: ['userId'],
          where: { courseId: course.id, mode: 'SPEED', finishedAt: { not: null } },
          _max: { score: true },
          orderBy: { _max: { score: 'desc' } },
          take: 50,
        }),
        this.prisma.gameRound.findMany({
          where: { courseId: course.id, mode: 'DAILY', dayKey: today, finishedAt: { not: null } },
          orderBy: [{ score: 'desc' }, { finishedAt: 'asc' }],
          take: 50,
          select: { userId: true, score: true },
        }),
        this.prisma.liveGame.findFirst({
          where: { courseId: course.id, status: { not: 'ENDED' } },
          orderBy: { createdAt: 'desc' },
          select: { pin: true, status: true },
        }),
        this.prisma.pointsEntry.findMany({
          where: {
            userId: user.id,
            sourceType: POINTS_SOURCES.GAME_DAY,
            sourceId: `${course.id}:${today}`,
            voidedAt: null,
          },
          select: { points: true },
        }),
      ]);
    const daily = todayRounds.find((r) => r.mode === 'DAILY') ?? null;
    const cupOpen = isCupDay(today);
    const lastCup = lastCupDay(today);
    const [cupRound, cupBoard, lastCupBoard] = await Promise.all([
      cupOpen
        ? this.prisma.gameRound.findUnique({
            where: { userId_courseId_mode_dayKey: { userId: user.id, courseId: course.id, mode: 'CUP', dayKey: today } },
          })
        : null,
      cupOpen ? this.cupBoard(course.id, today) : [],
      this.cupBoard(course.id, lastCup),
    ]);
    const mySpeed = await this.prisma.gameRound.aggregate({
      where: { userId: user.id, courseId: course.id, mode: 'SPEED', finishedAt: { not: null } },
      _max: { score: true },
    });
    const names = await this.names(course.id, [
      ...speedBest.map((r) => r.userId),
      ...dailyBoard.map((r) => r.userId),
      ...cupBoard.map((r) => r.userId),
      ...lastCupBoard.slice(0, 3).map((r) => r.userId),
    ]);
    return {
      course: { slug: course.slug, titleEn: course.titleEn, titleAr: course.titleAr },
      poolSize: pool.length,
      enabled: pool.length >= GAME_MIN_QUESTIONS,
      canPlay,
      speed: {
        ...GAME_RULES.SPEED,
        best: mySpeed._max.score ?? null,
        roundsToday: todayRounds.filter((r) => r.mode === 'SPEED').length,
        board: this.board(
          speedBest.map((r) => ({ userId: r.userId, score: r._max.score ?? 0 })),
          names,
          user.id,
        ),
      },
      daily: {
        ...GAME_RULES.DAILY,
        dayKey: today,
        round: daily && {
          id: daily.id,
          finished: Boolean(daily.finishedAt),
          score: daily.score,
          correctCount: daily.correctCount,
        },
        streak: dayStreak(dailyKeys.map((k) => k.dayKey!).filter(Boolean), today),
        board: this.board(dailyBoard, names, user.id),
      },
      cup: {
        ...GAME_RULES.CUP,
        open: cupOpen,
        dayKey: nextCupDay(today),
        prizes: [...CUP_PRIZES],
        round: cupRound && {
          id: cupRound.id,
          finished: Boolean(cupRound.finishedAt),
          score: cupRound.score,
          correctCount: cupRound.correctCount,
        },
        board: this.board(cupBoard, names, user.id),
        last: lastCupBoard.length
          ? { dayKey: lastCup, board: this.board(lastCupBoard, names, user.id).filter((r) => r.rank <= 3 || r.me) }
          : null,
      },
      pointsToday: pointsToday.reduce((s, e) => s + e.points, 0),
      pointsCap: GAME_DAILY_POINTS_CAP,
      liveGame: live,
    };
  }

  /** Starts a speed round, or opens today's daily challenge (the same round again if it was started). */
  async start(
    user: AuthUser,
    slug: string,
    mode: GameMode,
    now = new Date(),
  ): Promise<GameRoundDto> {
    const { course, canPlay } = await courseForPlayer(this.prisma, user, slug);
    if (!canPlay)
      throw new ForbiddenException({
        code: 'NOT_ENROLLED',
        message: 'Only enrolled students can play',
      });
    const pool = await poolIds(this.prisma, course.id);
    if (pool.length < GAME_MIN_QUESTIONS)
      throw new ConflictException({
        code: 'GAMES_NOT_READY',
        message: 'This course has no game questions yet',
      });
    const rules = GAME_RULES[mode];
    let round: GameRound;
    if (mode === 'DAILY' || mode === 'CUP') {
      const dayKey = gameDayKey(now);
      if (mode === 'CUP' && !isCupDay(dayKey))
        throw new ConflictException({ code: 'GAMES_CUP_CLOSED', message: 'The Friday Cup opens on Friday' });
      const existing = await this.prisma.gameRound.findUnique({
        where: {
          userId_courseId_mode_dayKey: { userId: user.id, courseId: course.id, mode, dayKey },
        },
      });
      if (existing) return this.dto(existing, now);
      try {
        round = await this.prisma.gameRound.create({
          data: {
            userId: user.id,
            courseId: course.id,
            mode,
            dayKey,
            // Everyone in the course gets the same questions that day (the Cup draws its own set).
            questionIds: pickQuestions(pool, rules.questions, mode === 'CUP' ? `${course.id}:cup:${dayKey}` : `${course.id}:${dayKey}`),
            startedAt: now,
          },
        });
      } catch (err) {
        // Two tabs opened it at once: the other one won, use it.
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'))
          throw err;
        return this.dto(
          await this.prisma.gameRound.findUniqueOrThrow({
            where: {
              userId_courseId_mode_dayKey: { userId: user.id, courseId: course.id, mode, dayKey },
            },
          }),
          now,
        );
      }
    } else {
      const today = (await this.roundsOfDay(user.id, course.id, now)).filter(
        (r) => r.mode === 'SPEED',
      );
      if (today.length >= SPEED_ROUNDS_PER_DAY)
        throw new ConflictException({
          code: 'GAMES_DAILY_LIMIT',
          message: 'That’s enough speed rounds for today',
        });
      round = await this.prisma.gameRound.create({
        data: {
          userId: user.id,
          courseId: course.id,
          mode,
          questionIds: pickQuestions(pool, rules.questions),
          startedAt: now,
        },
      });
    }
    return this.dto(round, now);
  }

  /** The round and its current question; the question's clock starts the first time it is sent. */
  async get(user: AuthUser, roundId: string, now = new Date()): Promise<GameRoundDto> {
    const round = await this.own(user, roundId);
    return this.dto(round, now);
  }

  async answer(
    user: AuthUser,
    roundId: string,
    picked: string[],
    now = new Date(),
  ): Promise<GameAnswerResultDto> {
    const round = await this.own(user, roundId);
    if (round.finishedAt || round.index >= round.questionIds.length)
      throw new ConflictException({ code: 'GAME_FINISHED', message: 'This round is over' });
    if (!round.shownAt)
      throw new ConflictException({ code: 'GAME_NO_QUESTION', message: 'Open the question first' });
    const q = await this.prisma.quizQuestion.findUnique({
      where: { id: round.questionIds[round.index]! },
      include: questionWithOptions,
    });
    const right = q ? correctIds(q) : [];
    const limitMs = GAME_RULES[round.mode].seconds * 1000;
    const ms = now.getTime() - round.shownAt.getTime();
    // Options that aren't this question's (or "time's up", sent as "none") don't count.
    const chosen = picked.filter((id) => q?.options.some((o) => o.id === id));
    const correct =
      chosen.length > 0 &&
      (q?.kind === 'MULTIPLE' ? isRightPick(chosen, right) : chosen.length === 1 && right.includes(chosen[0]!));
    const late = ms > limitMs + 1_500;
    const points = answerPoints(correct, ms, limitMs, round.streak);
    const streak = points > 0 ? round.streak + 1 : 0;
    const index = round.index + 1;
    const finished = index >= round.questionIds.length;
    const answers = [
      ...((round.answers as unknown as StoredAnswer[]) ?? []),
      {
        questionId: round.questionIds[round.index]!,
        optionId: chosen[0] ?? null,
        optionIds: chosen,
        correct: points > 0,
        points,
        ms,
      },
    ];
    // Moves on only from the question it answered: a double click can't score twice.
    const moved = await this.prisma.gameRound.updateMany({
      where: { id: round.id, index: round.index, finishedAt: null },
      data: {
        index,
        shownAt: null,
        score: { increment: points },
        streak,
        bestStreak: Math.max(round.bestStreak, streak),
        correctCount: { increment: points > 0 ? 1 : 0 },
        answers: answers as unknown as Prisma.InputJsonValue,
        finishedAt: finished ? now : null,
      },
    });
    if (!moved.count)
      throw new ConflictException({
        code: 'GAME_ALREADY_ANSWERED',
        message: 'You already answered this question',
      });
    const pointsEarned = finished ? await this.syncDayPoints(user.id, round.courseId, now) : null;
    return {
      correct: points > 0,
      late: correct && late,
      points,
      correctOptionIds: right,
      explanationEn: q?.explanationEn ?? null,
      explanationAr: q?.explanationAr ?? null,
      score: round.score + points,
      streak,
      finished,
      pointsEarned,
    };
  }

  // ------------------------------------------------------------------ helpers

  private async own(user: AuthUser, roundId: string): Promise<GameRound> {
    const round = await this.prisma.gameRound.findUnique({ where: { id: roundId } });
    if (!round || round.userId !== user.id) throw new NotFoundException('Round not found');
    return round;
  }

  private async dto(round: GameRound, now: Date): Promise<GameRoundDto> {
    const rules = GAME_RULES[round.mode];
    const total = round.questionIds.length;
    const finished = Boolean(round.finishedAt) || round.index >= total;
    let question = null;
    let msLeft: number | null = null;
    if (!finished) {
      let shownAt = round.shownAt;
      if (!shownAt) {
        shownAt = now;
        await this.prisma.gameRound.updateMany({
          where: { id: round.id, index: round.index, shownAt: null },
          data: { shownAt },
        });
      }
      const q = await this.prisma.quizQuestion.findUnique({
        where: { id: round.questionIds[round.index]! },
        include: questionWithOptions,
      });
      // A question deleted mid-round shows as an empty one the student can only skip.
      question = q
        ? questionDto(q, round.id)
        : { promptEn: '—', promptAr: '—', kind: 'SINGLE' as const, options: [] };
      msLeft = Math.max(0, rules.seconds * 1000 - (now.getTime() - shownAt.getTime()));
    }
    return {
      id: round.id,
      mode: round.mode,
      index: Math.min(round.index, total),
      total,
      seconds: rules.seconds,
      score: round.score,
      streak: round.streak,
      bestStreak: round.bestStreak,
      correctCount: round.correctCount,
      finished,
      question,
      msLeft,
    };
  }

  /** A Friday Cup's finished rounds, best first (ties: who finished first). */
  private cupBoard(courseId: string, dayKey: string) {
    return this.prisma.gameRound.findMany({
      where: { courseId, mode: 'CUP', dayKey, finishedAt: { not: null } },
      orderBy: [{ score: 'desc' }, { finishedAt: 'asc' }],
      take: 50,
      select: { userId: true, score: true },
    });
  }

  /**
   * Friday Cup prizes (CUP_PRIZES course points for places 1–3, ties share) once the Friday is
   * over. Idempotent: each prize is the student's total for that Cup, so running again adds
   * nothing. Cups of the last two weeks are checked, so a missed run catches up.
   */
  async awardCups(now = new Date()): Promise<number> {
    const today = gameDayKey(now);
    const days = [lastCupDay(today)];
    days.push(lastCupDay(days[0]!));
    let added = 0;
    for (const dayKey of days) {
      const courses = await this.prisma.gameRound.findMany({
        where: { mode: 'CUP', dayKey, finishedAt: { not: null } },
        distinct: ['courseId'],
        select: { courseId: true },
      });
      for (const { courseId } of courses) {
        const rows = await this.prisma.gameRound.findMany({
          where: { courseId, mode: 'CUP', dayKey, finishedAt: { not: null } },
          orderBy: [{ score: 'desc' }, { finishedAt: 'asc' }],
          take: 20,
          select: { userId: true, score: true },
        });
        for (const p of cupPrizes(rows))
          added += await this.points.syncGame(p.userId, courseId, POINTS_SOURCES.GAME_CUP, `${courseId}:${dayKey}`, p.points, now);
      }
    }
    return added;
  }

  /** This student's rounds in the course started on the Cairo day of `now`. */
  private async roundsOfDay(userId: string, courseId: string, now: Date) {
    const today = gameDayKey(now);
    const recent = await this.prisma.gameRound.findMany({
      where: { userId, courseId, startedAt: { gte: new Date(now.getTime() - 1.5 * DAY_MS) } },
      select: {
        id: true,
        mode: true,
        startedAt: true,
        finishedAt: true,
        score: true,
        correctCount: true,
      },
    });
    return recent.filter((r) => gameDayKey(r.startedAt) === today);
  }

  /** Today's game points = right answers in today's solo rounds, capped. Returns what this call added. */
  private async syncDayPoints(userId: string, courseId: string, now: Date): Promise<number> {
    const rounds = await this.roundsOfDay(userId, courseId, now);
    const right = rounds.filter((r) => r.finishedAt).reduce((s, r) => s + r.correctCount, 0);
    return this.points.syncGame(
      userId,
      courseId,
      POINTS_SOURCES.GAME_DAY,
      `${courseId}:${gameDayKey(now)}`,
      Math.min(GAME_DAILY_POINTS_CAP, right),
      now,
    );
  }

  /** Board names: first name + last initial for students who chose to be on the course leaderboard, "Student" for the rest. */
  private async names(courseId: string, userIds: string[]): Promise<Map<string, string>> {
    const ids = [...new Set(userIds)];
    if (!ids.length) return new Map();
    const shown = await this.prisma.leaderboardOptIn.findMany({
      where: { courseId, optedIn: true, userId: { in: ids } },
      select: {
        userId: true,
        user: { select: { profile: { select: { fullNameEn: true, fullNameAr: true } } } },
      },
    });
    return new Map(
      shown.map((s) => [
        s.userId,
        boardName(s.user.profile?.fullNameEn || s.user.profile?.fullNameAr),
      ]),
    );
  }

  private board(
    rows: { userId: string; score: number }[],
    names: Map<string, string>,
    me: string,
  ): GameBoardRowDto[] {
    const out: GameBoardRowDto[] = [];
    let rank = 0;
    let last: number | null = null;
    rows.forEach((r, i) => {
      if (r.score !== last) rank = i + 1;
      last = r.score;
      if (i < BOARD_SIZE || r.userId === me)
        out.push({ rank, name: names.get(r.userId) ?? '', score: r.score, me: r.userId === me });
    });
    return out;
  }
}
