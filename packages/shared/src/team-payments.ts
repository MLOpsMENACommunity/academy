import { z } from 'zod';

/**
 * Admin → Team payments: the community team's payment details (InstaPay, bank, Vodafone Cash),
 * for paying or reimbursing volunteers. Only admins given the TEAM_PAYMENTS preset see this
 * (SUPER does not include it). The API stores the three details encrypted and logs every
 * time someone opens them. The list never carries the details themselves, only which are set.
 *
 * One row per person, keyed by their @mlopsmena.com (work) address, so a re-import updates
 * instead of duplicating.
 */

export const TEAM_PAYMENT_FIELDS = ['instapay', 'bank', 'vodafoneCash'] as const;
export type TeamPaymentField = (typeof TEAM_PAYMENT_FIELDS)[number];

/** Most people a single import may carry. The team is about 40 people. */
export const TEAM_PAYMENTS_IMPORT_MAX = 500;

const detail = z
  .string()
  .trim()
  .max(200)
  .transform((v) => v || null)
  .nullable()
  .optional()
  .transform((v) => v ?? null);

export const teamPaymentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  instapay: detail,
  bank: detail,
  vodafoneCash: detail,
});
export type TeamPaymentInput = z.input<typeof teamPaymentSchema>;
export type TeamPayment = z.output<typeof teamPaymentSchema>;

export const teamPaymentsImportSchema = z.object({
  rows: z
    .array(teamPaymentSchema)
    .min(1)
    .max(TEAM_PAYMENTS_IMPORT_MAX)
    .refine((rows) => new Set(rows.map((r) => r.email)).size === rows.length, 'Each email once'),
});
export type TeamPaymentsImportInput = z.input<typeof teamPaymentsImportSchema>;

/**
 * The internal team site (internal.mlopsmena.com) asking for one person's details, server to
 * server with TEAM_LOOKUP_TOKEN: the person's emails (work and personal) and who is looking.
 */
export const teamPaymentLookupSchema = z.object({
  emails: z.array(z.string().trim().toLowerCase().email().max(254)).min(1).max(3),
  viewer: z.string().trim().toLowerCase().email().max(254),
});
export type TeamPaymentLookupInput = z.input<typeof teamPaymentLookupSchema>;
export type TeamPaymentLookupDto =
  | { found: false }
  | { found: true; name: string; instapay: string | null; bank: string | null; vodafoneCash: string | null; unreadable: boolean; updatedAt: string };

/** A row of the list: who, and which details are on file (never the details). */
export interface TeamPaymentSummaryDto {
  id: string;
  name: string;
  email: string;
  has: Record<TeamPaymentField, boolean>;
  updatedAt: string;
}

/** One person's details, decrypted. Opening this is logged. */
export interface TeamPaymentDetailDto extends TeamPaymentSummaryDto {
  instapay: string | null;
  bank: string | null;
  vodafoneCash: string | null;
  /** True when a stored detail could not be decrypted (the key was changed). */
  unreadable: boolean;
}

export interface TeamPaymentsImportResultDto {
  created: number;
  updated: number;
}

// ------------------------------------------------------------------ the team directory sheet

export interface TeamPaymentSheetResult {
  rows: TeamPayment[];
  /** Spreadsheet row numbers (1-based) that were skipped, and why. */
  errors: { row: number; reason: 'NO_EMAIL' | 'BAD_EMAIL' | 'DUPLICATE' }[];
  /** False when no header row with a name, an email and a payment column was found. */
  headerFound: boolean;
}

const norm = (v: string) => v.toLowerCase().replace(/[^a-z]/g, '');

/** Header cell → field. Matches the team directory ("Name", "MLOps MENA Email", "InstaPay Account", "Bank Name", "Vodafone Cash") and the template. */
function columnOf(cell: string): keyof TeamPayment | null {
  const h = norm(cell);
  if (!h) return null;
  if (h === 'name' || h === 'fullname') return 'name';
  if (h.includes('instapay')) return 'instapay';
  if (h.includes('vodafone')) return 'vodafoneCash';
  if (h.startsWith('bank')) return 'bank';
  if (h.includes('email') && !h.includes('personal')) return 'email';
  return null;
}

/** Rows that are labels in the directory, not people. */
const NOT_A_PERSON = /^(•|legend|example row|external team|\d+$)/i;

/**
 * Rows of the team directory's first sheet (or the template) → people with at least one
 * payment detail. The header row is found by its titles, so title rows above it are fine.
 * People with no payment detail are left out: there is nothing to store for them.
 */
export function parseTeamPaymentSheet(rows: string[][]): TeamPaymentSheetResult {
  const headerIndex = rows.findIndex((r) => {
    const cols = r.map((c) => columnOf(c ?? ''));
    return cols.includes('name') && cols.includes('email') && cols.some((c) => c && (TEAM_PAYMENT_FIELDS as readonly string[]).includes(c));
  });
  if (headerIndex < 0) return { rows: [], errors: [], headerFound: false };

  const map = new Map<keyof TeamPayment, number>();
  rows[headerIndex]!.forEach((c, i) => {
    const col = columnOf(c ?? '');
    if (col && !map.has(col)) map.set(col, i);
  });
  const cell = (r: string[], k: keyof TeamPayment) => {
    const i = map.get(k);
    return i === undefined ? '' : String(r[i] ?? '').trim();
  };

  const out: TeamPayment[] = [];
  const errors: TeamPaymentSheetResult['errors'] = [];
  const seen = new Set<string>();
  rows.slice(headerIndex + 1).forEach((r, i) => {
    const row = headerIndex + 2 + i;
    const name = cell(r, 'name');
    if (!name || NOT_A_PERSON.test(name)) return;
    const details = TEAM_PAYMENT_FIELDS.map((f) => cell(r, f));
    if (!details.some(Boolean)) return;
    const email = cell(r, 'email').toLowerCase();
    if (!email) return void errors.push({ row, reason: 'NO_EMAIL' });
    const parsed = teamPaymentSchema.safeParse({ name, email, instapay: details[0], bank: details[1], vodafoneCash: details[2] });
    if (!parsed.success) return void errors.push({ row, reason: 'BAD_EMAIL' });
    if (seen.has(email)) return void errors.push({ row, reason: 'DUPLICATE' });
    seen.add(email);
    out.push(parsed.data);
  });
  return { rows: out, errors, headerFound: true };
}

/** The template's header and one made-up example row. */
export const TEAM_PAYMENT_SHEET_EXAMPLE: string[][] = [
  ['Name', 'MLOps MENA Email', 'InstaPay Account', 'Bank Name', 'Vodafone Cash'],
  ['Example Person', 'example@mlopsmena.com', 'example@instapay', 'Example Bank', '01000000000'],
];
