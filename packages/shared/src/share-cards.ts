import { z } from 'zod';

/**
 * Share cards: a result a student chose to share (LinkedIn or a link). Each is a frozen,
 * public snapshot (name, course, the score) behind an unguessable id; the student can stop
 * sharing it at any time. Nothing else about the student is ever public through it.
 */
export const SHARE_KINDS = ['QUIZ', 'SPEED', 'DAILY', 'LIVE', 'CUP'] as const;
export type ShareKind = (typeof SHARE_KINDS)[number];

export const shareCardCreateSchema = z.object({
  kind: z.enum(SHARE_KINDS),
  /** The quiz submission, the game round or the live game. */
  sourceId: z.string().min(1).max(40),
});
export type ShareCardCreateInput = z.infer<typeof shareCardCreateSchema>;

/** 16 URL-safe characters: random, not a database id. */
export const SHARE_ID = /^[A-Za-z0-9_-]{16}$/;

export interface ShareCardDto {
  id: string;
  kind: ShareKind;
  name: string;
  course: { slug: string | null; titleEn: string; titleAr: string };
  /** The quiz's title, or empty for games (the page names the game). */
  titleEn: string;
  titleAr: string;
  /** Quizzes: the percentage; games: the points. */
  score: number;
  right: number | null;
  total: number | null;
  /** Live games: the final place among the players. */
  rank: number | null;
  players: number | null;
  createdAt: string;
}

/** The public page's path (without the site origin). */
export const sharePath = (locale: string, id: string) => `/${locale}/s/${id}`;

/** The link back to the course on a share page, tagged so the visit counts for the share. */
export function shareCourseUrl(base: string, locale: string, slug: string): string {
  const q = new URLSearchParams({
    utm_source: 'share_card',
    utm_medium: 'social',
    utm_campaign: 'student_result',
  });
  return `${base}/${locale}/courses/${slug}?${q.toString()}`;
}
