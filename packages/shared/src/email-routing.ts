import { z } from 'zod';

/**
 * Email routing across free-tier providers (DEPLOY.md, "Email providers").
 *
 * Every email template is either `critical` (account access and security: it must arrive even
 * when the free quotas run out) or `normal` (everything else). Critical mail goes to Resend
 * first; normal mail to Brevo, then Mailjet. Cloudflare Email Sending stays available but is not
 * in the default chains (it needs the paid Workers plan).
 */
export type EmailPriority = 'critical' | 'normal';

/**
 * The priority of every template in apps/api/src/email/templates/catalog.tsx. The API checks at
 * compile time that this lists every template name (email.service.ts), so a new template can't
 * be forgotten here. An unknown name is treated as normal.
 */
export const EMAIL_TEMPLATE_PRIORITY = {
  // Account access and security: must always arrive.
  verifyEmail: 'critical',
  resetPassword: 'critical',
  securityNotice: 'critical',
  accountCreated: 'critical',
  accountDeleted: 'critical',
  speakerInvited: 'critical',
  // Everything else.
  adminAlert: 'normal',
  announcement: 'normal',
  applicationStatus: 'normal',
  assessmentDue: 'normal',
  assessmentGraded: 'normal',
  assessmentPublished: 'normal',
  automationMessage: 'normal',
  badgeAwarded: 'normal',
  certificateIssued: 'normal',
  consultationCancelled: 'normal',
  consultationConfirmed: 'normal',
  consultationGoogleExpired: 'normal',
  consultationNewBooking: 'normal',
  consultationPayment: 'normal',
  consultationReminder: 'normal',
  courseAdded: 'normal',
  courseInvite: 'normal',
  eventCancelled: 'normal',
  eventCertificateIssued: 'normal',
  eventProjectGraded: 'normal',
  eventRegistered: 'normal',
  eventReminder: 'normal',
  eventRescheduled: 'normal',
  feedbackPrompt: 'normal',
  profileReview: 'normal',
  qaAnswer: 'normal',
  sessionReminder: 'normal',
  speakerBookingConfirmed: 'normal',
  speakerBookingTeam: 'normal',
  speakerReviewed: 'normal',
  speakerSessionPublished: 'normal',
  studyPlanReminder: 'normal',
  waitlistJoined: 'normal',
  waitlistOpen: 'normal',
  waitlistOpenGuest: 'normal',
} as const satisfies Record<string, EmailPriority>;

export type EmailTemplateName = keyof typeof EMAIL_TEMPLATE_PRIORITY;

/** The priority of a template by name; unknown names are normal. */
export function emailPriority(templateName: string): EmailPriority {
  return Object.hasOwn(EMAIL_TEMPLATE_PRIORITY, templateName)
    ? EMAIL_TEMPLATE_PRIORITY[templateName as EmailTemplateName]
    : 'normal';
}

export const EMAIL_PROVIDERS = ['resend', 'brevo', 'mailjet', 'cloudflare'] as const;
export type EmailProviderName = (typeof EMAIL_PROVIDERS)[number];

/** Default order to try, per priority. Resend is kept for critical mail (its free tier is small). */
export const DEFAULT_EMAIL_CHAINS: Record<EmailPriority, readonly EmailProviderName[]> = {
  critical: ['resend', 'brevo', 'mailjet'],
  normal: ['brevo', 'mailjet'],
};

export interface EmailQuota {
  /** Sends per UTC day; null = no daily limit. */
  daily: number | null;
  /** Sends per UTC calendar month; null = no monthly limit. */
  monthly: number | null;
}

/** The providers' free tiers (Nov 2026). Brevo's monthly figure is a soft cap (300 × 30). */
export const DEFAULT_EMAIL_QUOTAS: Record<EmailProviderName, EmailQuota> = {
  resend: { daily: 100, monthly: 3000 },
  brevo: { daily: 300, monthly: 9000 },
  mailjet: { daily: 200, monthly: 6000 },
  cloudflare: { daily: null, monthly: 3000 },
};

/** Stop at this share of a limit, so a provider's own count (or a retry) never tips us over. */
export const EMAIL_QUOTA_SAFETY = 0.95;
/** Warn the team once a provider has used this share of its monthly limit. */
export const EMAIL_QUOTA_WARN = 0.8;

/** The highest count at which one more send is still allowed (limit × safety, rounded down). */
export function quotaCeiling(limit: number | null, safety = EMAIL_QUOTA_SAFETY): number {
  return limit === null ? Number.POSITIVE_INFINITY : Math.floor(limit * safety);
}

/** True when a provider that has already sent `daily`/`monthly` emails may send one more. */
export function hasQuotaLeft(used: { daily: number; monthly: number }, quota: EmailQuota, safety = EMAIL_QUOTA_SAFETY): boolean {
  return used.daily < quotaCeiling(quota.daily, safety) && used.monthly < quotaCeiling(quota.monthly, safety);
}

const providerName = z.enum(EMAIL_PROVIDERS);

/**
 * Parses a chain setting such as "resend,brevo,mailjet": known names, in order, without
 * duplicates. Throws on an unknown name so a typo fails at startup instead of silently.
 */
export function parseEmailChain(raw: string): EmailProviderName[] {
  const names = raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const out: EmailProviderName[] = [];
  for (const n of names) {
    const parsed = providerName.safeParse(n);
    if (!parsed.success) throw new Error(`Unknown email provider "${n}" (expected one of ${EMAIL_PROVIDERS.join(', ')})`);
    if (!out.includes(parsed.data)) out.push(parsed.data);
  }
  return out;
}

/**
 * Parses quota overrides such as "resend=100/3000,brevo=300/-": daily/monthly per provider,
 * "-" for no limit. Providers not listed keep their defaults.
 */
export function parseEmailQuotas(raw: string): Record<EmailProviderName, EmailQuota> {
  const out: Record<EmailProviderName, EmailQuota> = { ...DEFAULT_EMAIL_QUOTAS };
  for (const part of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = /^([a-z]+)=(\d+|-)\/(\d+|-)$/i.exec(part);
    if (!m) throw new Error(`Invalid email quota "${part}" (expected provider=daily/monthly, "-" for no limit)`);
    const name = providerName.safeParse(m[1]!.toLowerCase());
    if (!name.success) throw new Error(`Unknown email provider "${m[1]}" in EMAIL_QUOTAS`);
    const num = (v: string) => (v === '-' ? null : Number(v));
    out[name.data] = { daily: num(m[2]!), monthly: num(m[3]!) };
  }
  return out;
}

/** One provider's usage, for the admin summary. */
export interface EmailProviderUsage {
  provider: EmailProviderName;
  configured: boolean;
  today: number;
  month: number;
  quota: EmailQuota;
}
