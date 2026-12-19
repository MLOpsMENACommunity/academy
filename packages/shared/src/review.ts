import { z } from 'zod';

/**
 * Review cards: "what I should revise". Built from the student's own quiz attempts and game
 * answers, nothing stored but their "Got it" ticks. A question is on the list while the last
 * time they answered it, it was wrong, and they haven't ticked it since. Cards group the
 * questions by course and topic.
 */

export type ReviewSource = 'QUIZ' | 'GAME';

/** One answer the student gave to a question, from a quiz, a solo game or a live game. */
export interface ReviewEvent {
  questionId: string;
  correct: boolean;
  at: Date;
  source: ReviewSource;
}

/** When the student ticked "Got it" on a question. */
export type ReviewDone = Record<string, Date>;

export interface ReviewMiss {
  questionId: string;
  /** How many times they got it wrong. */
  wrong: number;
  lastWrongAt: Date;
  sources: ReviewSource[];
}

/**
 * The questions to review: answered wrong the last time, and not ticked "Got it" since. Answering
 * right later takes a question off; answering wrong after a tick puts it back.
 */
export function questionsToReview(events: readonly ReviewEvent[], done: ReviewDone = {}): ReviewMiss[] {
  const byQ = new Map<string, ReviewEvent[]>();
  for (const e of events) {
    const list = byQ.get(e.questionId);
    if (list) list.push(e);
    else byQ.set(e.questionId, [e]);
  }
  const out: ReviewMiss[] = [];
  for (const [questionId, list] of byQ) {
    list.sort((a, b) => a.at.getTime() - b.at.getTime());
    const last = list[list.length - 1]!;
    if (last.correct) continue;
    const tick = done[questionId];
    if (tick && tick.getTime() >= last.at.getTime()) continue;
    const wrong = list.filter((e) => !e.correct);
    out.push({
      questionId,
      wrong: wrong.length,
      lastWrongAt: last.at,
      sources: [...new Set(wrong.map((e) => e.source))],
    });
  }
  return out.sort((a, b) => b.lastWrongAt.getTime() - a.lastWrongAt.getTime());
}

/** Questions shown per card; the count still says how many there are. */
export const REVIEW_CARD_QUESTIONS = 20;

export interface ReviewQuestionDto {
  id: string;
  promptEn: string;
  promptAr: string;
  wrong: number;
  lastWrongAt: string;
  sources: ReviewSource[];
  /** The quiz it comes from. */
  quiz: { id: string; titleEn: string; titleAr: string };
  /** The right answer and explanation, only where the quiz already shows its answers to this student. */
  answer: { labelsEn: string[]; labelsAr: string[]; explanationEn: string | null; explanationAr: string | null } | null;
}

export interface ReviewCardDto {
  course: { slug: string; titleEn: string; titleAr: string };
  /** The questions' topic; null = General. */
  topic: string | null;
  total: number;
  questions: ReviewQuestionDto[];
}

export interface ReviewDto {
  cards: ReviewCardDto[];
  /** Questions to review across every card. */
  total: number;
}

export const reviewDoneSchema = z.object({
  questionId: z.string().min(1).max(40),
  /** false = put it back on the list ("Undo"). */
  done: z.boolean().default(true),
});
export type ReviewDoneInput = z.infer<typeof reviewDoneSchema>;
