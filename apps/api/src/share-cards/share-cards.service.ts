import { randomBytes } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  hasPassed,
  percentOf,
  SHARE_ID,
  type ShareCardCreateInput,
  type ShareCardDto,
} from '@academy/shared';
import { Prisma, type ShareCard } from '@prisma/client';
import type { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

type Snapshot = Omit<
  Prisma.ShareCardUncheckedCreateInput,
  'id' | 'userId' | 'kind' | 'sourceId' | 'name'
>;

const notFound = () => new NotFoundException({ code: 'SHARE_NOT_FOUND', message: 'Not found' });
const notShareable = () =>
  new ConflictException({ code: 'SHARE_NOT_READY', message: 'This result can’t be shared yet' });

/**
 * Share cards: the student presses "Share" on a passed quiz or a finished game, and gets a
 * public page (and social picture) with a frozen snapshot of that one result. Only their own
 * results; the same result always gives the same card (sharing again re-opens a stopped one).
 */
@Injectable()
export class ShareCardsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthUser, input: ShareCardCreateInput): Promise<ShareCardDto> {
    const snap = await this.snapshot(user, input);
    const name = await this.displayName(user.id);
    const existing = await this.prisma.shareCard.findUnique({
      where: {
        userId_kind_sourceId: { userId: user.id, kind: input.kind, sourceId: input.sourceId },
      },
    });
    const card = existing
      ? await this.prisma.shareCard.update({
          where: { id: existing.id },
          data: { ...snap, name, revokedAt: null },
        })
      : await this.prisma.shareCard.create({
          data: {
            id: randomBytes(12).toString('base64url'),
            userId: user.id,
            kind: input.kind,
            sourceId: input.sourceId,
            name,
            ...snap,
          },
        });
    return this.view(card.id);
  }

  async view(id: string): Promise<ShareCardDto> {
    if (!SHARE_ID.test(id)) throw notFound();
    const card = await this.prisma.shareCard.findUnique({
      where: { id },
      include: { course: { select: { slug: true } } },
    });
    if (!card || card.revokedAt) throw notFound();
    return toDto(card, card.course?.slug ?? null);
  }

  async revoke(user: AuthUser, id: string): Promise<void> {
    await this.prisma.shareCard.updateMany({
      where: { id, userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ------------------------------------------------------------------ snapshots

  private async snapshot(user: AuthUser, input: ShareCardCreateInput): Promise<Snapshot> {
    if (input.kind === 'QUIZ') {
      const s = await this.prisma.submission.findUnique({
        where: { id: input.sourceId },
        include: { assessment: { include: { course: true } } },
      });
      if (!s || s.userId !== user.id) throw notFound();
      const a = s.assessment;
      // Only a passed, graded quiz: a share is a brag, and the score must be final.
      if (a.type !== 'QUIZ' || !s.submittedAt || s.score === null) throw notShareable();
      if (!hasPassed(s.score, s.maxScore, a.passPercent)) throw notShareable();
      return {
        courseId: a.courseId,
        courseTitleEn: a.course.titleEn,
        courseTitleAr: a.course.titleAr,
        titleEn: a.titleEn,
        titleAr: a.titleAr,
        score: Math.round(percentOf(s.score, s.maxScore) ?? 0),
      };
    }
    if (input.kind === 'LIVE') {
      const p = await this.prisma.liveGamePlayer.findUnique({
        where: { gameId_userId: { gameId: input.sourceId, userId: user.id } },
        include: { game: { include: { course: true } } },
      });
      if (!p) throw notFound();
      if (p.game.status !== 'ENDED') throw notShareable();
      const [ahead, players] = await Promise.all([
        this.prisma.liveGamePlayer.count({ where: { gameId: p.gameId, score: { gt: p.score } } }),
        this.prisma.liveGamePlayer.count({ where: { gameId: p.gameId } }),
      ]);
      return {
        courseId: p.game.courseId,
        courseTitleEn: p.game.course.titleEn,
        courseTitleAr: p.game.course.titleAr,
        score: p.score,
        right: p.correct,
        total: p.game.index + 1,
        rank: ahead + 1,
        players,
      };
    }
    const r = await this.prisma.gameRound.findUnique({
      where: { id: input.sourceId },
      include: { course: true },
    });
    if (!r || r.userId !== user.id) throw notFound();
    if (r.mode !== input.kind || !r.finishedAt) throw notShareable();
    return {
      courseId: r.courseId,
      courseTitleEn: r.course.titleEn,
      courseTitleAr: r.course.titleAr,
      score: r.score,
      right: r.correctCount,
      total: r.questionIds.length,
    };
  }

  /** The full name the student gave (English first), else their first name. */
  private async displayName(userId: string): Promise<string> {
    const p = await this.prisma.profile.findUnique({
      where: { userId },
      select: { fullNameEn: true, fullNameAr: true },
    });
    return (p?.fullNameEn || p?.fullNameAr || '').trim().slice(0, 80) || 'A student';
  }
}

function toDto(c: ShareCard, slug: string | null): ShareCardDto {
  return {
    id: c.id,
    kind: c.kind,
    name: c.name,
    course: { slug, titleEn: c.courseTitleEn, titleAr: c.courseTitleAr },
    titleEn: c.titleEn,
    titleAr: c.titleAr,
    score: c.score,
    right: c.right,
    total: c.total,
    rank: c.rank,
    players: c.players,
    createdAt: c.createdAt.toISOString(),
  };
}
