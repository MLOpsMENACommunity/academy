import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ACADEMY_BOARD_SIZE,
  boardName,
  cairoMonthRange,
  rankStandings,
  type AcademyBoardDto,
  type AcademyBoardQuery,
  type Standing,
} from '@academy/shared';
import type { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

/**
 * The academy-wide leaderboard: every (not removed) points entry from every course, per
 * student. Names only students who turned "Show me on the academy leaderboard" on; that is
 * separate from each course board's opt-in, which only covers classmates. The requester
 * always sees, privately, their own points and where they stand (or would stand).
 */
@Injectable()
export class AcademyBoardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  private async ensureOpen(): Promise<void> {
    const { academyBoard } = await this.settings.get();
    if (!academyBoard) throw new NotFoundException({ code: 'ACADEMY_BOARD_OFF', message: 'The academy leaderboard is turned off' });
  }

  /** Points per (not deleted) student across all courses, with how many courses they came from. */
  private async standings(range: { start: Date; end: Date } | null): Promise<(Standing & { courses: number })[]> {
    const rows = await this.prisma.pointsEntry.groupBy({
      by: ['userId', 'courseId'],
      where: { voidedAt: null, user: { deletedAt: null }, ...(range ? { createdAt: { gte: range.start, lt: range.end } } : {}) },
      _sum: { points: true },
      _max: { createdAt: true },
    });
    const byUser = new Map<string, Standing & { courses: number }>();
    for (const r of rows) {
      const cur = byUser.get(r.userId) ?? { userId: r.userId, points: 0, reachedAt: new Date(0), courses: 0 };
      const pts = r._sum.points ?? 0;
      cur.points += pts;
      if (r.courseId && pts > 0) cur.courses += 1;
      const at = r._max.createdAt ?? new Date(0);
      if (at > cur.reachedAt) cur.reachedAt = at;
      byUser.set(r.userId, cur);
    }
    return [...byUser.values()];
  }

  /** GET /api/leaderboard: any signed-in user. */
  async board(user: AuthUser, q: AcademyBoardQuery, now = new Date()): Promise<AcademyBoardDto> {
    await this.ensureOpen();
    const month = q.scope === 'month' ? cairoMonthRange(now) : null;
    const [standings, shownProfiles, mine] = await Promise.all([
      this.standings(month),
      this.prisma.profile.findMany({ where: { showOnAcademyBoard: true, user: { deletedAt: null } }, select: { userId: true, fullNameEn: true, fullNameAr: true } }),
      this.prisma.profile.findUnique({ where: { userId: user.id }, select: { showOnAcademyBoard: true } }),
    ]);
    const names = new Map(shownProfiles.map((p) => [p.userId, p.fullNameEn || p.fullNameAr || null]));
    const shown = rankStandings(standings.filter((s) => names.has(s.userId)));
    const courses = new Map(standings.map((s) => [s.userId, s.courses]));
    const show = Boolean(mine?.showOnAcademyBoard);
    const me = standings.find((s) => s.userId === user.id);
    // Not shown: where they would be if they turned it on (only they see this).
    const ranks = show ? shown : rankStandings([...standings.filter((s) => names.has(s.userId)), ...(me ? [me] : [])]);
    return {
      scope: q.scope,
      month: month ? { start: month.start.toISOString(), end: month.end.toISOString() } : null,
      rows: shown.slice(0, ACADEMY_BOARD_SIZE).map((r) => ({ rank: r.rank, name: boardName(names.get(r.userId)), points: r.points, courses: courses.get(r.userId) ?? 0, me: r.userId === user.id })),
      me: { rank: ranks.find((r) => r.userId === user.id)?.rank ?? null, points: me?.points ?? 0, show },
      participants: names.size,
    };
  }

  /** PUT /api/leaderboard/opt-in */
  async setShow(user: AuthUser, show: boolean): Promise<{ show: boolean }> {
    await this.prisma.profile.upsert({ where: { userId: user.id }, update: { showOnAcademyBoard: show }, create: { userId: user.id, showOnAcademyBoard: show } });
    return { show };
  }
}
