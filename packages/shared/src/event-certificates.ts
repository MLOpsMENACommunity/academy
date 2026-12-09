import { z } from 'zod';
import type { CertificateKind, EventKind, EventMode, EventProjectStatus } from './enums';
import type { MyCertificateDto } from './certificates';

/**
 * Community events (/events): the certificates an attendee can earn (Certificate of Attendance,
 * Certificate of Completion after a passing final project) and the final project itself.
 * Pure rules shared by the API, the web app and the tests.
 */

// ------------------------------------------------------------------ the rubric

/** One criterion of an event's final-project rubric (LiveEvent.projectRubric). */
export interface EventRubricCriterion {
  key: string;
  en: string;
  ar: string;
  points: number;
  descriptionEn: string;
  descriptionAr: string;
}

/** The rubric as stored (JSON written by the admin event editor), keeping only well-formed criteria. */
export function parseEventRubric(json: unknown): EventRubricCriterion[] {
  if (!Array.isArray(json)) return [];
  const out: EventRubricCriterion[] = [];
  const seen = new Set<string>();
  for (const raw of json) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const key = typeof r.key === 'string' ? r.key.trim() : '';
    const points = typeof r.points === 'number' ? r.points : Number(r.points);
    if (!key || seen.has(key) || !Number.isInteger(points) || points < 0) continue;
    seen.add(key);
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    out.push({ key, en: str(r.en) || key, ar: str(r.ar) || str(r.en) || key, points, descriptionEn: str(r.descriptionEn), descriptionAr: str(r.descriptionAr) });
  }
  return out;
}

export const rubricMaxScore = (rubric: EventRubricCriterion[]): number => rubric.reduce((n, c) => n + c.points, 0);

export type RubricScoresResult = { ok: true; scores: Record<string, number>; total: number } | { ok: false; errors: { key: string; message: string }[] };

/**
 * Checks the points given per criterion: whole numbers from 0 to the criterion's points, only
 * criteria of the rubric, and (when `complete`, i.e. grading) every criterion scored.
 */
export function validateRubricScores(rubric: EventRubricCriterion[], scores: Record<string, unknown>, complete: boolean): RubricScoresResult {
  const errors: { key: string; message: string }[] = [];
  const byKey = new Map(rubric.map((c) => [c.key, c]));
  const clean: Record<string, number> = {};
  for (const [key, value] of Object.entries(scores)) {
    const c = byKey.get(key);
    if (!c) {
      errors.push({ key, message: 'Not a criterion of this rubric' });
      continue;
    }
    if (value === null || value === undefined || value === '') continue;
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isInteger(n) || n < 0 || n > c.points) {
      errors.push({ key, message: `A whole number from 0 to ${c.points}` });
      continue;
    }
    clean[key] = n;
  }
  if (complete) for (const c of rubric) if (!(c.key in clean) && !errors.some((e) => e.key === c.key)) errors.push({ key: c.key, message: 'Give points for every criterion' });
  if (errors.length) return { ok: false, errors };
  return { ok: true, scores: clean, total: Object.values(clean).reduce((n, v) => n + v, 0) };
}

// ------------------------------------------------------------------ eligibility

/**
 * The Certificate of Completion: a GRADED project whose score reaches the event's pass score
 * (exactly the pass score passes); with no pass score, any graded project.
 */
export function eventCompletionEligible(project: { status: EventProjectStatus; score: number | null } | null | undefined, passScore: number | null | undefined): boolean {
  if (!project || project.status !== 'GRADED') return false;
  if (passScore === null || passScore === undefined) return true;
  return project.score !== null && project.score >= passScore;
}

/** The final project accepts a new or edited submission: not graded, and before the deadline (or the team asked for changes). */
export function eventProjectOpen(
  submission: { status: EventProjectStatus } | null | undefined,
  deadline: Date | string | null | undefined,
  now = new Date(),
): boolean {
  if (submission?.status === 'GRADED') return false;
  if (submission?.status === 'CHANGES_REQUESTED') return true;
  return !deadline || now.getTime() <= new Date(deadline).getTime();
}

// ------------------------------------------------------------------ the line printed under the event's title

const KIND_NOUN: Record<EventKind, string> = {
  WORKSHOP: 'hands-on workshop',
  BOOTCAMP: 'bootcamp',
  CONFERENCE: 'conference',
  MEETUP: 'meetup',
  TALK: 'talk',
};

/** e.g. "10 December 2026" in Cairo time, like every date on a certificate. */
const dateEnCairo = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' });

const joinAnd = (list: string[]) => (list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/**
 * The certificate's description line (English only), e.g. "For attending the GDG Assiut hands-on
 * workshop, 10 December 2026, Badr University in Assiut." The completion line says the final
 * project was completed; tracks the attendee picked are added.
 */
export function eventCertificateLine(
  kind: CertificateKind,
  e: { kind: EventKind | null; mode: EventMode; partnerName: string; startsAt: Date | string; venueEn: string; city: string },
  trackNames: string[] = [],
): string {
  const noun = e.kind ? KIND_NOUN[e.kind] : 'event';
  const partner = e.partnerName.trim();
  const what = `the ${partner ? `${partner} ` : ''}${noun}`;
  const venue = e.mode === 'ONLINE' ? 'online' : [e.venueEn.trim(), e.city.trim()].filter((v, i, a) => v && !(i === 1 && a[0]!.toLowerCase().includes(v.toLowerCase()))).join(', ');
  const parts = [kind === 'COMPLETION' ? `For completing the final project of ${what}` : `For attending ${what}`, dateEnCairo(new Date(e.startsAt))];
  if (venue) parts.push(venue);
  let line = parts.join(', ');
  const tracks = trackNames.map((t) => t.trim()).filter(Boolean);
  if (tracks.length) line += ` (${tracks.length === 1 ? 'track' : 'tracks'}: ${joinAnd(tracks)})`;
  return `${line}.`;
}

// ------------------------------------------------------------------ input

/** Links: http(s) only. */
const httpUrl = z
  .string()
  .trim()
  .max(500)
  .url('Must be a link')
  .regex(/^https?:\/\//i, 'Must be an http(s) link');
const optionalHttpUrl = httpUrl.nullish().or(z.literal('').transform(() => null));

/** The attendee's final-project submission. */
export const eventProjectSubmitSchema = z.object({
  repoUrl: httpUrl,
  /** A Telegram bot link or a website chatbot. */
  demoUrl: optionalHttpUrl.transform((v) => v ?? null),
  /** e.g. the branch or repository of the no-LLM version. */
  extraUrl: optionalHttpUrl.transform((v) => v ?? null),
  notes: z.string().trim().max(2000).default(''),
});
export type EventProjectSubmitInput = z.infer<typeof eventProjectSubmitSchema>;

/** The team's grade. GRADED needs points for every criterion; CHANGES_REQUESTED needs feedback (and reopens the submission). */
export const eventProjectGradeSchema = z
  .object({
    status: z.enum(['GRADED', 'CHANGES_REQUESTED']),
    rubricScores: z.record(z.string().max(60), z.union([z.number(), z.null()])).default({}),
    feedback: z.string().trim().max(5000).default(''),
  })
  .refine((g) => g.status !== 'CHANGES_REQUESTED' || g.feedback.length >= 3, { path: ['feedback'], message: 'Say what to change' });
export type EventProjectGradeInput = z.infer<typeof eventProjectGradeSchema>;

export const MAX_BULK_EVENT_CERTIFICATES = 500;

/** Admin "Send now": every attendee without one (`all`), or the selected attendances. */
export const issueEventCertificatesSchema = z
  .object({
    kind: z.enum(['ATTENDANCE', 'COMPLETION']),
    all: z.boolean().default(false),
    attendanceIds: z.array(z.string().min(1).max(40)).max(MAX_BULK_EVENT_CERTIFICATES).default([]),
  })
  .refine((v) => v.all || v.attendanceIds.length > 0, { path: ['attendanceIds'], message: 'Choose at least one attendee' });
export type IssueEventCertificatesInput = z.infer<typeof issueEventCertificatesSchema>;

// ------------------------------------------------------------------ DTOs

export interface EventCertificateSummary {
  id: string;
  kind: CertificateKind;
  serial: string;
  issuedAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
}

export interface EventCertificateRosterRow {
  attendanceId: string;
  userId: string;
  /** The name typed at check-in: the one printed on the certificate. */
  name: string;
  email: string;
  headline: string;
  checkedInAt: string;
  project: { status: EventProjectStatus; score: number | null } | null;
  completionEligible: boolean;
  attendance: EventCertificateSummary | null;
  completion: EventCertificateSummary | null;
}

export interface EventCertificateRosterDto {
  event: { id: string; slug: string; titleEn: string; titleAr: string; projectEnabled: boolean; projectPassScore: number | null; maxScore: number };
  rows: EventCertificateRosterRow[];
  counts: { attendees: number; attendanceIssued: number; completionEligible: number; completionIssued: number; revoked: number };
}

/** NOT_ATTENDEE: not an attendance of this event; NOT_ELIGIBLE: completion without a passing graded project. */
export type EventIssueOutcome = 'ISSUED' | 'ALREADY_ISSUED' | 'REVOKED' | 'NOT_ATTENDEE' | 'NOT_ELIGIBLE' | 'NO_NAME';
export interface EventIssueResultDto {
  results: { attendanceId: string; outcome: EventIssueOutcome; serial?: string }[];
  issued: number;
}

export interface EventProjectSubmissionDto {
  repoUrl: string;
  demoUrl: string | null;
  extraUrl: string | null;
  notes: string;
  status: EventProjectStatus;
  rubricScores: Record<string, number>;
  score: number | null;
  feedback: string;
  submittedAt: string;
  gradedAt: string | null;
}

/** The final-project panel on the event page (attendees; admins preview it). */
export interface EventProjectDto {
  eventSlug: string;
  enabled: boolean;
  briefEn: string;
  briefAr: string;
  rubric: EventRubricCriterion[];
  maxScore: number;
  passScore: number | null;
  deadline: string | null;
  data: { name: string } | null;
  /** Whether a submission can be sent or edited now. */
  open: boolean;
  /** False for an admin previewing without an attendance. */
  attendee: boolean;
  submission: EventProjectSubmissionDto | null;
  /** The attendee's certificates for this event. */
  certificates: MyCertificateDto[];
}

export interface AdminEventProjectRow extends EventProjectSubmissionDto {
  id: string;
  attendanceId: string;
  name: string;
  email: string;
  completionEligible: boolean;
  completion: EventCertificateSummary | null;
}

export interface AdminEventProjectsDto {
  event: { id: string; slug: string; titleEn: string; titleAr: string; projectEnabled: boolean; rubric: EventRubricCriterion[]; maxScore: number; passScore: number | null; deadline: string | null };
  rows: AdminEventProjectRow[];
  counts: { submitted: number; changesRequested: number; graded: number; passing: number; attendees: number };
}
