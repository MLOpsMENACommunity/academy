import { z } from 'zod';
import { CLIP_MAX_SEC } from './video-clip';
import { topicsSchema } from './archive';
import { youtubeId } from './learn';
import {
  APPLICATION_STATUSES,
  AREAS,
  CLOUD_PLATFORMS,
  COURSE_LANGUAGES,
  COURSE_LEVELS,
  COURSE_STATUSES,
  COURSE_TYPES,
  DELIVERY_PLATFORMS,
  EDUCATION_LEVELS,
  EMPLOYMENT_STATUSES,
  EXPERIENCE_RANGES,
  LOCALES,
  QUESTION_TYPES,
  RECORDINGS_PLATFORMS,
  type Role,
  SAVED_FILTER_SCOPES,
  SENIORITIES,
  SKILLS,
  TOPICS,
  WEEKLY_HOURS,
} from './enums';
import { ALL_COUNTRIES } from './countries';
import { faqItemSchema, includedSchema, localizedListSchema, localizedTextSchema, materialSchema, outlineModuleSchema, questionOptionSchema } from './course-content';
import { ADMIN_APPLICATION_EVENTS } from './state-machine';
import { audienceLevelsSchema, legacyCourseLevel, levelsFromLegacy } from './course';
import { emailSchema } from './auth';
import { linkedinProfileUrlSchema } from './links';
import { optionalImageUrlSchema } from './media';

// ------------------------------------------------------------------ filters

/** Query-string list: "a,b" or repeated params → string[]. */
const list = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (v === undefined ? undefined : (Array.isArray(v) ? v : v.split(',')).map((x) => x.trim()).filter(Boolean)))
    .pipe(z.array(z.enum(values)).max(values.length).optional());

const bool = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === 'true'));

/** "KUBERNETES:3,PYTHON:4" → [{ skill, min }]. */
const skillMins = z
  .string()
  .optional()
  .transform((v) =>
    (v ?? '')
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        const [skill, min] = p.split(':');
        return { skill, min: Number(min) };
      }),
  )
  .pipe(z.array(z.object({ skill: z.enum(SKILLS), min: z.number().int().min(1).max(5) })).max(SKILLS.length));

/** Profile-based filters shared by the applications table and the students directory. */
export const profileFilterSchema = z.object({
  q: z.string().trim().max(120).optional(),
  country: list(ALL_COUNTRIES),
  /** Minimum range (ordered enums: Y0_1 < … < Y10_PLUS). */
  experienceMin: z.enum(EXPERIENCE_RANGES).optional(),
  mlExperienceMin: z.enum(EXPERIENCE_RANGES).optional(),
  seniority: list(SENIORITIES),
  primaryArea: list(AREAS),
  /** Matches if any of these is among the student's secondary areas. */
  secondaryArea: list(AREAS),
  employmentStatus: list(EMPLOYMENT_STATUSES),
  educationLevel: list(EDUCATION_LEVELS),
  skills: skillMins,
  cloud: list(CLOUD_PLATFORMS),
  weeklyHoursMin: z.enum(WEEKLY_HOURS).optional(),
  topic: list(TOPICS),
  openToOpportunities: bool,
  shareWithPartners: bool,
});
export type ProfileFilter = z.infer<typeof profileFilterSchema>;

export const APPLICATION_SORTS = ['newest', 'oldest', 'name', 'experience'] as const;

export const applicationFilterSchema = profileFilterSchema.extend({
  courseId: z.string().max(40).optional(),
  status: list(APPLICATION_STATUSES),
  ref: z.string().trim().max(100).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  sort: z.enum(APPLICATION_SORTS).default('newest'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(10).max(200).default(50),
});
export type ApplicationFilter = z.infer<typeof applicationFilterSchema>;

export const studentFilterSchema = profileFilterSchema.extend({
  sort: z.enum(['newest', 'oldest', 'name', 'experience']).default('newest'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(10).max(200).default(50),
});
export type StudentFilter = z.infer<typeof studentFilterSchema>;

export const bulkTransitionSchema = z.object({
  // One page of results at most (pageSize ≤ 200), so a bulk request stays short.
  ids: z.array(z.string().min(1).max(40)).min(1).max(200),
  event: z.enum(ADMIN_APPLICATION_EVENTS),
  reason: z.string().trim().max(1000).optional(),
});

export const adminNoteSchema = z.object({ body: z.string().trim().min(1).max(4000) });

export const savedFilterSchema = z.object({
  scope: z.enum(SAVED_FILTER_SCOPES),
  name: z.string().trim().min(1).max(80),
  /** The query string of the filtered view, e.g. "country=EG,SA&experienceMin=Y5_10". */
  query: z.string().max(2000),
});

export const driveAccessSchema = z.object({ granted: z.boolean() });

/**
 * Automatic Drive sharing for a course: off (no service account), no_folder (no folder link),
 * no_access (folder not shared with the service account), cannot_share (shared, but not as
 * Editor), error (Google didn't answer) or ready.
 */
export const DRIVE_SHARING_STATES = ['off', 'no_folder', 'no_access', 'cannot_share', 'error', 'ready'] as const;
export type DriveSharingState = (typeof DRIVE_SHARING_STATES)[number];

export interface DriveSharingStatusDto {
  state: DriveSharingState;
  /** The service account's address: share the course folder with it as Editor. */
  account: string | null;
  folderName: string | null;
}

// ------------------------------------------------------------------ course editing

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, digits and dashes only')
  .max(80);
/** Links students click: http(s) only (no javascript:, data:, …). */
const optionalUrl = z
  .string()
  .trim()
  .url()
  .max(500)
  .regex(/^https?:\/\//i, 'Must be an http(s) URL')
  .nullish()
  .or(z.literal('').transform(() => null));
/** A YouTube video link (it plays in place on the course page), or empty. */
const optionalYoutubeUrl = optionalUrl.refine((u) => !u || youtubeId(u) !== null, 'Must be a YouTube video link');
const optionalDate = z.coerce.date().nullish().or(z.literal('').transform(() => null));
/** A photo: an http(s) URL, or a file the site serves itself (e.g. /speakers/name.webp, or an upload at /api/media/…). */
const optionalImage = z
  .string()
  .trim()
  .max(500)
  .regex(/^(https?:\/\/[^\s]+|\/(?!\/)[\w./-]+)$/i, 'Must be an http(s) URL or a /path on this site')
  .nullish()
  .or(z.literal('').transform(() => null));

/** A private course is shown only to these accounts: at most this many addresses. */
export const MAX_COURSE_VISIBLE_EMAILS = 50;

/**
 * "Visible only to these accounts" (Course.visibleToEmails): email addresses, trimmed,
 * lower-cased and de-duplicated. Empty means a normal public course. The form sends one
 * address per line; the list may come as an array or as that text.
 */
export const courseVisibleEmailsSchema = z
  .union([z.array(z.string().max(320)).max(500), z.string().max(50_000)])
  .transform((v) => [...new Set((typeof v === 'string' ? v.split(/[\s,;]+/) : v).map((e) => e.trim().toLowerCase()).filter(Boolean))])
  .pipe(
    z
      .array(z.string().email('Not an email address').max(254))
      .max(MAX_COURSE_VISIBLE_EMAILS, `At most ${MAX_COURSE_VISIBLE_EMAILS} addresses`),
  );

export const courseInputSchema = z
  .object({
    slug,
    titleEn: z.string().trim().min(2).max(160),
    // Arabic can wait while the course is a draft; it's required before it goes public (see below).
    titleAr: z.string().trim().max(160),
    shortDescriptionEn: z.string().trim().min(10).max(400),
    shortDescriptionAr: z.string().trim().max(400),
    longDescriptionEn: z.string().trim().max(20_000),
    longDescriptionAr: z.string().trim().max(20_000),
    type: z.enum(COURSE_TYPES),
    price: z.coerce.number().int().min(0).max(1_000_000),
    currency: z.string().trim().length(3).toUpperCase().default('EGP'),
    requiresApproval: z.boolean(),
    capacity: z.coerce.number().int().min(1).max(100_000).nullish().or(z.literal('').transform(() => null)),
    status: z.enum(COURSE_STATUSES),
    /** Who the course is for (Junior, Mid, Senior, Lead); none means all levels. */
    levels: audienceLevelsSchema.optional(),
    /** Show the levels as steps up: "Mid to Senior · Senior to Lead". */
    levelProgression: z.boolean().default(false),
    /**
     * Deprecated single level, still accepted from older clients: used only when `levels` is
     * left out. The stored value is always derived from `levels`.
     */
    level: z.enum(COURSE_LEVELS).optional(),
    language: z.enum(COURSE_LANGUAGES),
    startDate: optionalDate,
    applicationsOpenAt: optionalDate,
    applicationDeadline: optionalDate,
    durationWeeks: z.coerce.number().int().min(1).max(104).nullish().or(z.literal('').transform(() => null)),
    hoursPerWeek: z.coerce.number().int().min(1).max(60).nullish().or(z.literal('').transform(() => null)),
    /** An http(s) URL or an uploaded image (/api/media/…). */
    coverImageUrl: optionalImageUrlSchema,
    /** A short YouTube intro ("what this course covers"): the course page header plays it instead of the banner. */
    introVideoUrl: optionalYoutubeUrl.optional(),
    targetAudience: localizedTextSchema,
    notFor: localizedTextSchema,
    preparation: z.object({ en: z.string().trim().max(10_000), ar: z.string().trim().max(10_000) }).default({ en: '', ar: '' }),
    learningOutcomes: localizedListSchema,
    prerequisites: localizedListSchema,
    outline: z.array(outlineModuleSchema).max(50),
    faq: z.array(faqItemSchema).max(50),
    included: includedSchema,
    deliveryPlatform: z.enum(DELIVERY_PLATFORMS),
    recordingsPlatform: z.enum(RECORDINGS_PLATFORMS),
    driveFolderUrl: optionalUrl,
    youtubePlaylistUrl: optionalUrl,
    instructorIds: z.array(z.string().min(1).max(40)).max(10).default([]),
    topics: topicsSchema.default([]),
    cohortNumber: z.coerce.number().int().min(1).max(999).nullish().or(z.literal('').transform(() => null)),
    endDate: optionalDate,
    externalPlatform: z.string().trim().max(80).nullish().or(z.literal('').transform(() => null)),
    externalUrl: optionalUrl,
    publicRecordings: z.boolean().default(false),
    /** Video lessons at the student's own pace, with an automatic attendance certificate. */
    selfPaced: z.boolean().default(false),
    /** Course page and cards show "N students enrolled" (the number only). */
    showEnrolledCount: z.boolean().default(true),
    /** Private course: only these accounts see it (admin-only data, never in public DTOs). Empty: public. */
    visibleToEmails: courseVisibleEmailsSchema.default([]),
  })
  .superRefine((c, ctx) => {
    if (c.status !== 'DRAFT' && c.status !== 'ARCHIVED') {
      if (c.titleAr.length < 2) ctx.addIssue({ code: 'custom', path: ['titleAr'], message: 'Arabic title is required to publish' });
      if (c.shortDescriptionAr.length < 10) {
        ctx.addIssue({ code: 'custom', path: ['shortDescriptionAr'], message: 'Arabic description is required to publish' });
      }
    }
    // Paid courses need a price while applications are open; other statuses can wait or no longer need it.
    if (c.type === 'PAID' && c.price <= 0 && c.status === 'OPEN') ctx.addIssue({ code: 'custom', path: ['price'], message: 'Paid courses need a price' });
    if (c.type === 'FREE' && c.price !== 0) ctx.addIssue({ code: 'custom', path: ['price'], message: 'Free courses have price 0' });
    // Self-paced (recorded) courses can be free or paid: students enrol (or pay) at once, with no approval step.
    // Drive recordings can't be tracked, so the lessons must be videos the player can follow.
    if (c.selfPaced && c.requiresApproval) {
      ctx.addIssue({ code: 'custom', path: ['selfPaced'], message: 'Self-paced courses have no approval step' });
    }
    if (c.selfPaced && c.recordingsPlatform === 'GOOGLE_DRIVE') {
      ctx.addIssue({ code: 'custom', path: ['recordingsPlatform'], message: 'Self-paced lessons must be YouTube videos, not a Drive folder' });
    }
    // Recordings are enrolled-only; only a free course with YouTube recordings may show them to everyone.
    if (c.publicRecordings && (c.type !== 'FREE' || c.recordingsPlatform !== 'YOUTUBE')) {
      ctx.addIssue({ code: 'custom', path: ['publicRecordings'], message: 'Only free courses with YouTube recordings can make them public' });
    }
    if (c.driveFolderUrl && !/^https:\/\/drive\.google\.com\//.test(c.driveFolderUrl)) {
      ctx.addIssue({ code: 'custom', path: ['driveFolderUrl'], message: 'Must be a drive.google.com link' });
    }
  })
  .transform(({ levels, level, ...c }) => {
    const ls = levels ?? (level ? levelsFromLegacy(level) : []);
    return { ...c, levels: ls, level: legacyCourseLevel(ls) };
  });
export type CourseInput = z.infer<typeof courseInputSchema>;
/** What a client sends (levels or, from older clients, level). */
export type CourseInputRaw = z.input<typeof courseInputSchema>;

export const questionInputSchema = z
  .object({
    id: z.string().max(40).optional(),
    type: z.enum(QUESTION_TYPES),
    labelEn: z.string().trim().min(2).max(300),
    labelAr: z.string().trim().min(2).max(300),
    helpEn: z.string().trim().max(500).nullish(),
    helpAr: z.string().trim().max(500).nullish(),
    options: z.array(questionOptionSchema).max(30).nullish(),
    required: z.boolean(),
  })
  .superRefine((q, ctx) => {
    const needs = q.type === 'SINGLE_SELECT' || q.type === 'MULTI_SELECT';
    if (needs && (q.options?.length ?? 0) < 2) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Add at least two options' });
    if (needs && new Set(q.options!.map((o) => o.value)).size !== q.options!.length) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Option values must be unique' });
    }
  });
export const questionsInputSchema = z.object({ questions: z.array(questionInputSchema).max(40) });
export type QuestionInput = z.infer<typeof questionInputSchema>;

/** A session's fields; sessionInputSchema adds the rules between them. */
export const sessionFieldsSchema = z.object({
  titleEn: z.string().trim().min(2).max(200),
  titleAr: z.string().trim().min(2).max(200),
  descriptionEn: z.string().trim().max(2000).nullish(),
  descriptionAr: z.string().trim().max(2000).nullish(),
  startsAt: z.coerce.date(),
  /** At least 15 minutes, except a reading lesson's, which the server sets to its reading time. */
  durationMin: z.coerce.number().int().min(1).max(600),
  liveUrl: optionalUrl,
  recordingUrl: optionalUrl,
  assignmentUrl: optionalUrl,
  /** Self-paced courses: this video doesn't count toward the certificate. */
  optional: z.boolean().default(false),
  /** A free sample lesson: anyone can watch or read it from the course page (YouTube or reading lessons). */
  freePreview: z.boolean().default(false),
  /** The course outline module this lesson belongs to (1-based); null: none. */
  module: z.coerce.number().int().min(1).max(50).nullish().or(z.literal('').transform(() => null)),
  /**
   * Self-paced video lessons: play only this part of the video, in seconds (video-clip.ts). Null:
   * from the start / to the end. With an end, the lesson's length is the part's length.
   */
  videoStartSec: z.coerce.number().int().min(0).max(CLIP_MAX_SEC).nullish(),
  videoEndSec: z.coerce.number().int().min(1).max(CLIP_MAX_SEC).nullish(),
  materials: z.array(materialSchema).max(20).default([]),
  topics: topicsSchema.default([]),
  /** Self-paced courses: a reading lesson's text in Markdown (no video). Arabic falls back to English. */
  readingEn: z.string().trim().max(50_000).nullish().transform((v) => v || null),
  readingAr: z.string().trim().max(50_000).nullish().transform((v) => v || null),
});
export const sessionInputSchema = sessionFieldsSchema
  .refine((s) => Boolean(s.readingEn) || s.videoEndSec != null || s.durationMin >= 15, { path: ['durationMin'], message: 'At least 15 minutes' })
  .refine((s) => s.videoEndSec == null || s.videoEndSec >= (s.videoStartSec ?? 0) + 60, { path: ['videoEndSec'], message: 'The part must end at least a minute after it starts' })
  .refine((s) => !s.readingEn || (s.videoStartSec == null && s.videoEndSec == null), { path: ['videoStartSec'], message: 'A reading lesson has no video part' })
  .refine((s) => !s.readingAr || s.readingEn, { path: ['readingEn'], message: 'Write the English text too' })
  .refine((s) => !s.readingEn || !s.recordingUrl, { path: ['readingEn'], message: 'A reading lesson has no video: remove the recording link or the text' });
export type SessionInput = z.infer<typeof sessionInputSchema>;
/** Create several sessions at once (e.g. "every Sunday for 6 weeks"). */
export const sessionsBulkSchema = z.object({ sessions: z.array(sessionInputSchema).min(1).max(52) });
export const duplicateCourseSchema = z.object({ slug, titleEn: z.string().trim().min(2).max(160) });
/** A message to a course's students: email + in-app notification. Arabic falls back to English. */
export const announcementSchema = z.object({
  subjectEn: z.string().trim().min(2).max(150),
  subjectAr: z.string().trim().max(150).default(''),
  bodyEn: z.string().trim().min(2).max(5000),
  bodyAr: z.string().trim().max(5000).default(''),
  statuses: z.array(z.enum(APPLICATION_STATUSES)).min(1).max(APPLICATION_STATUSES.length).default(['ENROLLED']),
  /** Generated by the client per send: a retried request can't send twice. */
  idempotencyKey: z.string().regex(/^[\w-]{16,64}$/),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;
export const announcementAudienceSchema = z.object({ statuses: list(APPLICATION_STATUSES).pipe(z.array(z.enum(APPLICATION_STATUSES)).min(1)) });

/**
 * "Add your Telegram username": an announcement to a course's enrolled students whose profile has none.
 * Stored with this marker in place of statuses; its email and notification open the profile's community step.
 */
export const TELEGRAM_REQUEST_MARKER = 'TELEGRAM_MISSING';
export const TELEGRAM_REQUEST_LINK = '/profile?tab=community';
export const telegramRequestSchema = z.object({ idempotencyKey: z.string().regex(/^[\w-]{16,64}$/) });
export type TelegramRequestInput = z.infer<typeof telegramRequestSchema>;

export const sessionOrderSchema = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(200) });

/** An instructor or speaker (one person, public page at /speakers/{slug}). */
export const instructorInputSchema = z.object({
  /** Generated from the name when left empty. */
  slug: slug.nullish().or(z.literal('').transform(() => null)),
  name: z.string().trim().min(2).max(120),
  nameAr: z.string().trim().max(120).nullish(),
  // Empty when unknown: pages then show the name only (never a made-up title).
  titleEn: z.string().trim().max(160).default('').refine((v) => v.length !== 1, 'Too short'),
  titleAr: z.string().trim().max(160).nullish(),
  // Speakers of a single talk often have no bio yet: the page then shows name, title and sessions.
  bioEn: z.string().trim().max(4000).default(''),
  bioAr: z.string().trim().max(4000).nullish(),
  photoUrl: optionalImage,
  /** Required: every instructor and speaker page links to their LinkedIn profile. Stored without ?utm_… */
  linkedinUrl: linkedinProfileUrlSchema,
  githubUrl: optionalUrl,
  /** Listed on /speakers even before they have a public course or session. Left out: unchanged (false when new). */
  showOnSpeakersPage: z.boolean().optional(),
  /** Place on the home page and /speakers (1 = first). Empty: after the ordered ones. Left out: unchanged. */
  featuredOrder: z
    .union([z.number().int().min(1).max(999), z.literal('').transform(() => null), z.null()])
    .optional(),
});
export type InstructorInput = z.infer<typeof instructorInputSchema>;

// ------------------------------------------------------------------ admin: accounts

/**
 * "Add student": the team creates a student account for an email address. Nobody sets a
 * password for them: they get an email with a link to choose their own (a password-reset
 * link, which also confirms the address), then complete their profile.
 */
export const addStudentSchema = z.object({
  email: emailSchema,
  /** Language of the welcome email (and the account's default). */
  locale: z.enum(LOCALES).default('en'),
  /** Optional: prefills the profile's English name. */
  fullNameEn: z.string().trim().max(120).nullish().transform((v) => (v ? v : null)),
});
export type AddStudentInput = z.infer<typeof addStudentSchema>;

/**
 * Admin → Speakers → {speaker} → Account: who signs in as this speaker. A new address gets a
 * speaker account and a "choose your password" email; an existing account (email confirmed) is
 * linked, and a student account becomes a speaker. Either way it teaches the profile's courses.
 */
export const speakerAccountSchema = z.object({
  email: emailSchema,
  /** Language of the invitation email (and a new account's default). */
  locale: z.enum(LOCALES).default('en'),
});
export type SpeakerAccountInput = z.infer<typeof speakerAccountSchema>;

/** The account behind a speaker profile. */
export interface SpeakerAccountDto {
  id: string;
  email: string;
  role: Role;
  /** Never signed in yet (an invitation still waiting). */
  pending: boolean;
}

export interface SpeakerAccountResultDto {
  /** 'invited': a new account was created and emailed; 'linked': an existing account was linked. */
  outcome: 'invited' | 'linked';
  account: SpeakerAccountDto;
}

/** Typed confirmation for destructive admin actions: the account's email address, or the speaker's name. */
export const typedConfirmSchema = z.object({ confirm: z.string().trim().min(1, 'Type it to confirm').max(320) });

/** True when the typed confirmation matches (case and surrounding spaces don't matter). */
export function confirmMatches(typed: string, expected: string): boolean {
  return typed.trim().toLowerCase() === expected.trim().toLowerCase();
}

// ------------------------------------------------------------------ CSV

/** One CSV cell, quoted, with spreadsheet formula injection neutralised. */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : Array.isArray(value) ? value.join('; ') : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  // BOM so Excel opens UTF-8 (Arabic names) correctly.
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
