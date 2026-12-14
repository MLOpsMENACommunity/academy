import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AdminLessonCheckpointsDto, CheckpointImportInput } from '@academy/shared';
import type { Prisma } from '@prisma/client';
import type { Actor } from '../applications/workflow.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { checkpointOptions, LearnService } from './learn.service';

/**
 * Admin: the video questions of a self-paced course's lessons (checkpoints.ts). They are uploaded
 * from a spreadsheet: each lesson in the file gets exactly its rows (the old questions of that
 * lesson go, with the students' answers to them). Lessons already completed stay completed, and
 * students who had watched a lesson and were waiting only on its old questions complete it.
 */
@Injectable()
export class AdminCheckpointsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly learn: LearnService,
  ) {}

  private async sessions(courseId: string) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
    if (!course) throw new NotFoundException('Course not found');
    return this.prisma.courseSession.findMany({ where: { courseId }, orderBy: [{ order: 'asc' }, { startsAt: 'asc' }], select: { id: true, order: true, titleEn: true, titleAr: true } });
  }

  /** Every lesson that has questions, in course order, with how students did on each one. */
  async list(courseId: string): Promise<AdminLessonCheckpointsDto[]> {
    const sessions = await this.sessions(courseId);
    const rows = await this.prisma.lessonCheckpoint.findMany({
      where: { sessionId: { in: sessions.map((s) => s.id) } },
      orderBy: { atSec: 'asc' },
      select: { id: true, sessionId: true, atSec: true, prompt: true, options: true, explanation: true, answers: { select: { wrong: true, correctAt: true } } },
    });
    return sessions
      .map((s) => ({
        sessionId: s.id,
        lesson: s.order,
        titleEn: s.titleEn,
        titleAr: s.titleAr,
        checkpoints: rows
          .filter((r) => r.sessionId === s.id)
          .map((r) => ({
            id: r.id,
            atSec: r.atSec,
            prompt: r.prompt,
            options: checkpointOptions(r.options),
            explanation: r.explanation,
            answered: r.answers.filter((a) => a.correctAt).length,
            wrong: r.answers.reduce((n, a) => n + a.wrong, 0),
          })),
      }))
      .filter((l) => l.checkpoints.length > 0);
  }

  /** The upload: each lesson named gets exactly these questions, all in one transaction. */
  async replace(courseId: string, input: CheckpointImportInput, actor: Actor): Promise<AdminLessonCheckpointsDto[]> {
    const sessions = await this.sessions(courseId);
    const byNumber = new Map<number, string>();
    for (const s of sessions) if (!byNumber.has(s.order)) byNumber.set(s.order, s.id);
    const unknown = input.lessons.flatMap((l, i) => (byNumber.has(l.lesson) ? [] : [{ path: `lessons.${i}.lesson`, message: `This course has no lesson ${l.lesson}` }]));
    if (unknown.length) throw new BadRequestException({ statusCode: 400, message: 'Validation failed', code: 'UNKNOWN_LESSON', errors: unknown });

    await this.prisma.$transaction(async (tx) => {
      for (const l of input.lessons) {
        const sessionId = byNumber.get(l.lesson)!;
        await tx.lessonCheckpoint.deleteMany({ where: { sessionId } });
        if (l.checkpoints.length) {
          await tx.lessonCheckpoint.createMany({
            data: l.checkpoints.map((c) => ({ sessionId, atSec: c.atSec, prompt: c.prompt, options: c.options as Prisma.InputJsonValue, explanation: c.explanation ?? null })),
          });
        }
      }
      await this.audit.log(
        {
          actorId: actor.id,
          action: 'course.checkpoints.replaced',
          entityType: 'Course',
          entityId: courseId,
          metadata: { lessons: input.lessons.map((l) => ({ lesson: l.lesson, questions: l.checkpoints.length })) },
        },
        tx,
      );
    });
    await this.learn.completeWaitingLessons(courseId, input.lessons.map((l) => byNumber.get(l.lesson)!));
    return this.list(courseId);
  }

  /** Removes one lesson's questions. */
  async clear(courseId: string, sessionId: string, actor: Actor): Promise<AdminLessonCheckpointsDto[]> {
    const sessions = await this.sessions(courseId);
    const session = sessions.find((s) => s.id === sessionId);
    if (!session) throw new NotFoundException('Lesson not found');
    const { count } = await this.prisma.lessonCheckpoint.deleteMany({ where: { sessionId } });
    await this.audit.log({ actorId: actor.id, action: 'course.checkpoints.removed', entityType: 'Course', entityId: courseId, metadata: { lesson: session.order, questions: count } });
    await this.learn.completeWaitingLessons(courseId, [sessionId]);
    return this.list(courseId);
  }
}
