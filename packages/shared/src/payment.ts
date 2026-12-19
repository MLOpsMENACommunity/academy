import { z } from 'zod';
import { MANUAL_PAYMENT_METHODS, type CardCheckoutStatus, type PaymentMethod, type PaymentStatus } from './enums';
import { realValue } from './settings';

/** Proof-of-payment fields (the screenshot is a separate multipart file). */
/** References are compared case- and punctuation-insensitively for duplicate checks. */
export function normalizeTransactionRef(ref: string): string {
  return ref.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Arabic-Indic (٠-٩) and Persian (۰-۹) digits as 0-9: phones with an Arabic keyboard type them in
 * the amount, reference and phone fields, and receipts in Arabic show them too.
 */
export function asciiDigits(v: string): string {
  return v.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 0xf));
}
const withAsciiDigits = (v: unknown) => (typeof v === 'string' ? asciiDigits(v) : v);

export const paymentProofSchema = z.object({
  method: z.enum(MANUAL_PAYMENT_METHODS),
  amount: z.preprocess(
    withAsciiDigits,
    z.coerce
      .number({ invalid_type_error: 'Enter the amount you paid' })
      .int('Enter a whole amount')
      .positive('Enter the amount you paid')
      .max(1_000_000),
  ),
  transactionRef: z.preprocess(
    withAsciiDigits,
    z
      .string()
      .trim()
      .min(4, 'Enter the transaction reference number')
      .max(64)
      // Spaces allowed: references are often copied as 'IP 1234 5678'. Duplicate checks ignore them.
      .regex(/^[A-Za-z0-9\-_/. ]+$/, 'Use the reference exactly as shown (letters and digits)')
      // '----' would normalise to '' and "match" every other blank reference.
      .refine((v) => normalizeTransactionRef(v).length >= 4, 'Enter the transaction reference number'),
  ),
  senderName: z.string().trim().min(2, 'Enter the sender name').max(120),
  /** Phone number (Vodafone Cash) or InstaPay handle / IPA. */
  senderPhone: z.preprocess(withAsciiDigits, z.string().trim().min(4, 'Enter the sender phone or InstaPay handle').max(80)),
  paidAt: z.coerce
    .date({ invalid_type_error: 'Enter the payment date' })
    .refine((d) => d.getTime() <= Date.now() + 24 * 3600_000, 'The payment date cannot be in the future')
    .refine((d) => d.getTime() >= Date.now() - 365 * 86_400_000, 'The payment date is too far in the past'),
});
export type PaymentProofInput = z.infer<typeof paymentProofSchema>;

export interface PaymentFlags {
  /** Same transaction reference used on another payment. */
  duplicateRef: boolean;
  /** Byte-identical screenshot uploaded on another payment. */
  duplicateScreenshot: boolean;
  /** Amount differs from the course price. */
  amountMismatch: boolean;
}

export function computePaymentFlags(
  p: { id: string; transactionRef: string; screenshotSha256: string | null; amount: number },
  /** What the student owes: the course price less any coupon. */
  coursePrice: number,
  others: { id: string; transactionRef: string; screenshotSha256: string | null }[],
): PaymentFlags {
  const ref = normalizeTransactionRef(p.transactionRef);
  const rest = others.filter((o) => o.id !== p.id);
  return {
    duplicateRef: rest.some((o) => normalizeTransactionRef(o.transactionRef) === ref),
    duplicateScreenshot: Boolean(p.screenshotSha256) && rest.some((o) => o.screenshotSha256 === p.screenshotSha256),
    amountMismatch: p.amount !== coursePrice,
  };
}

export const rejectPaymentSchema = z.object({ reason: z.string().trim().min(3, 'Give the student a reason').max(1000) });
export const approvePaymentSchema = z.object({
  /** The admin confirms they checked the real InstaPay / wallet history, not just the screenshot. */
  verifiedInHistory: z.literal(true, { errorMap: () => ({ message: 'Confirm you verified it in the transaction history' }) }),
});

export interface PaymentInstructionsDto {
  /** Amount due: the course price less the applied coupon's discount. */
  amount: number;
  /** The course price before any coupon. */
  listPrice: number;
  /** The coupon applied to this application, if any. */
  coupon: { code: string; discount: number } | null;
  /** The course has at least one coupon that can be used now: show the coupon field. */
  couponsAvailable: boolean;
  currency: string;
  instapayHandle: string;
  instapayName: string;
  /** The InstaPay payment link that opens the app ('' when not set). */
  instapayLink: string;
  /** A QR code of instapayLink, as an SVG data URL (null without a link). */
  instapayQr: string | null;
  vodafoneCashNumber: string;
  vodafoneCashName: string;
  /** Empty when not set: the page then points to the contact page instead. */
  supportEmail: string;
  supportWhatsapp: string;
  /** Methods with real details; empty until an admin sets them in Settings. */
  methods: ('INSTAPAY' | 'VODAFONE_CASH')[];
  /** False until an admin sets real payment details in Settings. */
  configured: boolean;
  /** Online payment through XPay (card, Fawry, Apple Pay): on when the API has its XPay keys. */
  cardEnabled: boolean;
  /** The course is not open (Coming soon, Closed…): no payment, coupon or online checkout is accepted. */
  paymentsPaused: boolean;
}

/**
 * Whether a course takes payments now: only while it is Open. A Coming soon or Closed course takes
 * none, even from applicants already waiting to pay (Coming soon only collects interest through
 * Notify me). An admin who wants late payers in reopens the course.
 */
export function courseTakesPayments(status: string): boolean {
  return status === 'OPEN';
}

/** Error body for a payment, checkout or coupon on a course that takes no payments now. */
export const PAYMENTS_PAUSED_ERROR = { code: 'PAYMENTS_PAUSED', message: 'This course is not taking payments right now' } as const;

/** XPay payment method types the academy offers (XPay's `paymentMethodTypes`). */
export const CARD_PAYMENT_TYPES = ['card', 'fawry', 'apple_pay'] as const;
export type CardPaymentType = (typeof CARD_PAYMENT_TYPES)[number];

/** Answer to "pay online": the XPay hosted checkout page to send the student to. */
export interface CardCheckoutStartDto {
  url: string;
}

/** The student's latest online checkout for an application. */
export interface CardCheckoutDto {
  id: string;
  status: CardCheckoutStatus;
  /** Course price in whole units (EGP), as for manual payments. */
  amount: number;
  currency: string;
  /** What the student was charged, fees included, in minor units (piasters); null until paid. */
  amountChargedMinor: number | null;
  /** The hosted page, while it can still be used (OPEN). */
  url: string | null;
  createdAt: string;
}

/** The manual payment methods whose details are set in Settings (only those are offered). */
export function configuredPaymentMethods(s: { instapayHandle: string; vodafoneCashNumber: string }): ('INSTAPAY' | 'VODAFONE_CASH')[] {
  const out: ('INSTAPAY' | 'VODAFONE_CASH')[] = [];
  if (realValue(s.instapayHandle)) out.push('INSTAPAY');
  if (realValue(s.vodafoneCashNumber)) out.push('VODAFONE_CASH');
  return out;
}

/** Payments are refused until at least one method has real details in Settings. */
export function paymentsConfigured(s: { instapayHandle: string; vodafoneCashNumber: string }): boolean {
  return configuredPaymentMethods(s).length > 0;
}

export interface MyPaymentDto {
  id: string;
  method: PaymentMethod;
  amount: number;
  currency: string;
  transactionRef: string;
  paidAt: string;
  status: PaymentStatus;
  rejectionReason: string | null;
  createdAt: string;
}

export interface AdminPaymentDto extends MyPaymentDto {
  senderName: string;
  senderPhone: string;
  hasScreenshot: boolean;
  screenshotDeleted: boolean;
  screenshotMime: string | null;
  verifiedInHistory: boolean;
  reviewedAt: string | null;
  reviewedBy: string | null;
  flags: PaymentFlags;
  /** Other payments sharing this reference or screenshot, for the admin to inspect. */
  duplicates: { id: string; studentName: string | null; courseTitle: string; status: PaymentStatus; createdAt: string }[];
  /** Consultation bookings paid with the same screenshot or reference (by their C-XXXXXX reference). */
  consultationDuplicates: { id: string; reference: string; status: string; createdAt: string }[];
  application: { id: string; status: string; createdAt: string };
  course: { id: string; slug: string; titleEn: string; titleAr: string; price: number; currency: string };
  /** The coupon the student applied, and what they owed with it (the amount check uses this). */
  coupon: { code: string; discount: number; amountDue: number } | null;
  student: {
    id: string;
    email: string;
    name: string | null;
    phone: string | null;
    country: string | null;
    googleEmail: string | null;
    jobTitle: string | null;
  };
}
