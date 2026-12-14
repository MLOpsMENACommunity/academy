import { z } from 'zod';

/**
 * Integrity signals of proctored self-paced lessons: things a student did that may be cheating.
 * They are recorded and shown to the course team (Enrolled tab, per student); they never block
 * anyone by themselves. The browser reports them, so they are signals, not proof.
 *   PAGE_LEFT_VIDEO     switched tab, app or window while the lesson's video was playing
 *   PAGE_LEFT_QUESTION  did that while a video question was on screen (looking the answer up?)
 *   COPY_QUESTION       tried to copy, cut or drag out a video question
 */
export const INTEGRITY_KINDS = ['PAGE_LEFT_VIDEO', 'PAGE_LEFT_QUESTION', 'COPY_QUESTION'] as const;
export type IntegrityKind = (typeof INTEGRITY_KINDS)[number];

/** POST /learn/:slug/integrity */
export const integrityEventSchema = z.object({ kind: z.enum(INTEGRITY_KINDS), sessionId: z.string().min(1).max(64) }).strict();
export type IntegrityEventInput = z.infer<typeof integrityEventSchema>;

/** The same signal within this many seconds is counted once (a flickering window, repeated copy keys). */
export const INTEGRITY_DEDUPE_SEC = 10;

/** Per student in the admin's Enrolled list: how many of each, all lessons together. */
export type IntegrityCounts = Partial<Record<IntegrityKind, number>>;
