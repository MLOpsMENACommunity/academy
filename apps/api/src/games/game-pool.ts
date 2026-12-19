import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  boardName,
  hasAdminPermission,
  pickQuestions,
  type GameQuestionDto,
} from '@academy/shared';
import type { Course, Prisma } from '@prisma/client';
import type { AuthUser } from '../common/decorators';
import type { PrismaService } from '../prisma/prisma.service';

/** Questions that feed a course's games: single choice and true/false from published quizzes marked "Use in games". */
export const poolWhere = (courseId: string): Prisma.QuizQuestionWhereInput => ({
  kind: { in: ['SINGLE', 'TRUE_FALSE'] },
  assessment: { courseId, type: 'QUIZ', status: 'PUBLISHED', useInGames: true },
  options: { some: { correct: true } },
});

export async function poolIds(prisma: PrismaService, courseId: string): Promise<string[]> {
  const rows = await prisma.quizQuestion.findMany({
    where: poolWhere(courseId),
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

export const questionWithOptions = {
  options: { orderBy: { order: 'asc' } },
} as const satisfies Prisma.QuizQuestionInclude;
export type PoolQuestion = Prisma.QuizQuestionGetPayload<{ include: typeof questionWithOptions }>;

/**
 * What a player sees: the wording and the options, never which one is right. Single-choice
 * options are shuffled with `seed` (the same order for everyone in a live game, and on every
 * reload of a round), so the right answer isn't always in the same tile; true/false keeps its order.
 */
export function questionDto(q: PoolQuestion, seed: string): GameQuestionDto {
  const byId = new Map(q.options.map((o) => [o.id, o]));
  const order =
    q.kind === 'TRUE_FALSE'
      ? q.options.map((o) => o.id)
      : pickQuestions(
          q.options.map((o) => o.id),
          q.options.length,
          `${seed}:${q.id}`,
        );
  return {
    promptEn: q.promptEn,
    promptAr: q.promptAr,
    kind: q.kind === 'TRUE_FALSE' ? 'TRUE_FALSE' : 'SINGLE',
    options: order
      .map((id) => byId.get(id)!)
      .map((o) => ({ id: o.id, labelEn: o.labelEn, labelAr: o.labelAr })),
  };
}

export const correctIds = (q: PoolQuestion) => q.options.filter((o) => o.correct).map((o) => o.id);

/**
 * The course and whether the user plays as an enrolled student. ACADEMIC admins may look
 * (canPlay false); anyone else not enrolled gets 403 NOT_ENROLLED.
 */
export async function courseForPlayer(
  prisma: PrismaService,
  user: AuthUser,
  slug: string,
): Promise<{ course: Course; canPlay: boolean }> {
  const course = await prisma.course.findUnique({ where: { slug } });
  if (!course) throw new NotFoundException('Course not found');
  const enrolled = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId: course.id } },
    select: { userId: true },
  });
  if (!enrolled && !hasAdminPermission(user, ['ACADEMIC'])) {
    throw new ForbiddenException({
      code: 'NOT_ENROLLED',
      message: 'You are not enrolled in this course',
    });
  }
  return { course, canPlay: Boolean(enrolled) };
}

export async function playerName(prisma: PrismaService, userId: string): Promise<string> {
  const p = await prisma.profile.findUnique({
    where: { userId },
    select: { fullNameEn: true, fullNameAr: true },
  });
  const name = boardName(p?.fullNameEn || p?.fullNameAr);
  return name === '—' ? 'Player' : name;
}
