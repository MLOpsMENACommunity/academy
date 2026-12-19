import { z } from 'zod';
import type { VideoClip } from './video-clip';
import { LESSON_COMPLETION_SOURCES, type AttendanceStatus, type CourseType, type DeliveryPlatform, type LessonCompletionSource, type RecordingsPlatform } from './enums';
import type { Material } from './course-content';
import type { LearnCheckpointDto } from './checkpoints';
import type { LessonFileDto } from './lesson-files';
import type { MyTestimonialDto } from './testimonials';
import { googleCalendarLink } from './calendar';

export type RecordingKind = 'youtube' | 'drive' | 'link';

/** YouTube video id from watch, youtu.be, embed, live and shorts URLs. */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    if (host === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (u.searchParams.get('v')) return u.searchParams.get('v');
      const m = u.pathname.match(/^\/(?:embed|live|shorts|v)\/([\w-]{6,})/);
      return m?.[1] ?? null;
    }
  } catch {
    // not a URL
  }
  return null;
}

export function recordingKind(url: string): RecordingKind {
  if (youtubeId(url)) return 'youtube';
  try {
    if (new URL(url).hostname.endsWith('drive.google.com')) return 'drive';
  } catch {
    // fall through
  }
  return 'link';
}

/**
 * A lesson of a self-paced course: a session with a video to watch, either on YouTube
 * (`recordingUrl`) or hosted by the academy in its private storage (`videoKey`, paid courses).
 */
export function isVideoLesson(s: { recordingUrl: string | null; videoKey: string | null }): boolean {
  return Boolean(s.videoKey || (s.recordingUrl && youtubeId(s.recordingUrl)));
}

/**
 * A reading lesson of a self-paced course: a written text (Markdown) in place of a video. A lesson
 * with a video stays a video lesson, whatever text it also carries.
 */
export function isReadingLesson(s: { recordingUrl: string | null; videoKey: string | null; readingEn: string | null }): boolean {
  return !isVideoLesson(s) && Boolean(s.readingEn?.trim());
}

/**
 * A free sample lesson that can be shown to anyone (FEATURES.md 2.1): marked free, and either a
 * reading lesson or a YouTube video (videos the academy hosts privately are never previewed).
 */
export function canPreviewLesson(s: { freePreview: boolean; recordingUrl: string | null; videoKey: string | null; readingEn: string | null }): boolean {
  if (!s.freePreview) return false;
  if (isReadingLesson(s)) return true;
  return !s.videoKey && Boolean(s.recordingUrl && youtubeId(s.recordingUrl));
}

/** The lessons a self-paced course's certificate needs: every video or reading not marked optional. */
export function isRequiredLesson(s: { recordingUrl: string | null; videoKey: string | null; readingEn: string | null; optional: boolean }): boolean {
  return (isVideoLesson(s) || isReadingLesson(s)) && !s.optional;
}

/** Words in a text, Markdown symbols and links' addresses left out. */
export function wordCount(text: string): number {
  const plain = text.replace(/\]\([^)]*\)/g, ']').replace(/[#*_`>|~[\]()-]+/g, ' ');
  return plain.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** About how long a reading takes, in minutes (200 words a minute), at least 1. */
export function readingMinutes(text: string): number {
  return Math.max(1, Math.ceil(wordCount(text) / 200));
}

/**
 * The least time a reading lesson must stay open before it can be completed: the time to skim it
 * (600 words a minute), from 15 seconds up to 10 minutes. The server checks it from when the
 * student first opened the lesson.
 */
export function minReadSeconds(text: string): number {
  return Math.min(600, Math.max(15, Math.round((wordCount(text) / 600) * 60)));
}

export type SessionPhase = 'upcoming' | 'live' | 'ended';

export function sessionPhase(startsAt: Date, durationMin: number, now = new Date()): SessionPhase {
  const start = startsAt.getTime();
  if (now.getTime() < start) return 'upcoming';
  if (now.getTime() <= start + durationMin * 60_000) return 'live';
  return 'ended';
}

/** The live link is shown from `revealMinutes` before the start until 30 minutes after the end. */
export function liveLinkVisible(startsAt: Date, durationMin: number, revealMinutes: number, now = new Date()): boolean {
  const t = now.getTime();
  const start = startsAt.getTime();
  return t >= start - revealMinutes * 60_000 && t <= start + (durationMin + 30) * 60_000;
}

export interface LearnSessionDto {
  id: string;
  order: number;
  titleEn: string;
  titleAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  startsAt: string;
  durationMin: number;
  phase: SessionPhase;
  /** When the live link becomes visible (ISO). */
  liveLinkAt: string;
  /** Only present inside the reveal window. */
  liveUrl: string | null;
  recording: { url: string; kind: RecordingKind; youtubeId: string | null } | null;
  /** Self-paced lessons that play only part of their video (video-clip.ts); null: the whole video. */
  clip: VideoClip | null;
  /**
   * Self-paced lessons whose video the academy hosts: a short-lived signed link to the file,
   * played in the academy's own player with the same rules as YouTube lessons. Null otherwise.
   */
  hostedVideoUrl: string | null;
  materials: Material[];
  /** Files the academy keeps for this lesson (download with GET learn/:slug/sessions/:id/files/:fileId). */
  files: LessonFileDto[];
  assignmentUrl: string | null;
  completed: boolean;
  /** Self-paced courses: this video doesn't count toward the certificate. */
  optional: boolean;
  /** The outline module this lesson belongs to (1-based position in LearnCourseDto.modules); null: none. */
  module: number | null;
  /**
   * Self-paced reading lessons (isReadingLesson): the text in Markdown, about how long it takes,
   * the least time it must stay open before it can be completed, and when this student first
   * opened it (null until they do). Null for every other lesson.
   */
  reading: { textEn: string; textAr: string; minutes: number; minSeconds: number; openedAt: string | null } | null;
  /** Self-paced courses: how the student completed this lesson; null until they do. */
  lessonCompletion: LessonCompletionSource | null;
  /** Their attendance from the Meet file (or set by the team); null until it is recorded. */
  attendance: { status: AttendanceStatus; minutes: number; percent: number } | null;
  myFeedback: { rating: number; comment: string | null } | null;
  /**
   * Where the video should start for this student, in seconds (resumeStart of the saved position);
   * null when nothing is saved. 0 means from the beginning (finished, or barely started).
   */
  resumeAt: number | null;
  /**
   * Self-paced lessons: how much of the video they have really played (seeks don't count), and
   * the furthest second reached by playing (the player won't let them skip past it). The lesson
   * completes by itself at WATCH_REQUIRED_RATIO. Null for live courses and lessons without a video.
   */
  watch: { percent: number; maxReachedSec: number } | null;
  /**
   * Self-paced video lessons: the questions that pause the video (checkpoints.ts), in order, with
   * whether this student has answered each one. Empty when the lesson has none.
   */
  checkpoints: LearnCheckpointDto[];
}

export interface LearnCourseDto {
  slug: string;
  titleEn: string;
  titleAr: string;
  type: CourseType;
  /** Taken at the student's own pace: video lessons instead of a schedule. */
  selfPaced: boolean;
  /** False for an admin previewing a course they aren't enrolled in: lessons can't be completed. */
  canTrackProgress: boolean;
  /** Questions in the course's quiz games (from quizzes marked "Use in games"); the games open at GAME_MIN_QUESTIONS. */
  gameQuestions: number;
  deliveryPlatform: DeliveryPlatform;
  recordingsPlatform: RecordingsPlatform;
  youtubePlaylistUrl: string | null;
  /** Paid Drive courses: the folder shared with the student's Google account. */
  driveFolderUrl: string | null;
  googleEmail: string | null;
  /** v1 sharing is manual: false until an admin ticks "Drive access granted". */
  driveAccessGranted: boolean;
  liveLinkRevealMinutes: number;
  emailReminders: boolean;
  progress: { completed: number; total: number; percent: number };
  courseFeedback: { rating: number; comment: string | null } | null;
  /** The student's review (stars and/or words), once written. */
  testimonial: MyTestimonialDto | null;
  /** The student may rate and review this course (finished it: see canReviewCourse). False for admin previews. */
  canReview: boolean;
  sessions: LearnSessionDto[];
  /** The course outline's module titles, in order; a session's `module` is its 1-based position here. */
  modules: { titleEn: string; titleAr: string; week?: number }[];
  /** The video the student watched most recently and can resume (resumeAt above 0); null when none. */
  lastWatched: { sessionId: string; positionSec: number } | null;
  /** The latest LEARN_PAGE_ANNOUNCEMENTS announcements (all of them: GET /learn/:slug/announcements). */
  announcements: LearnAnnouncementDto[];
  /** The viewer may moderate the course Q&A (pin, close, hide): course staff with ANSWER_QUESTIONS, or a SUPER/ACADEMIC admin. */
  canModerateQA: boolean;
}

/**
 * A message from the course team, newest first. Arabic falls back to English. `fromEn`/`fromAr`
 * name the speaker who sent it (null when the team did).
 */
export interface LearnAnnouncementDto {
  id: string;
  at: string;
  subjectEn: string;
  subjectAr: string;
  bodyEn: string;
  bodyAr: string;
  fromEn: string | null;
  fromAr: string | null;
}

/** How many announcements the learn page itself carries (for the "new" badge and banner). */
export const LEARN_PAGE_ANNOUNCEMENTS = 20;
/** The most the Announcements tab lists: far more than a course sends (5 a day per sender at most). */
export const LEARN_ANNOUNCEMENTS_MAX = 500;

export interface NextSessionDto {
  courseSlug: string;
  courseTitleEn: string;
  courseTitleAr: string;
  sessionId: string;
  titleEn: string;
  titleAr: string;
  startsAt: string;
  durationMin: number;
}

/**
 * The dashboard's "Rate your last session" card: per course, the latest session that ended in
 * the last 14 days and that the student hasn't rated. `courseFeedbackDue`: it was the course's
 * last session and the course itself isn't rated yet either.
 */
export interface FeedbackDueDto {
  courseSlug: string;
  courseTitleEn: string;
  courseTitleAr: string;
  sessionId: string;
  order: number;
  titleEn: string;
  titleAr: string;
  startsAt: string;
  courseFeedbackDue: boolean;
}

/** The learn page's deep links: #session-3 opens session 3, #session-3-feedback also scrolls to its rating form. */
export function parseSessionHash(hash: string): { order: number; feedback: boolean } | null {
  const m = /^#session-(\d{1,4})(-feedback)?$/.exec(hash);
  return m ? { order: Number(m[1]), feedback: Boolean(m[2]) } : null;
}

/** Hashes that survive a sign-in redirect onto the learn page (see useReturnTo). */
export function isCarriedHash(hash: string): boolean {
  return parseSessionHash(hash) !== null || hash === '#course-feedback' || hash === '#reminders';
}

export const progressSchema = z.object({ completed: z.boolean() });
export const lessonCompletionSchema = z.object({ completed: z.boolean(), source: z.enum(LESSON_COMPLETION_SOURCES) });
export type LessonCompletionInput = z.infer<typeof lessonCompletionSchema>;
export const feedbackSchema = z.object({
  /** Null/absent for end-of-course feedback. */
  sessionId: z.string().min(1).max(40).nullish(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).nullish(),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;
export const reminderPreferenceSchema = z.object({ emailReminders: z.boolean() });

/** Google Calendar "add event" link (no live link inside: it points at the course page). */
export function googleCalendarUrl(e: { title: string; startsAt: string; durationMin: number; details: string }): string {
  const start = new Date(e.startsAt);
  return googleCalendarLink({ title: e.title, start, end: new Date(start.getTime() + e.durationMin * 60_000), details: e.details });
}

/**
 * The student's private calendar subscription link (GET/POST /me/calendar-feed).
 * `url` is the https feed; calendar apps subscribe to its webcal:// form.
 */
export interface CalendarFeedDto {
  exists: boolean;
  url: string | null;
  createdAt: string | null;
  lastFetchedAt: string | null;
}
