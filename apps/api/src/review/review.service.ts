import { Injectable, NotFoundException } from '@nestjs/common';
import {
  answersRevealed,
  gradeQuiz,
  normalizeTopic,
  questionsToReview,
  REVIEW_CARD_QUESTIONS,
  type QuizAnswers,
  type ReviewCardDto,
  type ReviewDoneInput,
  type ReviewDto,
  type ReviewEvent,
} from '@academy/shared';
import type { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

/** Game answers older than this don't count (quiz attempts always do). */
const GAME_DAYS = 180;

interface StoredGameAnswer {
  questionId: string;
  correct: boolean;
}

/**
 * Review cards: the questions a student got wrong in their quizzes and games and hasn't got
 * right since, grouped by course and topic. Worked out on request from what is already stored
 * (one student's own rows), so it costs nothing to keep and is never out of date.
 */
@Injectable()
export class ReviewService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthUser): Promise<ReviewDto> {
    const since = new Date(Date.now() - GAME_DAYS * 86_400_000);
    const [submissions, rounds, live, done] = await Promise.all([
      this.prisma.submission.findMany({
        where: { userId: user.id, assessment: { type: 'QUIZ' } },
        select: { assessmentId: true, answers: true, drawnQuestionIds: true, submittedAt: true },
      }),
      this.prisma.gameRound.findMany({
        where: { userId: user.id, startedAt: { gte: since } },
        select: { answers: true, startedAt: true, finishedAt: true },
      }),
      this.prisma.liveGameAnswer.findMany({
        where: { userId: user.id, at: { gte: since } },
        select: { index: true, correct: true, at: true, game: { select: { questionIds: true } } },
      }),
      this.prisma.reviewDone.findMany({ where: { userId: user.id }, select: { questionId: true, at: true } }),
    ]);

    const events: ReviewEvent[] = [];
    for (const r of rounds) {
      const at = r.finishedAt ?? r.startedAt;
      for (const a of (r.answers as unknown as StoredGameAnswer[]) ?? []) {
        if (a?.questionId) events.push({ questionId: a.questionId, correct: Boolean(a.correct), at, source: 'GAME' });
      }
    }
    for (const a of live) {
      const questionId = a.game.questionIds[a.index];
      if (questionId) events.push({ questionId, correct: a.correct, at: a.at, source: 'GAME' });
    }

    // Quiz attempts: graded again here per question (the attempt stores the picks, not a per-question mark).
    const submitted = submissions.filter((s) => s.submittedAt && s.answers);
    const quizIds = [...new Set(submitted.map((s) => s.assessmentId))];
    const quizQuestions = quizIds.length
      ? await this.prisma.quizQuestion.findMany({
          where: { assessmentId: { in: quizIds } },
          select: { id: true, assessmentId: true, kind: true, weight: true, options: { select: { id: true, correct: true } } },
        })
      : [];
    const byQuiz = new Map<string, typeof quizQuestions>();
    for (const q of quizQuestions) byQuiz.set(q.assessmentId, [...(byQuiz.get(q.assessmentId) ?? []), q]);
    for (const s of submitted) {
      const all = byQuiz.get(s.assessmentId) ?? [];
      const drawn = s.drawnQuestionIds.length ? all.filter((q) => s.drawnQuestionIds.includes(q.id)) : all;
      const { correct } = gradeQuiz(drawn, s.answers as unknown as QuizAnswers, 1);
      for (const q of drawn) events.push({ questionId: q.id, correct: Boolean(correct[q.id]), at: s.submittedAt!, source: 'QUIZ' });
    }

    const misses = questionsToReview(events, Object.fromEntries(done.map((d) => [d.questionId, d.at])));
    if (!misses.length) return { cards: [], total: 0 };

    const questions = await this.prisma.quizQuestion.findMany({
      where: { id: { in: misses.map((m) => m.questionId) }, assessment: { status: 'PUBLISHED' } },
      select: {
        id: true,
        promptEn: true,
        promptAr: true,
        topic: true,
        explanationEn: true,
        explanationAr: true,
        options: { where: { correct: true }, orderBy: { order: 'asc' }, select: { labelEn: true, labelAr: true } },
        assessment: {
          select: {
            id: true,
            titleEn: true,
            titleAr: true,
            useInGames: true,
            revealAnswers: true,
            attemptsAllowed: true,
            dueAt: true,
            course: { select: { slug: true, titleEn: true, titleAr: true } },
          },
        },
      },
    });
    const qById = new Map(questions.map((q) => [q.id, q]));

    // Whether each quiz already shows its answers to this student (games show them as they play).
    const revealed = new Map<string, boolean>();
    const now = new Date();
    for (const q of questions) {
      const a = q.assessment;
      if (revealed.has(a.id)) continue;
      const mine = submissions.filter((s) => s.assessmentId === a.id);
      revealed.set(
        a.id,
        a.useInGames ||
          answersRevealed({
            revealAnswers: a.revealAnswers,
            attemptsAllowed: a.attemptsAllowed,
            dueAt: a.dueAt,
            submitted: mine.filter((s) => s.submittedAt).length,
            inProgress: mine.some((s) => !s.submittedAt),
            now,
          }),
      );
    }

    const cards = new Map<string, ReviewCardDto>();
    let total = 0;
    for (const m of misses) {
      const q = qById.get(m.questionId);
      if (!q) continue;
      const topic = normalizeTopic(q.topic);
      const key = `${q.assessment.course.slug}\u0000${topic ?? ''}`;
      let card = cards.get(key);
      if (!card) {
        card = { course: q.assessment.course, topic, total: 0, questions: [] };
        cards.set(key, card);
      }
      card.total++;
      total++;
      if (card.questions.length >= REVIEW_CARD_QUESTIONS) continue;
      card.questions.push({
        id: q.id,
        promptEn: q.promptEn,
        promptAr: q.promptAr,
        wrong: m.wrong,
        lastWrongAt: m.lastWrongAt.toISOString(),
        sources: m.sources,
        quiz: { id: q.assessment.id, titleEn: q.assessment.titleEn, titleAr: q.assessment.titleAr },
        answer: revealed.get(q.assessment.id)
          ? {
              labelsEn: q.options.map((o) => o.labelEn),
              labelsAr: q.options.map((o) => o.labelAr),
              explanationEn: q.explanationEn,
              explanationAr: q.explanationAr,
            }
          : null,
      });
    }
    return { cards: [...cards.values()].sort((a, b) => b.total - a.total), total };
  }

  /** "Got it" (or Undo) on one question from the student's own list. */
  async mark(user: AuthUser, input: ReviewDoneInput): Promise<void> {
    if (!input.done) {
      await this.prisma.reviewDone.deleteMany({ where: { userId: user.id, questionId: input.questionId } });
      return;
    }
    const exists = await this.prisma.quizQuestion.count({ where: { id: input.questionId } });
    if (!exists) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Not found' });
    await this.prisma.reviewDone.upsert({
      where: { userId_questionId: { userId: user.id, questionId: input.questionId } },
      create: { userId: user.id, questionId: input.questionId },
      update: { at: new Date() },
    });
  }
}
