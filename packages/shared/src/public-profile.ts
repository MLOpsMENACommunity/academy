import { z } from 'zod';
import type { Locale, Skill } from './enums';
import { skillLevelLabels } from './labels';

/**
 * A student's public page at /{locale}/u/{handle}: off until the student turns it on, and
 * only what they choose (photo, headline, bio, their profile links, certificates, badges,
 * points). Admins can hide one page, or turn the feature off for everyone.
 */
export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;
export const PUBLIC_HEADLINE_MAX = 120;
export const PUBLIC_BIO_MAX = 600;
/** Photos: JPG, PNG or WebP, up to 2 MB. */
export const PUBLIC_PHOTO_MAX_BYTES = 2 * 1024 * 1024;

/** Words that can't be a handle (site words, staff-looking names). */
export const RESERVED_HANDLES = new Set([
  'admin', 'administrator', 'academy', 'api', 'about', 'help', 'support', 'staff', 'team', 'mlops', 'mlopsmena', 'mlops-mena',
  'official', 'root', 'system', 'settings', 'login', 'logout', 'register', 'me', 'profile', 'u', 'user', 'users', 'null', 'undefined',
]);

/** Lower-case letters, digits and single hyphens inside, e.g. "aya-nasser". */
export const handleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(HANDLE_MIN, `At least ${HANDLE_MIN} characters`)
  .max(HANDLE_MAX, `At most ${HANDLE_MAX} characters`)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use letters a–z, digits and hyphens')
  .refine((h) => !RESERVED_HANDLES.has(h), 'This name is taken');

/** A handle suggestion from a name: "Aya Nasser" → "aya-nasser" (Latin letters only; may be empty). */
export function suggestHandle(name: string | null | undefined): string {
  const base = (name ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, HANDLE_MAX)
    .replace(/-+$/g, '');
  return base.length >= HANDLE_MIN && !RESERVED_HANDLES.has(base) ? base : '';
}

const text = (max: number) => z.string().trim().max(max).default('');

export const publicProfileUpdateSchema = z.object({
  enabled: z.boolean(),
  handle: handleSchema,
  headline: text(PUBLIC_HEADLINE_MAX),
  bio: text(PUBLIC_BIO_MAX),
  showLinks: z.boolean().default(true),
  showCertificates: z.boolean().default(true),
  showBadges: z.boolean().default(true),
  showPoints: z.boolean().default(true),
  /** The skills they rated in their profile (1–5) and the tools they use. Off until they turn it on: the ratings were asked "only to plan courses". */
  showSkills: z.boolean().default(false),
});
export type PublicProfileUpdate = z.infer<typeof publicProfileUpdateSchema>;

export const PUBLIC_LINK_KINDS = ['linkedin', 'github', 'website', 'kaggle', 'huggingface'] as const;
export type PublicLinkKind = (typeof PUBLIC_LINK_KINDS)[number];

export interface PublicProfileDto {
  handle: string;
  name: string;
  /** Their Arabic name, when they gave one (shown on Arabic pages). */
  nameAr: string | null;
  headline: string;
  bio: string;
  /** Changes when the photo changes (cache key); null = no photo. */
  photo: string | null;
  links: { kind: PublicLinkKind; url: string }[];
  certificates: { serial: string; courseTitleEn: string; courseTitleAr: string; issuedAt: string; grade: string | null }[] | null;
  badges: { code: string; icon: string; nameEn: string; nameAr: string; awardedAt: string }[] | null;
  points: number | null;
  /** Strongest first. Null when the student hides skills. */
  skills: { skill: Skill; level: number }[] | null;
  /** Tools they use in production (from their profile), when skills are shown. */
  tools: string[] | null;
  memberSince: string;
}

/** The owner's view of their page settings. */
export interface MyPublicProfileDto extends PublicProfileUpdate {
  /** False until the first save. */
  saved: boolean;
  photo: string | null;
  /** A suggestion for the first handle. */
  suggestedHandle: string;
  hiddenByAdmin: boolean;
  /** The feature is turned off for everyone (Admin → Settings). */
  featureOff: boolean;
}

export function publicProfilePath(locale: string, handle: string): string {
  return `/${locale}/u/${handle}`;
}

/** "Working" from "Working: used it in a real project": the short name of a 1–5 skill level. */
export function skillLevelShort(level: number, locale: Locale): string {
  const l = skillLevelLabels[Math.min(5, Math.max(1, Math.round(level))) as 1 | 2 | 3 | 4 | 5][locale];
  return l.split(/[:：]/)[0]!.trim();
}

/** Skills on a public page: rated ones only, strongest first, ties in the order they were given. */
export function publicSkills<T extends { level: number }>(rows: T[]): T[] {
  return rows
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.level >= 1)
    .sort((a, b) => b.r.level - a.r.level || a.i - b.i)
    .map(({ r }) => r);
}
