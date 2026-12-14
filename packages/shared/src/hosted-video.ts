import { z } from 'zod';

/**
 * Lesson videos the academy hosts itself (paid self-paced courses): files in the private storage
 * (Cloudflare R2) under videos/, uploaded by admins straight from the browser with a signed link
 * and played in the academy's own player (CourseSession.videoKey). Watching costs nothing on R2
 * (no egress fees), and Cloudflare's terms allow video served from R2.
 */
export const HOSTED_VIDEO_TYPES = ['video/mp4', 'video/webm'] as const;
export type HostedVideoType = (typeof HOSTED_VIDEO_TYPES)[number];

/** One signed upload (R2's single PUT limit is 5 GB): about 5 h of 1080p H.264, or 10+ h at 720p. */
export const HOSTED_VIDEO_MAX_BYTES = 5 * 1024 ** 3;

/** How long the browser has to finish the upload once the link is signed. */
export const HOSTED_VIDEO_UPLOAD_TTL_SEC = 3 * 60 * 60;

/** POST admin/courses/:id/videos/:sessionId/upload: what is about to be uploaded. */
export const hostedVideoUploadSchema = z
  .object({ contentType: z.enum(HOSTED_VIDEO_TYPES), size: z.number().int().min(1).max(HOSTED_VIDEO_MAX_BYTES) })
  .strict();
export type HostedVideoUploadInput = z.infer<typeof hostedVideoUploadSchema>;

/** The signed link the browser PUTs the file to (with this Content-Type), and the key it lands at. */
export interface HostedVideoUploadDto {
  key: string;
  url: string;
  contentType: HostedVideoType;
}

/** PUT admin/courses/:id/videos/:sessionId: the upload finished, attach it to the lesson. */
export const hostedVideoAttachSchema = z
  .object({ key: z.string().regex(/^videos\/[0-9a-f-]{36}\.(mp4|webm)$/) })
  .strict();
export type HostedVideoAttachInput = z.infer<typeof hostedVideoAttachSchema>;

/** Admin list: each lesson of the course and its hosted video, if any. */
export interface AdminHostedVideoDto {
  sessionId: string;
  lesson: number;
  titleEn: string;
  titleAr: string;
  /** Has a hosted video (it plays instead of the YouTube link). */
  hosted: boolean;
  /** A YouTube link is set too (the hosted video wins). */
  youtube: boolean;
}
