import { z } from 'zod';

/**
 * Files attached to a lesson (slides, PDFs, notebooks, starter code) that the academy keeps in its
 * private storage under lesson-files/. Admins upload them straight from the browser with a signed
 * link; enrolled students download them with a short-lived link. Links to files elsewhere stay
 * the lesson's "materials".
 */
export const LESSON_FILE_TYPES = {
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  txt: 'text/plain',
  md: 'text/markdown',
  zip: 'application/zip',
  ipynb: 'application/x-ipynb+json',
  py: 'text/x-python',
  json: 'application/json',
  yaml: 'application/yaml',
  yml: 'application/yaml',
  sql: 'application/sql',
} as const;
export type LessonFileExtension = keyof typeof LESSON_FILE_TYPES;

/** One signed upload: plenty for slides, dataset samples and starter repositories. */
export const LESSON_FILE_MAX_BYTES = 100 * 1024 ** 2;
export const LESSON_FILES_PER_LESSON = 20;
export const LESSON_FILE_UPLOAD_TTL_SEC = 30 * 60;

/** The file's extension when it is one the academy accepts, else null. */
export function lessonFileExtension(fileName: string): LessonFileExtension | null {
  const ext = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return ext && Object.hasOwn(LESSON_FILE_TYPES, ext) ? (ext as LessonFileExtension) : null;
}

const fileName = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .refine((n) => !/[\\/]/.test(n) && [...n].every((c) => c.charCodeAt(0) >= 32), 'Not a file name')
  .refine((n) => lessonFileExtension(n) !== null, 'This file type is not accepted');

/** POST admin/courses/:id/sessions/:sessionId/files/upload: what is about to be uploaded. */
export const lessonFileUploadSchema = z
  .object({ fileName, size: z.number().int().min(1).max(LESSON_FILE_MAX_BYTES) })
  .strict();
export type LessonFileUploadInput = z.infer<typeof lessonFileUploadSchema>;

/** The signed link the browser PUTs the file to (with this Content-Type), and the key it lands at. */
export interface LessonFileUploadDto {
  key: string;
  url: string;
  contentType: string;
}

/** POST admin/courses/:id/sessions/:sessionId/files/discard: an upload that won't be attached (deleted unless attached). */
export const lessonFileDiscardSchema = z
  .object({ key: z.string().regex(/^lesson-files\/[0-9a-f-]{36}\.[a-z0-9]+$/) })
  .strict();
export type LessonFileDiscardInput = z.infer<typeof lessonFileDiscardSchema>;

/** POST admin/courses/:id/sessions/:sessionId/files: the upload finished, attach it to the lesson. */
export const lessonFileAttachSchema = z
  .object({
    key: z.string().regex(/^lesson-files\/[0-9a-f-]{36}\.[a-z0-9]+$/),
    fileName,
    labelEn: z.string().trim().min(1).max(120),
    labelAr: z.string().trim().max(120).default(''),
  })
  .strict();
export type LessonFileAttachInput = z.infer<typeof lessonFileAttachSchema>;

/** A lesson's file, as admins and enrolled students see it (never its storage key). */
export interface LessonFileDto {
  id: string;
  labelEn: string;
  /** Falls back to the English label. */
  labelAr: string;
  fileName: string;
  size: number;
}
