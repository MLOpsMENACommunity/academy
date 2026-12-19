import { Injectable } from '@nestjs/common';
import {
  computeStreak,
  STREAK_LOOKBACK_DAYS,
  STREAK_POINTS_SOURCES,
  streakDay,
  streakMilestonesReached,
  type StreakDto,
} from '@academy/shared';
import { PrismaService } from '../prisma/prisma.service';
import { PointsService } from './points.service';

/**
 * Learning streak (FEATURES.md 8.2), derived on read from the student's own learning records:
 * lessons completed, quizzes and assignments submitted, live sessions attended (present or
 * partial) and quiz games played. Reaching 7, 30 or 100 days awards the streak badge once.
 */
@Injectable()
export class StreakService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly points: PointsService,
  ) {}

  /** Instants of the student's learning actions since `since`. */
  async learningInstants(userId: string, since: Date): Promise<Date[]> {
    const [lessons, submissions, attendance, games] = await Promise.all([
      this.prisma.sessionProgress.findMany({ where: { userId, completedAt: { gte: since } }, select: { completedAt: true } }),
      this.prisma.submission.findMany({ where: { userId, submittedAt: { gte: since } }, select: { submittedAt: true } }),
      this.prisma.sessionAttendance.findMany({
        where: { userId, status: { in: ['PRESENT', 'PARTIAL'] }, session: { startsAt: { gte: since } } },
        select: { session: { select: { startsAt: true } } },
      }),
      this.prisma.pointsEntry.findMany({
        where: { userId, sourceType: { in: [...STREAK_POINTS_SOURCES] }, voidedAt: null, createdAt: { gte: since } },
        select: { createdAt: true },
      }),
    ]);
    return [
      ...lessons.map((r) => r.completedAt),
      ...submissions.flatMap((r) => (r.submittedAt ? [r.submittedAt] : [])),
      ...attendance.map((r) => r.session.startsAt),
      ...games.map((r) => r.createdAt),
    ];
  }

  async mine(userId: string, now = new Date()): Promise<StreakDto> {
    const since = new Date(now.getTime() - (STREAK_LOOKBACK_DAYS + 1) * 86_400_000);
    const instants = await this.learningInstants(userId, since);
    const streak = computeStreak(
      instants.filter((at) => at.getTime() <= now.getTime()).map((at) => streakDay(at)),
      streakDay(now),
    );
    const reached = streakMilestonesReached(streak.current);
    if (reached.length) {
      const held = await this.prisma.userBadge.findMany({ where: { userId, badge: { code: { in: reached } } }, select: { badge: { select: { code: true } } } });
      const have = new Set(held.map((h) => h.badge.code));
      // One award per student (scope "global"); awardBadge ignores a concurrent repeat.
      for (const code of reached.filter((c) => !have.has(c))) await this.points.awardBadge(code, userId, { courseId: null });
    }
    return streak;
  }
}
