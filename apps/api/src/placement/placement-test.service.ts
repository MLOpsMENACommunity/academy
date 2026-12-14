import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  INTEGRITY_DEDUPE_SEC,
  PLACEMENT_DOMAIN_INFO,
  PLACEMENT_DOMAINS,
  PLACEMENT_LEVELS,
  PLACEMENT_TEST_LENGTH,
  placementCalibration,
  placementConfidenceMatrix,
  placementDeadline,
  placementLevel,
  placementNextLevel,
  placementPickLevel,
  placementRetakeAt,
  placementScore,
  placementStartLevel,
  placementSubtopics,
  type MyRoadmapDto,
  type PlacementAnswerInput,
  type PlacementDomainResult,
  type PlacementAttemptDto,
  type PlacementConfidence,
  type PlacementDomain,
  type PlacementHomeDto,
  type PlacementIntegrityKind,
  type PlacementOption,
  type PlacementQuestionLevel,
  type PlacementResultDto,
  type PlacementResultLevel,
  type PlacementStepDto,
} from '@academy/shared';
import { Prisma, type PlacementAttempt, type QuizQuestionKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PlacementBankService } from './placement-bank.service';

/** One asked question, copied from the bank when it was drawn. The last one may be unanswered. */
interface Item {
  questionId: string;
  level: PlacementQuestionLevel;
  subtopic: string | null;
  kind: QuizQuestionKind;
  promptEn: string;
  explanationEn: string | null;
  options: PlacementOption[];
  /** Option indexes, once answered. */
  chosen?: number[];
  correct?: boolean;
  confidence?: PlacementConfidence;
}

const items = (a: PlacementAttempt): Item[] => (a.items as unknown as Item[]) ?? [];
const answeredItems = (list: Item[]): (Item & { chosen: number[]; correct: boolean; confidence: PlacementConfidence })[] =>
  list.filter((i): i is Item & { chosen: number[]; correct: boolean; confidence: PlacementConfidence } => i.correct !== undefined);

function isDomain(value: string): value is PlacementDomain {
  return (PLACEMENT_DOMAINS as readonly string[]).includes(value);
}

/** The placement test as students take it (FEATURES.md 6.1): one question at a time, adaptive. */
@Injectable()
export class PlacementTestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bank: PlacementBankService,
  ) {}

  /** Every domain: can it be taken, my latest result, an unfinished attempt, when I can retake. */
  async home(userId: string, now = new Date()): Promise<PlacementHomeDto> {
    await this.closeExpired(userId, now);
    const [overview, attempts] = await Promise.all([
      this.bank.overview(),
      this.prisma.placementAttempt.findMany({
        where: { userId },
        orderBy: { startedAt: 'desc' },
        select: { id: true, domain: true, finishedAt: true, resultLevel: true, score: true },
      }),
    ]);
    return {
      domains: overview.domains.map(({ domain, ready }) => {
        const open = attempts.find((a) => a.domain === domain && !a.finishedAt);
        const last = attempts.find((a) => a.domain === domain && a.finishedAt);
        const retake = last?.finishedAt ? placementRetakeAt(last.finishedAt) : null;
        return {
          domain,
          ready,
          inProgressId: open?.id ?? null,
          last: last?.finishedAt
            ? { attemptId: last.id, level: (last.resultLevel ?? 0) as PlacementResultLevel, score: last.score ?? 0, finishedAt: last.finishedAt.toISOString() }
            : null,
          retakeAt: retake && retake > now ? retake.toISOString() : null,
        };
      }),
    };
  }

  /** My latest finished result per domain and my weekly hours: what /my-roadmap is built from. */
  async roadmap(userId: string, now = new Date()): Promise<MyRoadmapDto> {
    await this.closeExpired(userId, now);
    const [attempts, profile, overview] = await Promise.all([
      // The newest finished attempt per domain only.
      this.prisma.placementAttempt.findMany({
        where: { userId, finishedAt: { not: null } },
        orderBy: [{ domain: 'asc' }, { finishedAt: 'desc' }],
        distinct: ['domain'],
      }),
      this.prisma.profile.findUnique({ where: { userId }, select: { weeklyHours: true } }),
      this.bank.overview(),
    ]);
    const results: PlacementDomainResult[] = [];
    for (const a of attempts) {
      if (!isDomain(a.domain) || results.some((r) => r.domain === a.domain)) continue;
      results.push({
        domain: a.domain,
        attemptId: a.id,
        level: (a.resultLevel ?? 0) as PlacementResultLevel,
        subtopics: placementSubtopics(answeredItems(items(a))),
        finishedAt: a.finishedAt!.toISOString(),
      });
    }
    return { results, weeklyHours: profile?.weeklyHours ?? null, ready: overview.domains.filter((d) => d.ready).map((d) => d.domain) };
  }

  /** Start a domain, or carry on with my unfinished attempt there. */
  async start(userId: string, domain: string, now = new Date()): Promise<PlacementAttemptDto> {
    if (!isDomain(domain)) throw new NotFoundException({ code: 'NOT_READY', message: 'Unknown domain' });
    await this.closeExpired(userId, now);
    const open = await this.prisma.placementAttempt.findFirst({ where: { userId, domain, finishedAt: null } });
    if (open) return this.view(open, now);

    const last = await this.prisma.placementAttempt.findFirst({
      where: { userId, domain, finishedAt: { not: null } },
      orderBy: { finishedAt: 'desc' },
      select: { finishedAt: true },
    });
    if (last?.finishedAt && placementRetakeAt(last.finishedAt) > now) {
      throw new ConflictException({
        code: 'RETAKE_LATER',
        message: 'You can take this domain again later',
        retakeAt: placementRetakeAt(last.finishedAt).toISOString(),
      });
    }
    const coverage = (await this.bank.overview()).domains.find((d) => d.domain === domain);
    if (!coverage?.ready) throw new ConflictException({ code: 'NOT_READY', message: 'This domain is not open yet' });

    const rating = await this.prisma.skillRating.findFirst({
      where: { profile: { userId }, skill: PLACEMENT_DOMAIN_INFO[domain].skill },
      select: { level: true },
    });
    const selfRating = rating && rating.level >= 1 && rating.level <= 5 ? rating.level : null;
    const startLevel = placementStartLevel(selfRating);
    const first = await this.draw(domain, startLevel, []);
    if (!first) throw new ConflictException({ code: 'NOT_READY', message: 'This domain is not open yet' });
    try {
      const created = await this.prisma.placementAttempt.create({
        data: { userId, domain, openKey: `${userId}:${domain}`, startLevel, selfRating, items: [first] as unknown as Prisma.InputJsonValue, startedAt: now },
      });
      return this.view(created, now);
    } catch (err) {
      // Two quick clicks on Start: the other request opened it (one unfinished attempt per domain).
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const other = await this.prisma.placementAttempt.findFirst({ where: { userId, domain, finishedAt: null } });
        if (other) return this.view(other, now);
      }
      throw err;
    }
  }

  async get(userId: string, id: string, now = new Date()): Promise<PlacementAttemptDto> {
    const attempt = await this.own(userId, id);
    if (!attempt.finishedAt && now > placementDeadline(attempt.startedAt)) return this.view(await this.expire(attempt), now);
    return this.view(attempt, now);
  }

  /** Answer the current question; returns the next one, or the result after the last. */
  async answer(userId: string, id: string, input: PlacementAnswerInput, now = new Date()): Promise<PlacementAttemptDto> {
    const attempt = await this.own(userId, id);
    if (attempt.finishedAt) throw new ConflictException({ code: 'FINISHED', message: 'This test is already finished' });
    if (now > placementDeadline(attempt.startedAt)) return this.view(await this.expire(attempt), now);
    if (input.index !== attempt.answered) throw new ConflictException({ code: 'STALE', message: 'This question was already answered' });

    const list = items(attempt);
    const current = list[attempt.answered];
    if (!current || current.correct !== undefined) throw new ConflictException({ code: 'STALE', message: 'This question was already answered' });
    const chosen = input.chosen.map(Number).sort((a, b) => a - b);
    if (chosen.some((c) => c >= current.options.length) || (current.kind !== 'MULTIPLE' && chosen.length !== 1)) {
      throw new BadRequestException({ code: 'BAD_OPTION', message: 'Choose one of the options' });
    }
    const right = current.options.flatMap((o, i) => (o.correct ? [i] : []));
    const correct = right.length > 0 && right.length === chosen.length && right.every((r, i) => r === chosen[i]);
    const updated: Item[] = [...list];
    updated[attempt.answered] = { ...current, chosen, correct, confidence: input.confidence };
    const answered = attempt.answered + 1;

    let next: Item | null = null;
    if (answered < PLACEMENT_TEST_LENGTH) {
      const done = answeredItems(updated);
      const target = placementNextLevel(attempt.startLevel as PlacementQuestionLevel, done);
      next = await this.draw(attempt.domain as PlacementDomain, target, updated.map((i) => i.questionId));
    }
    if (next) updated.push(next);

    const finished = next ? null : this.outcome(updated);
    const { count } = await this.prisma.placementAttempt.updateMany({
      where: { id, answered: attempt.answered, finishedAt: null },
      data: {
        items: updated as unknown as Prisma.InputJsonValue,
        answered,
        ...(finished && { finishedAt: now, openKey: null, resultLevel: finished.level, score: finished.score }),
      },
    });
    if (count === 0) throw new ConflictException({ code: 'STALE', message: 'This question was already answered' });
    return this.view(await this.prisma.placementAttempt.findUniqueOrThrow({ where: { id } }), now);
  }

  /** Record an integrity signal on a running attempt (the same kind within a few seconds counts once). */
  async integrity(userId: string, id: string, kind: PlacementIntegrityKind, now = new Date()): Promise<void> {
    await this.own(userId, id);
    const since = new Date(now.getTime() - INTEGRITY_DEDUPE_SEC * 1000);
    // One conditional update per kind: atomic, so signals sent at the same moment are all counted.
    const [count, at] = kind === 'PAGE_LEFT_QUESTION' ? (['pageLeftCount', 'pageLeftAt'] as const) : (['copyCount', 'copyAt'] as const);
    await this.prisma.placementAttempt.updateMany({
      where: { id, finishedAt: null, OR: [{ [at]: null }, { [at]: { lt: since } }] },
      data: { [count]: { increment: 1 }, [at]: now },
    });
  }

  // ---------------------------------------------------------------- internals

  private async own(userId: string, id: string): Promise<PlacementAttempt> {
    const attempt = await this.prisma.placementAttempt.findUnique({ where: { id } });
    // Someone else's attempt looks the same as a missing one.
    if (!attempt || attempt.userId !== userId) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Attempt not found' });
    return attempt;
  }

  /** Close my unfinished attempts that ran past the time limit. */
  private async closeExpired(userId: string, now: Date): Promise<void> {
    const open = await this.prisma.placementAttempt.findMany({ where: { userId, finishedAt: null } });
    for (const a of open) if (now > placementDeadline(a.startedAt)) await this.expire(a).catch(() => undefined);
  }

  /**
   * Past the time limit: finish with the answers given (an unanswered last question is dropped),
   * ending at the deadline. With no answer at all it is deleted instead (opened and left: no
   * result, and no 30-day wait), and the caller gets EXPIRED.
   */
  private async expire(attempt: PlacementAttempt): Promise<PlacementAttempt> {
    const kept = answeredItems(items(attempt));
    if (!kept.length) {
      await this.prisma.placementAttempt.deleteMany({ where: { id: attempt.id, finishedAt: null } });
      throw new NotFoundException({ code: 'EXPIRED', message: 'This test ran out of time before any answer' });
    }
    const { level, score } = this.outcome(kept);
    await this.prisma.placementAttempt.updateMany({
      where: { id: attempt.id, finishedAt: null },
      data: {
        items: kept as unknown as Prisma.InputJsonValue,
        finishedAt: placementDeadline(attempt.startedAt),
        openKey: null,
        resultLevel: level,
        score,
        timedOut: true,
      },
    });
    return this.prisma.placementAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
  }

  private outcome(list: Item[]): { level: PlacementResultLevel; score: number } {
    const done = answeredItems(list);
    return { level: placementLevel(done), score: placementScore(done) };
  }

  /** A random active question not asked yet, from the target level or the nearest one with any left. */
  private async draw(domain: PlacementDomain, target: PlacementQuestionLevel, used: string[]): Promise<Item | null> {
    const rows = await this.prisma.placementQuestion.groupBy({
      by: ['level'],
      where: { domain, active: true, id: { notIn: used } },
      _count: { _all: true },
    });
    const unused = Object.fromEntries(PLACEMENT_LEVELS.map((l) => [l, rows.find((r) => r.level === l)?._count._all ?? 0])) as Record<
      PlacementQuestionLevel,
      number
    >;
    const level = placementPickLevel(target, unused);
    if (!level) return null;
    const q = await this.prisma.placementQuestion.findFirst({
      where: { domain, level, active: true, id: { notIn: used } },
      skip: Math.floor(Math.random() * unused[level]),
      orderBy: { id: 'asc' },
    });
    if (!q) return null;
    return {
      questionId: q.id,
      level: q.level as PlacementQuestionLevel,
      subtopic: q.subtopic,
      kind: q.kind,
      promptEn: q.promptEn,
      explanationEn: q.explanationEn,
      options: (q.options as unknown as PlacementOption[]).map((o) => ({ labelEn: o.labelEn, correct: o.correct })),
    };
  }

  private view(a: PlacementAttempt, now: Date): PlacementAttemptDto {
    const domain = a.domain as PlacementDomain;
    const list = items(a);
    if (!a.finishedAt) {
      const current = list[a.answered];
      if (!current) throw new ConflictException({ code: 'STALE', message: 'Reload the page' });
      const step: PlacementStepDto = {
        attemptId: a.id,
        domain,
        index: a.answered,
        total: PLACEMENT_TEST_LENGTH,
        deadline: placementDeadline(a.startedAt).toISOString(),
        serverNow: now.toISOString(),
        question: {
          kind: current.kind,
          promptEn: current.promptEn,
          options: current.options.map((o, i) => ({ id: String(i), labelEn: o.labelEn })),
        },
      };
      return { status: 'IN_PROGRESS', step };
    }
    const done = answeredItems(list);
    const level = (a.resultLevel ?? 0) as PlacementResultLevel;
    const result: PlacementResultDto = {
      attemptId: a.id,
      domain,
      level,
      score: a.score ?? 0,
      answered: done.length,
      selfRating: a.selfRating,
      calibration: placementCalibration(a.selfRating, level),
      subtopics: placementSubtopics(done),
      matrix: placementConfidenceMatrix(done),
      review: done.map((i) => ({
        level: i.level,
        subtopic: i.subtopic,
        kind: i.kind,
        promptEn: i.promptEn,
        explanationEn: i.explanationEn,
        options: i.options.map((o, n) => ({ id: String(n), labelEn: o.labelEn, correct: o.correct })),
        chosen: i.chosen.map(String),
        correct: i.correct,
        confidence: i.confidence,
      })),
      integrity: {
        ...(a.pageLeftCount > 0 && { PAGE_LEFT_QUESTION: a.pageLeftCount }),
        ...(a.copyCount > 0 && { COPY_QUESTION: a.copyCount }),
      },
      timedOut: a.timedOut,
      startedAt: a.startedAt.toISOString(),
      finishedAt: a.finishedAt.toISOString(),
      retakeAt: placementRetakeAt(a.finishedAt).toISOString(),
    };
    return { status: 'DONE', result };
  }
}
