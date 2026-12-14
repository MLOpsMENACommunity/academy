import { z } from 'zod';

/** Shapes of the JSON columns on Course / CourseSession / ScreeningQuestion. */

export const localizedTextSchema = z.object({ en: z.string(), ar: z.string() });
export type LocalizedText = z.infer<typeof localizedTextSchema>;

export const localizedListSchema = z.object({ en: z.array(z.string()), ar: z.array(z.string()) });
export type LocalizedList = z.infer<typeof localizedListSchema>;

export const outlineModuleSchema = z.object({
  titleEn: z.string().min(1),
  titleAr: z.string().min(1),
  descriptionEn: z.string().optional(),
  descriptionAr: z.string().optional(),
});
export type OutlineModule = z.infer<typeof outlineModuleSchema>;

/** One module of the outline with the lessons filed under it; `module` null holds lessons in no module. */
export interface ModuleGroup<S> {
  /** 1-based position in the outline; null for lessons in no module. */
  module: number | null;
  sessions: S[];
  minutes: number;
}

/**
 * Lessons grouped under the outline's modules, in lesson order: a group starts where its first lesson
 * stands, so a module split by lessons of another shows twice. A module number past the end of the
 * outline counts as no module. Empty when no lesson has a module (the list stays flat).
 */
export function groupByModule<S extends { module: number | null; durationMin: number }>(sessions: S[], moduleCount: number): ModuleGroup<S>[] {
  const valid = (m: number | null) => (m !== null && m >= 1 && m <= moduleCount ? m : null);
  if (!sessions.some((s) => valid(s.module) !== null)) return [];
  const groups: ModuleGroup<S>[] = [];
  for (const s of sessions) {
    const m = valid(s.module);
    const last = groups[groups.length - 1];
    if (last && last.module === m) {
      last.sessions.push(s);
      last.minutes += s.durationMin;
    } else groups.push({ module: m, sessions: [s], minutes: s.durationMin });
  }
  return groups;
}

export const faqItemSchema = z.object({
  questionEn: z.string().min(1),
  questionAr: z.string().min(1),
  answerEn: z.string().min(1),
  answerAr: z.string().min(1),
});
export type FaqItem = z.infer<typeof faqItemSchema>;

export const includedSchema = z.object({
  liveSessions: z.boolean(),
  recordings: z.boolean(),
  assignments: z.boolean(),
  finalProject: z.boolean(),
  certificate: z.boolean(),
  notesEn: z.string().optional(),
  notesAr: z.string().optional(),
});
export type Included = z.infer<typeof includedSchema>;

export const questionOptionSchema = z.object({
  value: z.string().min(1).max(64),
  labelEn: z.string().min(1),
  labelAr: z.string().min(1),
  /** Picking this option asks for a required short description (e.g. "My own domain"). */
  requiresDetail: z.boolean().optional(),
});
export type QuestionOption = z.infer<typeof questionOptionSchema>;

export const materialSchema = z.object({
  labelEn: z.string().min(1),
  labelAr: z.string().min(1),
  url: z.string().url().regex(/^https?:\/\//i, 'Must be an http(s) URL'),
});
export type Material = z.infer<typeof materialSchema>;
