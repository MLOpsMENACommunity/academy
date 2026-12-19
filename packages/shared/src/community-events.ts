import { z } from 'zod';
import {
  EVENT_KINDS,
  EVENT_MODES,
  type EventAttendanceSource,
  type EventKind,
  type EventMode,
} from './enums';
import type { PublicEventDto } from './events';
import { LINKEDIN_PROFILE_MESSAGE, normalizeLinkedinUrl } from './links';
import { MEDIA_PATH_RE } from './media';

/**
 * Community events: the Events section (/events), the venue QR check-in and its short form.
 * A community event is a LiveEvent with inEvents = true; plain live sessions stay under /sessions.
 */

/** http(s) links only; empty clears. */
const optionalLink = z
  .string()
  .trim()
  .url()
  .max(500)
  .regex(/^https?:\/\//i, 'Must be an http(s) URL')
  .nullish()
  .or(z.literal('').transform(() => null));

const optionalDate = z
  .union([z.literal('').transform(() => null), z.null(), z.coerce.date()])
  .optional();

/** A short key, stable once attendees picked it (letters, digits, dashes). */
const keySchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, digits and dashes only')
  .max(40);

export const eventTrackSchema = z.object({
  key: keySchema,
  en: z.string().trim().min(1).max(120),
  ar: z.string().trim().max(120).default(''),
});
export type EventTrack = z.infer<typeof eventTrackSchema>;

export const eventRubricItemSchema = z.object({
  key: keySchema,
  en: z.string().trim().min(1).max(160),
  ar: z.string().trim().max(160).default(''),
  points: z.coerce.number().int().min(0).max(1000),
  descriptionEn: z.string().trim().max(2000).default(''),
  descriptionAr: z.string().trim().max(2000).default(''),
});
export type EventRubricItem = z.infer<typeof eventRubricItemSchema>;

const uniqueKeys = (list: { key: string }[]) => new Set(list.map((x) => x.key)).size === list.length;

/**
 * The community-event fields of the admin session form. Every field may be left out: kept as
 * it is (so a client that doesn't know about them never clears them). The project data file and
 * the share background are uploaded through their own endpoints, never set here.
 */
export const communityEventFieldsSchema = z.object({
  inEvents: z.boolean().optional(),
  mode: z.enum(EVENT_MODES).optional(),
  kind: z
    .enum(EVENT_KINDS)
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null)),
  venueEn: z.string().trim().max(300).optional(),
  venueAr: z.string().trim().max(300).optional(),
  city: z.string().trim().max(120).optional(),
  venueMapUrl: optionalLink.optional(),
  partnerName: z.string().trim().max(160).optional(),
  tracks: z.array(eventTrackSchema).max(20).refine(uniqueKeys, 'Each track key can be used once').optional(),
  checkInOpensAt: optionalDate,
  checkInClosesAt: optionalDate,
  attendanceCertificate: z.boolean().optional(),
  projectEnabled: z.boolean().optional(),
  projectBriefEn: z.string().trim().max(50_000).optional(),
  projectBriefAr: z.string().trim().max(50_000).optional(),
  projectDeadline: optionalDate,
  projectRubric: z.array(eventRubricItemSchema).max(30).refine(uniqueKeys, 'Each rubric key can be used once').optional(),
  projectPassScore: z.coerce
    .number()
    .int()
    .min(0)
    .max(100_000)
    .nullish()
    .or(z.literal('').transform(() => null)),
  shareTemplate: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,40}$/, 'Lowercase letters, digits and dashes only')
    .optional(),
  shareTextEn: z.string().trim().max(300).optional(),
});
export type CommunityEventFields = z.infer<typeof communityEventFieldsSchema>;

/** The check-in window overrides must be in order. Used by the admin schema's refinement. */
export function checkInOverridesInvalid(e: { checkInOpensAt?: Date | null; checkInClosesAt?: Date | null }): boolean {
  return Boolean(e.checkInOpensAt && e.checkInClosesAt && e.checkInClosesAt.getTime() <= e.checkInOpensAt.getTime());
}

// ------------------------------------------------------------------ check-in window

/** Default window: 1 hour before the start until 3 hours after the end. */
export const CHECK_IN_OPENS_BEFORE_MS = 60 * 60_000;
export const CHECK_IN_CLOSES_AFTER_MS = 3 * 60 * 60_000;

export interface CheckInWindowInput {
  startsAt: Date;
  durationMin: number;
  checkInOpensAt?: Date | null;
  checkInClosesAt?: Date | null;
}

/** When check-in opens and closes: the team's overrides when set, otherwise the default window. */
export function checkInWindow(e: CheckInWindowInput): { opensAt: Date; closesAt: Date } {
  const end = e.startsAt.getTime() + e.durationMin * 60_000;
  return {
    opensAt: e.checkInOpensAt ?? new Date(e.startsAt.getTime() - CHECK_IN_OPENS_BEFORE_MS),
    closesAt: e.checkInClosesAt ?? new Date(end + CHECK_IN_CLOSES_AFTER_MS),
  };
}

/**
 * Why a check-in is or isn't possible right now.
 *   - OPEN: the code is right and we are inside the window.
 *   - INVALID_CODE: no code given, a wrong code, or the team closed check-in (no code set).
 *   - NOT_YET / CLOSED: the code is right but the window hasn't opened yet, or has passed.
 */
export const CHECK_IN_STATES = ['OPEN', 'INVALID_CODE', 'NOT_YET', 'CLOSED'] as const;
export type CheckInState = (typeof CHECK_IN_STATES)[number];

export function checkInState(
  e: CheckInWindowInput & { checkInCode: string | null; inEvents: boolean; status: string },
  code: string | null | undefined,
  now = new Date(),
  /** Constant-time comparison on the server; plain equality is enough for tests and the client. */
  equal: (a: string, b: string) => boolean = (a, b) => a === b,
): CheckInState {
  if (!e.inEvents || e.status !== 'PUBLISHED') return 'INVALID_CODE';
  const given = (code ?? '').trim();
  if (!e.checkInCode || !given || !equal(given, e.checkInCode)) return 'INVALID_CODE';
  const { opensAt, closesAt } = checkInWindow(e);
  if (now.getTime() < opensAt.getTime()) return 'NOT_YET';
  if (now.getTime() > closesAt.getTime()) return 'CLOSED';
  return 'OPEN';
}

/**
 * Who may write an attendance record:
 *   - a first check-in needs the venue code inside the window (state OPEN);
 *   - someone already checked in edits their own record any time, without the code.
 */
export function canWriteAttendance(state: CheckInState, alreadyCheckedIn: boolean, editing: boolean): boolean {
  if (editing) return alreadyCheckedIn;
  return state === 'OPEN';
}

// ------------------------------------------------------------------ the check-in form

/** Photo upload limit for the check-in form: same as other uploads (JPG, PNG or WebP). */
export const EVENT_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** Multipart sends strings: tracks arrive as "a,b" (or a JSON array). */
const tracksField = z.preprocess((v) => {
  if (Array.isArray(v)) return v;
  if (typeof v !== 'string') return v ?? [];
  const s = v.trim();
  if (!s) return [];
  if (s.startsWith('[')) {
    try {
      return JSON.parse(s) as unknown;
    } catch {
      return [s];
    }
  }
  return s.split(',');
}, z.array(z.string().trim().min(1).max(40)).max(20));

const boolField = z.preprocess((v) => v === true || v === 'true' || v === '1', z.boolean());

export const eventAttendanceInputSchema = z.object({
  fullName: z.string({ required_error: 'Required' }).trim().min(2, 'Required').max(120),
  /** Job title or university. */
  headline: z.string({ required_error: 'Required' }).trim().min(2, 'Required').max(160),
  linkedinUrl: z
    .string()
    .trim()
    .max(300)
    .nullish()
    .transform((v, ctx) => {
      if (!v) return null;
      const n = normalizeLinkedinUrl(v);
      if (!n) {
        ctx.addIssue({ code: 'custom', message: LINKEDIN_PROFILE_MESSAGE });
        return z.NEVER;
      }
      return n;
    }),
  tracks: tracksField.default([]),
  /** Edit only: drop the stored photo (a new upload replaces it anyway). */
  removePhoto: boolField.optional(),
});
export type EventAttendanceInput = z.infer<typeof eventAttendanceInputSchema>;

export const eventCheckInSchema = eventAttendanceInputSchema.extend({
  code: z.string({ required_error: 'Required' }).trim().min(1).max(64),
});
export type EventCheckInInput = z.infer<typeof eventCheckInSchema>;

/** Only the event's own track keys, once each, in the event's order. */
export function cleanTracks(picked: string[], eventTracks: { key: string }[]): string[] {
  const set = new Set(picked);
  return eventTracks.map((t) => t.key).filter((k) => set.has(k));
}

/** Reads LiveEvent.tracks (Json) defensively. */
export function readTracks(v: unknown): EventTrack[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    const r = eventTrackSchema.safeParse(x);
    return r.success ? [r.data] : [];
  });
}

export function readRubric(v: unknown): EventRubricItem[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    const r = eventRubricItemSchema.safeParse(x);
    return r.success ? [r.data] : [];
  });
}

/** Admin: add an existing account as an attendee. */
export const adminAddAttendeeSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  fullName: z.string().trim().max(120).optional(),
  headline: z.string().trim().max(160).optional(),
});
export type AdminAddAttendeeInput = z.infer<typeof adminAddAttendeeSchema>;

/** Admin: correct an attendee's form. */
export const adminEditAttendeeSchema = eventAttendanceInputSchema.omit({ removePhoto: true });
export type AdminEditAttendeeInput = z.infer<typeof adminEditAttendeeSchema>;

export const communityEventsQuerySchema = z.object({
  mode: z
    .string()
    .optional()
    .transform((v) => (v ? v.toUpperCase() : undefined))
    .pipe(z.enum(['ONLINE', 'OFFLINE']).optional()),
});

// ------------------------------------------------------------------ photo gallery

/** At most this many photos per event (a page stays quick to load). */
export const EVENT_PHOTOS_MAX = 120;

const caption = z.string().trim().max(200);

/** Admin: add uploaded photos (from /admin/media/upload) to an event's gallery, in this order. */
export const addEventPhotosSchema = z.object({
  urls: z
    .array(z.string().trim().regex(MEDIA_PATH_RE, 'Must be an uploaded image'))
    .min(1)
    .max(50),
});
export type AddEventPhotosInput = z.infer<typeof addEventPhotosSchema>;

/** Admin: a photo's captions and whether it is on the home page (a field left out is kept). */
export const updateEventPhotoSchema = z.object({ captionEn: caption.optional(), captionAr: caption.optional(), showOnHome: z.boolean().optional() });
export type UpdateEventPhotoInput = z.infer<typeof updateEventPhotoSchema>;

/** Admin: the gallery's new order (every photo id, once). */
export const reorderEventPhotosSchema = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(EVENT_PHOTOS_MAX) });
export type ReorderEventPhotosInput = z.infer<typeof reorderEventPhotosSchema>;

export interface EventPhotoDto {
  id: string;
  url: string;
  captionEn: string;
  captionAr: string;
  /** Also in the home page strip. */
  showOnHome: boolean;
}

/** At most this many photos in the home page strip (newest events first). */
export const HOME_EVENT_PHOTOS_MAX = 30;

/** A photo in the home page strip, with the event it links to. */
export interface HomeEventPhotoDto {
  id: string;
  url: string;
  captionEn: string;
  captionAr: string;
  eventSlug: string;
  eventTitleEn: string;
  eventTitleAr: string;
}

/** Admin → event → Photos. The main photo is the event's cover image. */
export interface AdminEventPhotosDto {
  coverImageUrl: string | null;
  photos: EventPhotoDto[];
}

/**
 * The event page's gallery: the main photo first (the cover, even when it is not one of the
 * uploaded photos; otherwise the first photo), then every other photo in order.
 */
export function galleryOrder(cover: string | null, photos: EventPhotoDto[]): { main: EventPhotoDto | null; rest: EventPhotoDto[] } {
  const i = cover ? photos.findIndex((p) => p.url === cover) : -1;
  if (i >= 0) return { main: photos[i]!, rest: photos.filter((_, j) => j !== i) };
  if (cover) return { main: { id: 'cover', url: cover, captionEn: '', captionAr: '', showOnHome: false }, rest: photos };
  return { main: photos[0] ?? null, rest: photos.slice(1) };
}

// ------------------------------------------------------------------ DTOs

/** A community event as the public sees it (never the check-in code). */
export interface CommunityEventDto extends PublicEventDto {
  inEvents: true;
  mode: EventMode;
  eventKind: EventKind | null;
  venueEn: string;
  venueAr: string;
  city: string;
  venueMapUrl: string | null;
  partnerName: string;
  tracks: EventTrack[];
  endsAt: string;
  hasProject: boolean;
  projectDeadline: string | null;
  /** The gallery in display order (the list endpoint leaves it empty and sets photoCount only). */
  photos: EventPhotoDto[];
  photoCount: number;
}

export interface EventAttendanceDto {
  fullName: string;
  headline: string;
  linkedinUrl: string | null;
  tracks: string[];
  hasPhoto: boolean;
  source: EventAttendanceSource;
  checkedInAt: string;
  updatedAt: string;
}

/** What the check-in page needs before showing the form. */
export interface CheckInStatusDto {
  state: CheckInState;
  opensAt: string;
  closesAt: string;
  event: Pick<CommunityEventDto, 'slug' | 'titleEn' | 'titleAr' | 'startsAt' | 'venueEn' | 'venueAr' | 'city' | 'tracks' | 'partnerName'>;
  /** Signed in only: their record, when they already checked in. */
  attendance: EventAttendanceDto | null;
}

export interface AdminAttendeeDto extends EventAttendanceDto {
  id: string;
  userId: string;
  email: string;
  /** A team (admin) account: it has no page in Admin → Students (it is managed in Admin → Team). */
  teamAccount: boolean;
}

/** Pass this to /events?mode=: a hybrid event shows in both tabs. */
export function modesFor(tab: 'ONLINE' | 'OFFLINE'): EventMode[] {
  return [tab, 'HYBRID'];
}
