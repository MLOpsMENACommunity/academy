import { z } from 'zod';
import { emailSchema } from './auth';
import { ADMIN_PERMISSIONS, LOCALES, type AdminPermission, type Role } from './enums';

/**
 * Admin permission presets. An ADMIN account has one or more; SUPER can do everything.
 *
 *   SUPER       everything, including the team (admins and their presets), settings and the audit log
 *   ACADEMIC    courses and their sessions, live sessions, assessments and grading, points and
 *               badges, certificates, course announcements, feedback, reviews
 *   COURSE_BUILDER  create and edit courses: details, sessions and lessons, videos, files and
 *               in-video questions, quizzes and assignments. No people: no applications, students,
 *               waiting lists, grades, or who a private course is shared with; no payments
 *   CONTENT     images, recordings and video links (course covers, session covers, speaker
 *               photos) through Admin → Media only: no student personal data
 *   ADMISSIONS  applications, students, enrolments, invites, waiting lists
 *   SPEAKERS    speaker profiles, speaker applications, slots and bookings, assigning speakers to courses
 *   FINANCE     payments. Money (payments, amounts, receipts, coupons) is shown to FINANCE and
 *               SUPER only: ADMISSIONS sees an application's status, never what was paid
 *   ANALYTICS   site analytics: visitors, page views, course funnel up to the payment page, the
 *               signed-in people behind them, click heatmaps. EXCLUSIVE: SUPER does not include
 *               it, and only one account may hold it (a database index enforces it).
 *   TEAM_PAYMENTS  the community team's payment details (InstaPay, bank, Vodafone Cash), stored
 *               encrypted. EXCLUSIVE: SUPER does not include it; give it to each admin by name.
 *
 * The API is the gate (@AdminCan on every admin route, checked against the database on every
 * request); the web app only hides what an admin can't use.
 */

/** Anything with a role and (for admins) permissions: the signed-in user, a /auth/me response. */
export interface PermissionHolder {
  role: Role;
  adminPermissions?: readonly AdminPermission[] | null;
}

/**
 * Presets that SUPER does not include: only an account given the preset itself has it. Site
 * analytics shows every visitor's journey, so the academy keeps it to one dedicated account;
 * team payment details are money data, so each admin who needs them gets TEAM_PAYMENTS by name.
 */
export const EXCLUSIVE_ADMIN_PERMISSIONS = ['ANALYTICS', 'TEAM_PAYMENTS'] as const satisfies readonly AdminPermission[];
const isExclusive = (p: AdminPermission) => (EXCLUSIVE_ADMIN_PERMISSIONS as readonly AdminPermission[]).includes(p);

/**
 * True for an ADMIN with SUPER or any of `allowed`. An empty `allowed` means SUPER only. When
 * every allowed preset is exclusive (ANALYTICS, TEAM_PAYMENTS), SUPER is not enough: the preset itself is needed.
 */
export function hasAdminPermission(user: PermissionHolder | null | undefined, allowed: readonly AdminPermission[]): boolean {
  if (!user || user.role !== 'ADMIN') return false;
  const mine = user.adminPermissions ?? [];
  if (allowed.length && allowed.every(isExclusive)) return allowed.some((p) => mine.includes(p));
  return mine.includes('SUPER') || allowed.some((p) => mine.includes(p));
}

/**
 * Money (payments, amounts, receipts, coupons) is for FINANCE and SUPER only. Other presets that
 * touch applications or courses (ADMISSIONS, ACADEMIC) see an application's status, never what
 * anyone paid; the API leaves those fields out for them.
 */
export const PAYMENT_ADMIN_PERMISSIONS = ['FINANCE'] as const satisfies readonly AdminPermission[];
export function canSeePayments(user: PermissionHolder | null | undefined): boolean {
  return hasAdminPermission(user, PAYMENT_ADMIN_PERMISSIONS);
}

/**
 * Presets that see the people in a course (applications, students, who a private course is shared
 * with). COURSE_BUILDER is not one: it builds courses without seeing anyone in them.
 */
export const COURSE_PEOPLE_ADMIN_PERMISSIONS = ['ACADEMIC', 'ADMISSIONS', 'FINANCE'] as const satisfies readonly AdminPermission[];
export function seesCourseStudents(user: PermissionHolder | null | undefined): boolean {
  return hasAdminPermission(user, COURSE_PEOPLE_ADMIN_PERMISSIONS);
}

/** Sections of the admin panel, in nav order, and who sees each. */
export const ADMIN_NAV_ITEMS = [
  { key: 'dashboard', permissions: ['ADMISSIONS', 'ACADEMIC', 'FINANCE'] },
  { key: 'payments', permissions: ['FINANCE'] },
  { key: 'applications', permissions: ['ADMISSIONS'] },
  { key: 'students', permissions: ['ADMISSIONS'] },
  // Student analytics for outsourcing: super admins only.
  { key: 'talents', permissions: [] },
  // Site analytics and heatmaps: only the one ANALYTICS account (not even SUPER).
  { key: 'analytics', permissions: ['ANALYTICS'] },
  { key: 'points', permissions: ['ACADEMIC'] },
  // Cohort challenges and their review queue (they award badges and points).
  { key: 'challenges', permissions: ['ACADEMIC'] },
  // The placement test's question bank (domains, levels, coverage).
  { key: 'placement', permissions: ['ACADEMIC'] },
  // Certificates issued before the academy (import); per-course issuing is in each course's tab.
  { key: 'certificates', permissions: ['ACADEMIC'] },
  { key: 'courses', permissions: ['ACADEMIC', 'ADMISSIONS', 'FINANCE', 'COURSE_BUILDER'] },
  // Students' ratings and reviews of every course, to approve before they're public.
  { key: 'reviews', permissions: ['ACADEMIC'] },
  { key: 'sessions', permissions: ['ACADEMIC'] },
  { key: 'speakers', permissions: ['SPEAKERS'] },
  { key: 'consultations', permissions: ['SPEAKERS', 'FINANCE'] },
  { key: 'media', permissions: ['CONTENT'] },
  { key: 'team', permissions: ['SUPER'] },
  // The community team's payment details: only admins given TEAM_PAYMENTS (not even SUPER).
  { key: 'team-payments', permissions: ['TEAM_PAYMENTS'] },
  { key: 'settings', permissions: ['SUPER'] },
  { key: 'audit', permissions: ['SUPER'] },
] as const satisfies readonly { key: string; permissions: readonly AdminPermission[] }[];
export type AdminNavKey = (typeof ADMIN_NAV_ITEMS)[number]['key'];

/** The admin sections this user can open, in nav order. */
export function adminNavFor(user: PermissionHolder | null | undefined): AdminNavKey[] {
  return ADMIN_NAV_ITEMS.filter((i) => hasAdminPermission(user, i.permissions)).map((i) => i.key);
}

/** The nav section a path under /{locale}/admin belongs to ('' or '/' is the dashboard). */
export function adminSectionOf(subpath: string): AdminNavKey | null {
  const first = subpath.replace(/^\/+/, '').split(/[/?#]/)[0] ?? '';
  if (!first) return 'dashboard';
  return (ADMIN_NAV_ITEMS.find((i) => i.key === first)?.key as AdminNavKey | undefined) ?? null;
}

/** Tabs of Admin → Courses → {course}, and who sees each (the API checks the same). */
export const COURSE_TAB_PERMISSIONS = {
  details: ['ACADEMIC', 'COURSE_BUILDER'],
  staff: ['ACADEMIC'],
  questions: ['ACADEMIC', 'COURSE_BUILDER'],
  applications: ['ADMISSIONS'],
  sessions: ['ACADEMIC', 'COURSE_BUILDER'],
  attendance: ['ACADEMIC'],
  assessments: ['ACADEMIC', 'COURSE_BUILDER'],
  leaderboard: ['ACADEMIC'],
  enrolled: ['ADMISSIONS', 'ACADEMIC'],
  invites: ['ADMISSIONS'],
  coupons: ['FINANCE'],
  certificates: ['ACADEMIC'],
  announcements: ['ACADEMIC'],
  waitlist: ['ADMISSIONS'],
  feedback: ['ACADEMIC'],
  testimonials: ['ACADEMIC'],
  automation: ['ACADEMIC'],
} as const satisfies Record<string, readonly AdminPermission[]>;

// ------------------------------------------------------------------ Admin → Team

/** One or more presets, each once, in the canonical order. */
export const adminPermissionsSchema = z
  .array(z.enum(ADMIN_PERMISSIONS))
  .min(1, 'Choose at least one')
  .max(ADMIN_PERMISSIONS.length)
  .transform((list) => ADMIN_PERMISSIONS.filter((p) => list.includes(p)));

/**
 * "Add admin": an address that already has an account is promoted; a new one gets an account
 * and an email with a link to choose their own password (the same as "Add student").
 */
export const addAdminSchema = z.object({
  email: emailSchema,
  permissions: adminPermissionsSchema,
  /** Language of the welcome email for a new account. */
  locale: z.enum(LOCALES).default('en'),
  /** Optional, for a new account: prefills the profile's English name. */
  fullNameEn: z.string().trim().max(120).nullish().transform((v) => (v ? v : null)),
});
export type AddAdminInput = z.infer<typeof addAdminSchema>;

export const updateAdminSchema = z.object({ permissions: adminPermissionsSchema });
export type UpdateAdminInput = z.infer<typeof updateAdminSchema>;

export interface AdminTeamMemberDto {
  id: string;
  email: string;
  name: string | null;
  permissions: AdminPermission[];
  /** Has never signed in (e.g. invited, password not chosen yet). */
  pending: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AddAdminResultDto {
  member: AdminTeamMemberDto;
  /** 'promoted': an existing account became an admin; 'invited': a new account was created and emailed. */
  outcome: 'promoted' | 'invited';
}
