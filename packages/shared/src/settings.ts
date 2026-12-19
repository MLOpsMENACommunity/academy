import { z } from 'zod';

export const DEFAULT_SESSION_TEAM_EMAILS = [
  'aya@mlopsmena.com',
  'mariam@mlopsmena.com',
  'omarkhalil@mlopsmena.com',
  'mahmoud@mlopsmena.com',
] as const;
export const SESSION_TEAM_EMAILS_MAX = 20;

/** The session team's addresses: valid, lowercased, no duplicates, at most 20. */
export const sessionTeamEmailsSchema = z
  .array(z.string().trim().toLowerCase().email('Enter a valid email address').max(254))
  .max(SESSION_TEAM_EMAILS_MAX, `At most ${SESSION_TEAM_EMAILS_MAX} addresses`)
  .refine((list) => new Set(list).size === list.length, 'Each address can be listed once');

/**
 * The promotion banner at the top of every public page (e.g. the New Year offer). Shown while
 * `enabled` and inside its dates; the code (optional) gets a Copy button and the end date a
 * countdown.
 */
export const PROMO_TEXT_MAX = 160;
const promoDate = z.preprocess((v) => (v === '' || v === undefined ? null : v), z.string().datetime({ offset: true }).nullable());
export const promoBannerSchema = z
  .object({
    enabled: z.boolean().default(false),
    textEn: z.string().trim().max(PROMO_TEXT_MAX).default(''),
    textAr: z.string().trim().max(PROMO_TEXT_MAX).default(''),
    /** A coupon code to show (site-wide or per course); empty = none. */
    code: z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{2,31}$/, 'Use 3–32 letters, digits, - or _')]).default(''),
    /** Where the banner leads: a path on the site (/courses) or an https link. Empty = no link. */
    href: z.union([z.literal(''), z.string().trim().max(300).regex(/^(\/(?!\/)|https:\/\/)/, 'Use a path like /courses or an https:// link')]).default(''),
    startsAt: promoDate.default(null),
    endsAt: promoDate.default(null),
  })
  .superRefine((b, ctx) => {
    if (b.enabled && (!b.textEn || !b.textAr)) {
      ctx.addIssue({ code: 'custom', path: [b.textEn ? 'textAr' : 'textEn'], message: 'Write the banner in English and Arabic' });
    }
    if (b.startsAt && b.endsAt && new Date(b.endsAt) <= new Date(b.startsAt)) {
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'The end must be after the start' });
    }
  });
export type PromoBanner = z.infer<typeof promoBannerSchema>;

/** What public pages get: the banner while it runs, else null. */
export interface PublicPromoDto {
  textEn: string;
  textAr: string;
  code: string;
  href: string;
  endsAt: string | null;
}

export function activePromo(b: PromoBanner, now: Date = new Date()): PublicPromoDto | null {
  if (!b.enabled || !b.textEn || !b.textAr) return null;
  if (b.startsAt && new Date(b.startsAt) > now) return null;
  if (b.endsAt && new Date(b.endsAt) <= now) return null;
  return { textEn: b.textEn, textAr: b.textAr, code: b.code, href: b.href, endsAt: b.endsAt };
}

/** InstaPay links are https on InstaPay's own domains (ipn.eg, instapay.eg), so a typo can't send students elsewhere. */
export const INSTAPAY_LINK_HOSTS = ['ipn.eg', 'instapay.eg'] as const;
export function isInstapayLink(v: string): boolean {
  try {
    const u = new URL(v);
    const host = u.hostname.toLowerCase();
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && INSTAPAY_LINK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}
const instapayLinkSchema = z
  .string()
  .trim()
  .max(300)
  .refine(isInstapayLink, 'Paste the InstaPay payment link, e.g. https://ipn.eg/S/name/instapay/AbC123');

/** Admin-editable platform settings (stored as one row per key in `Setting`). */
export const settingsSchema = z.object({
  /** Empty = not offered. A payment method is shown to students only once its details are set. */
  instapayHandle: z.string().trim().max(100).default(''),
  instapayName: z.string().trim().max(100).default(''),
  /**
   * The InstaPay payment link (from the InstaPay app: Share → payment link, e.g.
   * https://ipn.eg/S/name/instapay/AbC123). Students tap it to open InstaPay with the address
   * filled in, and the payment pages show a QR code made from it. Empty = no link and no QR.
   */
  instapayLink: z.union([z.literal(''), instapayLinkSchema]).default(''),
  vodafoneCashNumber: z.string().trim().max(30).default(''),
  vodafoneCashName: z.string().trim().max(100).default(''),
  /** More wallets, offered for consultations (empty = not offered). */
  orangeCashNumber: z.string().trim().max(30).default(''),
  orangeCashName: z.string().trim().max(100).default(''),
  etisalatCashNumber: z.string().trim().max(30).default(''),
  etisalatCashName: z.string().trim().max(100).default(''),
  /**
   * The one human contact address, shown on the contact and policy pages and in payment help.
   * Empty = not shown (pages point to the community channels instead). Must be a real,
   * monitored inbox.
   */
  supportEmail: z.union([z.literal(''), z.string().trim().toLowerCase().email().max(254)]).default(''),
  /** WhatsApp number for payment questions, e.g. +201001234567. Empty = not shown. */
  supportWhatsapp: z.union([z.literal(''), z.string().trim().regex(/^\+?[0-9 ()-]{7,24}$/, 'Use an international number, e.g. +20 100 123 4567')]).default(''),
  /** Minutes before a session starts when the live link becomes visible. */
  liveLinkRevealMinutes: z.number().int().min(0).max(24 * 60).default(60),
  /** Payment screenshots and CVs older than this are deleted (records are kept). */
  screenshotRetentionDays: z.number().int().min(1).max(3650).default(180),
  /** Points for marking a course session as done (taken back if it's unmarked). */
  sessionCompletedPoints: z.number().int().min(0).max(1000).default(5),
  /** Bonus points when a course certificate is issued. */
  certificatePoints: z.number().int().min(0).max(10000).default(50),
  /**
   * The largest single points entry (either sign) a teaching speaker can add, set or remove.
   * Admins can go to ±10,000.
   */
  speakerPointsCap: z.number().int().min(1).max(10000).default(100),
  /**
   * Who hears about speaker bookings and cancellations (one email each). Admin only:
   * never part of the public settings.
   */
  sessionTeamEmails: sessionTeamEmailsSchema.default([...DEFAULT_SESSION_TEAM_EMAILS]),
  /** How many upcoming booked slots one speaker can hold at a time. */
  speakerMaxOpenBookings: z.number().int().min(1).max(10).default(2),
  /** Speakers can cancel a booking until this many days before it starts. */
  speakerCancelDays: z.number().int().min(0).max(60).default(3),
  /** The academy-wide leaderboard page (/leaderboard) is open to students. */
  academyBoard: z.boolean().default(true),
  /** Students can publish a public profile page (/u/{handle}). */
  publicProfiles: z.boolean().default(true),
  /** The promotion banner (admin only here; pages read activePromo through GET /api/promo). */
  promoBanner: promoBannerSchema.default({}),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;
export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});
export const settingsUpdateSchema = settingsSchema.partial();
export type SettingsUpdate = z.infer<typeof settingsUpdateSchema>;

/**
 * Values that must never reach a page: empty, an old "[PLACEHOLDER]" default, or an
 * academy address known to have no inbox (older defaults; a saved settings form may
 * still hold them).
 */
const DEAD_EMAILS = ['academy@mlopsmena.com', 'admin@mlopsmena.com'];
export function realValue(v: string | null | undefined): string {
  const s = (v ?? '').trim();
  if (!s || s.includes('[PLACEHOLDER]') || DEAD_EMAILS.includes(s.toLowerCase())) return '';
  return s;
}

/**
 * The InstaPay payment link to show students: the link field, or else the InstaPay address field
 * when an admin pasted the link there. '' unless it is a valid InstaPay link.
 */
export function instapayLinkOf(s: { instapayLink?: string | null; instapayHandle?: string | null }): string {
  for (const v of [realValue(s.instapayLink), realValue(s.instapayHandle)]) if (v && isInstapayLink(v)) return v;
  return '';
}

/** The public support contacts, with unset or placeholder values removed. */
export interface PublicContactDto {
  supportEmail: string;
  supportWhatsapp: string;
}
export function publicContact(s: Pick<Settings, 'supportEmail' | 'supportWhatsapp'>): PublicContactDto {
  return { supportEmail: realValue(s.supportEmail), supportWhatsapp: realValue(s.supportWhatsapp) };
}

/** wa.me link for a WhatsApp number in any common format. */
export function whatsappUrl(number: string): string {
  return `https://wa.me/${number.replace(/\D/g, '')}`;
}
