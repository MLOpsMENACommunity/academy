import { randomInt } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import {
  availabilitySchema,
  CONSULTATION_MAX_UNBOOKED,
  consultationPaymentMethods,
  consultationPrice,
  consultationPurchaseSchema,
  offersAnything,
  consultationSlots,
  googleCalendarLink,
  normalizeTransactionRef,
  realValue,
  studentCanReschedule,
  UNBOOKED_CONSULTATION_STATUSES,
  type AdminConsultantInput,
  type ConsultantApplicationDto,
  type ConsultantDecisionInput,
  type ConsultantEligibilityDto,
  type ConsultantStatus,
  type ConsultationOfferingDto,
  type ConsultationOfferingInput,
  type ConsultationRequestDto,
  type ConsultationRequestInput,
  type ConsultationRequestStatus,
  CONSULTATION_MAX_OPEN_REQUESTS,
  consultationRequestSchema,
  type AdminConsultantRowDto,
  type AvailabilityWindow,
  type BusyRange,
  type ConsultantCardDto,
  type ConsultantDetailDto,
  type ConsultantSettingsDto,
  type ConsultantSettingsInput,
  type ConsultationBookingAdminDto,
  type ConsultationBookingDto,
  type ConsultationPaymentDto,
  type ConsultationQuoteDto,
  type ConsultationQuoteInput,
  type ConsultationStatus,
  type ConsultationWallet,
  type ExpertOverviewDto,
  type GoogleCalendarStatusDto,
  type Locale,
  type MyConsultationDto,
  type ConsultationOfferingDuration,
} from '@academy/shared';
import { Prisma, type ConsultantProfile, type ConsultationBooking, type ConsultationOffering, type Instructor } from '@prisma/client';
import { formatDueAt } from '../assessments/due-format';
import { AuditService } from '../audit/audit.service';
import { sha256 } from '../common/crypto';
import type { AuthUser } from '../common/decorators';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { EmailService } from '../email/email.service';
import { buildIcs } from '../learn/ics';
import { NotificationsService } from '../notifications/notifications.service';
import { Outbox, type OutboxMessage } from '../outbox/outbox.service';
import { instapayQr } from '../payments/instapay-qr';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { detectFileType, MAX_UPLOAD_BYTES } from '../storage/file-type';
import { SIGNED_URL_TTL_SECONDS, StorageService } from '../storage/storage.service';
import { PaymentAlertsService, paymentAlerts } from '../telegram/payment-alerts.service';
import { ConsultationCouponsService } from './consultation-coupons.service';
import { GOOGLE_CALENDAR_EVENT_SCOPES_ACCEPTED, GoogleCalendar, GoogleCalendarExpired } from './google-calendar';

const REFERENCE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** Busy times read from an expert's Google Calendar are reused this long for the slot lists. */
const GOOGLE_BUSY_CACHE_MS = 2 * 60_000;
const UNBOOKED = [...UNBOOKED_CONSULTATION_STATUSES];

type Profile = ConsultantProfile & { instructor: Instructor & { user: { id: string; email: string; locale: Locale } | null }; offerings: ConsultationOffering[] };
type Booking = ConsultationBooking & {
  consultant: Profile;
  student: { id: string; email: string; locale: Locale; profile: { fullNameEn: string | null; fullNameAr: string | null; timezone: string | null } | null };
};
type Booked = Booking & { startsAt: Date; endsAt: Date };

const profileInclude = {
  instructor: { include: { user: { select: { id: true, email: true, locale: true } } } },
  offerings: { orderBy: { position: 'asc' } },
} as const;
const bookingInclude = {
  consultant: { include: profileInclude },
  student: { select: { id: true, email: true, locale: true, profile: { select: { fullNameEn: true, fullNameAr: true, timezone: true } } } },
} as const;

export type CancelledBy = 'student' | 'expert' | 'admin';

const isBooked = (b: Booking): b is Booked => b.startsAt !== null && b.endsAt !== null;

/** A booked call's own time (its Google event shows as busy then). */
const ownRange = (b: ConsultationBooking): BusyRange | null => (b.startsAt && b.endsAt && b.googleEventId ? { startsAt: b.startsAt, endsAt: b.endsAt } : null);

/** Google busy ranges without the call's own event. */
function withoutOwn(busy: BusyRange[], own: BusyRange | null | undefined): BusyRange[] {
  if (!own) return busy;
  return busy.filter((r) => !(r.startsAt.getTime() >= own.startsAt.getTime() && r.endsAt.getTime() <= own.endsAt.getTime()));
}

function availabilityOf(p: ConsultantProfile): AvailabilityWindow[] {
  const parsed = availabilitySchema.safeParse(p.availability);
  return parsed.success ? parsed.data : [];
}

function offeringDto(o: ConsultationOffering): ConsultationOfferingDto {
  return {
    id: o.id,
    nameEn: o.nameEn,
    nameAr: o.nameAr,
    descriptionEn: o.descriptionEn,
    descriptionAr: o.descriptionAr,
    mode: o.mode as ConsultationOfferingDto['mode'],
    durationMin: o.durationMin as ConsultationOfferingDuration,
    price: o.price,
    currency: o.currency as ConsultationOfferingDto['currency'],
  };
}

/** A BOOK offering's price, or a plain call's: what a student pays for that length. */
function bookable(p: Pick<Profile, 'price30Egp' | 'price60Egp' | 'offerings'>, durationMin: number): boolean {
  return consultationPrice(p, durationMin) !== null || p.offerings.some((o) => o.mode === 'BOOK' && o.durationMin === durationMin);
}

function settingsOf(p: ConsultantProfile & { offerings: ConsultationOffering[] }): ConsultantSettingsDto {
  return {
    enabled: p.enabled,
    price30Egp: p.price30Egp,
    price60Egp: p.price60Egp,
    offerings: p.offerings.map(offeringDto),
    meetingUrl: p.meetingUrl,
    timezone: p.timezone,
    minNoticeHours: p.minNoticeHours,
    horizonDays: p.horizonDays,
    availability: availabilityOf(p),
    helpsWithEn: p.helpsWithEn,
    helpsWithAr: p.helpsWithAr,
    experienceEn: p.experienceEn,
    experienceAr: p.experienceAr,
    educationEn: p.educationEn,
    educationAr: p.educationAr,
    listOrder: p.listOrder,
  };
}

function applicationOf(p: Pick<ConsultantProfile, 'status' | 'applicationMessage' | 'appliedAt' | 'decisionNote' | 'reviewedAt'>): ConsultantApplicationDto {
  return {
    status: p.status as ConsultantStatus,
    message: p.applicationMessage,
    appliedAt: p.appliedAt?.toISOString() ?? null,
    decisionNote: p.decisionNote,
    reviewedAt: p.reviewedAt?.toISOString() ?? null,
  };
}

/** A Google connection that should work (connected, and not marked broken). */
const googleUsable = (p: Pick<ConsultantProfile, 'googleRefreshToken' | 'googleError'>) => Boolean(p.googleRefreshToken && !p.googleError);

function expertName(i: Pick<Instructor, 'name' | 'nameAr'>, locale: Locale): string {
  return locale === 'ar' ? i.nameAr || i.name : i.name;
}

function studentName(s: Booking['student'], locale: Locale = 'en'): string {
  const p = s.profile;
  return (locale === 'ar' ? p?.fullNameAr || p?.fullNameEn : p?.fullNameEn || p?.fullNameAr) || s.email.split('@')[0]!;
}

function card(p: Profile): ConsultantCardDto {
  return {
    slug: p.instructor.slug!,
    name: p.instructor.name,
    nameAr: p.instructor.nameAr,
    titleEn: p.instructor.titleEn,
    titleAr: p.instructor.titleAr,
    photoUrl: p.instructor.photoUrl,
    price30Egp: p.price30Egp,
    price60Egp: p.price60Egp,
    offerings: p.offerings.map(offeringDto),
    timezone: p.timezone,
    helpsWithEn: p.helpsWithEn,
    helpsWithAr: p.helpsWithAr,
    experienceEn: p.experienceEn,
    experienceAr: p.experienceAr,
    educationEn: p.educationEn,
    educationAr: p.educationAr,
    bioEn: p.instructor.bioEn,
    bioAr: p.instructor.bioAr,
  };
}

/**
 * Consultations: paid 1:1 calls with speakers, pay first, then book.
 *
 * The student sees an expert's open times, picks a call length and pays by InstaPay or a mobile
 * wallet, uploading the transfer screenshot (PAYMENT_REVIEW). A FINANCE admin checks it and
 * approves (PAID: the student is emailed and notified to book) or rejects it (REJECTED, with a
 * reason). The student then books one of the open times (CONFIRMED) and both sides get the link.
 * Paid calls aren't refunded to the student: they can move a booked call once, 24 hours ahead.
 * The expert or the academy can cancel a paid call (CANCELLED; the refund is arranged by hand).
 *
 * Booking and moving lock the expert's profile row, so two students can never hold overlapping
 * calls with the same expert. Emails go through the outbox, in the same transaction as the change.
 *
 * An expert who connected Google Calendar: their busy times hide slots, and a booked call gets an
 * event in their calendar with its own Meet link (the student is invited); moving or cancelling
 * updates it. Google is called outside every transaction, and a failure never blocks a booking:
 * their fixed link is used instead, and a broken connection is marked for them to reconnect.
 */
@Injectable()
export class ConsultationsService {
  private readonly logger = new Logger(ConsultationsService.name);
  private readonly googleBusyCache = new Map<string, { at: number; until: number; ranges: BusyRange[] }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly email: EmailService,
    private readonly outbox: Outbox,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly google: GoogleCalendar,
    private readonly coupons: ConsultationCouponsService,
    private readonly alerts: PaymentAlertsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ------------------------------------------------------------------ public

  private async listed(slug: string): Promise<Profile> {
    const p = await this.prisma.consultantProfile.findFirst({
      where: { enabled: true, instructor: { slug: { not: null }, OR: [{ slug }, { previousSlugs: { has: slug } }] } },
      include: profileInclude,
    });
    if (!p) throw new NotFoundException('Expert not found');
    return p;
  }

  async consultants(): Promise<ConsultantCardDto[]> {
    const rows = await this.prisma.consultantProfile.findMany({
      where: { enabled: true, instructor: { slug: { not: null } } },
      include: profileInclude,
      // Admin → Consultations "Order on the consultations page", then the home page order, then by name.
      orderBy: [{ listOrder: { sort: 'asc', nulls: 'last' } }, { instructor: { featuredOrder: { sort: 'asc', nulls: 'last' } } }, { instructor: { name: 'asc' } }],
    });
    return rows.map(card);
  }

  async consultant(slug: string): Promise<ConsultantDetailDto> {
    const p = await this.listed(slug);
    return {
      ...card(p),
      linkedinUrl: p.instructor.linkedinUrl,
      minNoticeHours: p.minNoticeHours,
      horizonDays: p.horizonDays,
    };
  }

  /** The open times of a listed expert: what a student sees before paying. */
  async slots(slug: string, durationMin: number, now = new Date()): Promise<string[]> {
    const p = await this.listed(slug);
    if (!bookable(p, durationMin)) return [];
    return this.openTimes(p, durationMin, now);
  }

  private async openTimes(p: ConsultantProfile, durationMin: number, now: Date, except?: { id: string; own: BusyRange | null }): Promise<string[]> {
    const busy = [
      ...(await this.busy(this.prisma, p.id, now, except?.id)),
      ...withoutOwn(await this.googleBusy(p, now, new Date(now.getTime() + (p.horizonDays + 1) * 86_400_000), true), except?.own),
    ];
    return consultationSlots({ ...p, availability: availabilityOf(p) }, durationMin, busy, now).map((d) => d.toISOString());
  }

  /** Times that are taken: booked calls, and times picked by students whose payment is under review. */
  private async busy(db: Prisma.TransactionClient, consultantId: string, now: Date, exceptId?: string): Promise<BusyRange[]> {
    const rows = await db.consultationBooking.findMany({
      where: {
        consultantId,
        ...(exceptId ? { id: { not: exceptId } } : {}),
        OR: [
          { status: 'CONFIRMED', endsAt: { gt: now } },
          { status: 'PAYMENT_REVIEW', requestedEndsAt: { gt: now } },
        ],
      },
      select: { status: true, startsAt: true, endsAt: true, requestedStartsAt: true, requestedEndsAt: true },
    });
    return rows.map((r) => (r.status === 'CONFIRMED' ? { startsAt: r.startsAt!, endsAt: r.endsAt! } : { startsAt: r.requestedStartsAt!, endsAt: r.requestedEndsAt! }));
  }

  /** Serialises bookings for one expert: everything after this in the transaction sees a settled calendar. */
  private async lock(tx: Prisma.TransactionClient, consultantId: string): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "ConsultantProfile" WHERE "id" = ${consultantId} FOR UPDATE`;
  }

  // ------------------------------------------------------------------ Google Calendar

  private token(p: Pick<ConsultantProfile, 'id' | 'googleRefreshToken' | 'googleError'>): string | null {
    if (!googleUsable(p)) return null;
    const token = this.google.decrypt(p.googleRefreshToken!);
    // Unreadable (the key changed): treat it as a broken connection, so the expert is told to reconnect.
    if (!token) void this.googleFailed(p.id, new GoogleCalendarExpired());
    return token;
  }

  /** The expert can hold a call now: a fixed link, or a working Google Calendar that makes Meet links. */
  private canMeet(p: ConsultantProfile): boolean {
    return Boolean(p.meetingUrl) || (googleUsable(p) && this.google.decrypt(p.googleRefreshToken!) !== null);
  }

  /**
   * Busy times from the expert's Google Calendar ([] when not connected, or when Google fails:
   * a failure never blocks booking). `cached` reuses a recent answer for the slot lists; booking
   * and moving always ask again.
   */
  private async googleBusy(p: ConsultantProfile, from: Date, to: Date, cached = false): Promise<BusyRange[]> {
    const token = this.token(p);
    if (!token) return [];
    const hit = this.googleBusyCache.get(p.id);
    if (cached && hit && Date.now() - hit.at < GOOGLE_BUSY_CACHE_MS && hit.until >= to.getTime()) return hit.ranges;
    try {
      const ranges = await this.google.busy(token, from, to);
      this.googleBusyCache.set(p.id, { at: Date.now(), until: to.getTime(), ranges });
      return ranges;
    } catch (err) {
      await this.googleFailed(p.id, err);
      return [];
    }
  }

  /** A broken connection (expired or revoked) is marked and the expert told once; other errors are only logged. */
  private async googleFailed(consultantId: string, err: unknown): Promise<void> {
    if (!(err instanceof GoogleCalendarExpired)) {
      this.logger.warn(`Google Calendar call failed: ${(err as Error).name}`);
      return;
    }
    this.googleBusyCache.delete(consultantId);
    const changed = await this.prisma.consultantProfile.updateMany({ where: { id: consultantId, googleError: null }, data: { googleError: 'EXPIRED' } });
    if (!changed.count) return;
    const p = await this.prisma.consultantProfile.findUnique({ where: { id: consultantId }, include: profileInclude });
    const u = p?.instructor.user;
    if (!u) return;
    await this.outbox.enqueue([
      {
        userId: u.id,
        locale: u.locale,
        category: 'consultation',
        lane: 'transactional',
        dedupeKey: `consultation-google-expired:${consultantId}:${Date.now()}`,
        template: { name: 'consultationGoogleExpired', url: this.email.url(u.locale, '/consultations/expert') },
      },
    ]);
  }

  private async withGoogle<T>(p: ConsultantProfile, fn: (token: string) => Promise<T>): Promise<T | null> {
    const token = this.token(p);
    if (!token) return null;
    try {
      return await fn(token);
    } catch (err) {
      await this.googleFailed(p.id, err);
      return null;
    }
  }

  /** The expert has something else in their Google Calendar then (asked fresh, not from the cache). `own`: the call's current time, not counted. */
  private async refuseIfGoogleBusy(p: ConsultantProfile, startsAt: Date, endsAt: Date, own?: BusyRange | null): Promise<void> {
    const busy = withoutOwn(await this.googleBusy(p, startsAt, endsAt), own);
    if (busy.some((b) => b.startsAt < endsAt && startsAt < b.endsAt)) {
      throw new ConflictException({ code: 'SLOT_TAKEN', message: 'That time is no longer available. Pick another one.' });
    }
  }

  // ------------------------------------------------------------------ students: paying

  /** How to pay: the wallets set in Settings (empty = payments aren't open yet). */
  async payment(): Promise<ConsultationPaymentDto> {
    const s = await this.settings.get();
    return { methods: consultationPaymentMethods(s, instapayQr), supportWhatsapp: realValue(s.supportWhatsapp) };
  }

  /** Pays for a call: the transfer screenshot goes to the academy for review. */
  async purchase(session: AuthUser, slug: string, fields: Record<string, unknown>, file: Express.Multer.File | undefined): Promise<MyConsultationDto> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: session.id }, select: { emailVerifiedAt: true } });
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException({ code: 'EMAIL_NOT_VERIFIED', message: 'Confirm your email address before paying for a call' });
    }
    const p = await this.listed(slug);
    if (p.instructor.userId === session.id) throw new BadRequestException({ code: 'OWN_PROFILE', message: "You can't book a call with yourself" });
    const parsed = consultationPurchaseSchema.safeParse(fields);
    if (!parsed.success) {
      throw new BadRequestException({ statusCode: 400, message: 'Validation failed', errors: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    }
    const input = parsed.data;
    const now = new Date();
    const { durationMin, price, offering } = this.priceOf(p, input);
    // Checked before the upload too, so a mistyped code doesn't cost a round trip with the file.
    if (input.couponCode) await this.coupons.resolve(this.prisma, p.id, input.couponCode, price, now);
    const startsAt = input.startsAt ? new Date(input.startsAt) : null;
    const endsAt = startsAt ? new Date(startsAt.getTime() + durationMin * 60_000) : null;
    if (startsAt && endsAt) await this.refuseIfGoogleBusy(p, startsAt, endsAt);
    const methods = consultationPaymentMethods(await this.settings.get());
    if (!methods.length) throw new ServiceUnavailableException({ code: 'PAYMENTS_NOT_SET_UP', message: 'Payments open once the academy has set up payment details' });
    if (!methods.some((m) => m.kind === input.method)) throw new BadRequestException({ code: 'METHOD_NOT_AVAILABLE', message: 'This payment method is not available. Choose another one.' });
    // Nobody pays for a call the expert can't hold (e.g. Google-only and the connection broke).
    if (!this.canMeet(p)) throw new ConflictException({ code: 'NO_MEETING_LINK', message: "This expert can't take calls right now. Contact us on WhatsApp." });
    if (!file) throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'Upload a screenshot of the payment' });
    if (file.size > MAX_UPLOAD_BYTES) throw new BadRequestException({ code: 'FILE_TOO_LARGE', message: 'The file must be 5 MB or smaller' });
    const mime = detectFileType(file.buffer);
    if (!mime) throw new BadRequestException({ code: 'FILE_TYPE', message: 'Upload a JPG, PNG or PDF file' });
    const key = await this.storage.put('payments', file.buffer, mime);
    let id: string;
    let paid = price;
    try {
      id = await this.prisma.$transaction(async (tx) => {
        // Under a lock on the student: parallel uploads can't get past the limit.
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${session.id} FOR NO KEY UPDATE`;
        const unbooked = await tx.consultationBooking.count({ where: { studentId: session.id, status: { in: UNBOOKED } } });
        if (unbooked >= CONSULTATION_MAX_UNBOOKED) {
          throw new ConflictException({ code: 'TOO_MANY_UNBOOKED', message: 'Book a time for the calls you already paid for before paying for another' });
        }
        // The picked time is held from now on: checked under the expert's lock, like a booking.
        if (startsAt) {
          await this.lock(tx, p.id);
          const open = consultationSlots({ ...p, availability: availabilityOf(p) }, durationMin, await this.busy(tx, p.id, now), now);
          if (!open.some((s) => s.getTime() === startsAt.getTime())) {
            throw new ConflictException({ code: 'SLOT_TAKEN', message: 'That time is no longer available. Pick another one.' });
          }
        }
        let coupon: { id: string; code: string } | null = null;
        let discount = 0;
        if (input.couponCode) {
          await this.coupons.lock(tx, input.couponCode);
          const r = await this.coupons.resolve(tx, p.id, input.couponCode, price, now);
          coupon = r.coupon;
          discount = r.discount;
        }
        paid = price - discount;
        const created = await this.createWithReference(tx, {
          consultantId: p.id,
          studentId: session.id,
          durationMin,
          priceEgp: price - discount,
          discountEgp: discount,
          couponId: coupon?.id ?? null,
          couponCode: coupon?.code ?? null,
          requestedStartsAt: startsAt,
          requestedEndsAt: endsAt,
          offeringId: offering?.id ?? null,
          offeringNameEn: offering?.nameEn ?? null,
          offeringNameAr: offering?.nameAr ?? null,
          note: input.note,
          method: input.method,
          transactionRef: input.transactionRef,
          screenshotKey: key,
          screenshotSha256: sha256(file.buffer),
          screenshotMime: mime,
        });
        const b = await tx.consultationBooking.findUniqueOrThrow({ where: { id: created.id }, include: bookingInclude });
        await this.outbox.enqueue([this.studentEmail(b, 'received', `consultation-received:${b.id}`)], tx);
        await this.expertNewBooking(tx, b);
        return created.id;
      });
    } catch (err) {
      await this.storage.delete(key).catch(() => this.logger.warn(`Orphaned consultation screenshot needs manual deletion: ${key}`));
      throw err;
    }
    this.outbox.kick();
    await this.notifications
      .notifyAdmins(
        {
          type: 'consultation.payment',
          titleEn: 'Consultation payment to review',
          titleAr: 'دفع استشارة للمراجعة',
          bodyEn: `${p.instructor.name}, ${offering ? `${offering.nameEn}, ` : ''}${durationMin} min, EGP ${price}${input.couponCode ? ` before code ${input.couponCode}` : ''}`,
          bodyAr: `${p.instructor.nameAr || p.instructor.name}، ${offering ? `${offering.nameAr}، ` : ''}${durationMin} دقيقة، ${price} جنيه${input.couponCode ? ` قبل الكود ${input.couponCode}` : ''}`,
          link: '/admin/consultations',
        },
        ['FINANCE'],
      )
      .catch(() => undefined);
    void this.alerts.send(paymentAlerts.consultationProof({ en: p.instructor.name, ar: p.instructor.nameAr || p.instructor.name }, durationMin, paid, input.method));
    return this.mine(session, id);
  }

  /** What a call costs: a BOOK offering of this expert, or a plain call length. */
  private priceOf(p: Profile, input: { offeringId?: string; durationMin?: number }): { durationMin: number; price: number; offering: ConsultationOffering | null } {
    if (input.offeringId) {
      const offering = p.offerings.find((o) => o.id === input.offeringId && o.mode === 'BOOK');
      if (!offering) throw new BadRequestException({ code: 'OFFERING_NOT_FOUND', message: 'This expert does not offer that call any more' });
      return { durationMin: offering.durationMin, price: offering.price, offering };
    }
    if (!input.durationMin) throw new BadRequestException({ code: 'DURATION_REQUIRED', message: 'Choose a call length' });
    const price = consultationPrice(p, input.durationMin);
    if (price === null) throw new BadRequestException({ code: 'DURATION_NOT_OFFERED', message: 'This expert does not offer that call length' });
    return { durationMin: input.durationMin, price, offering: null };
  }

  /** The price with a promo code, shown before paying (the code is checked again when paying). */
  async quote(slug: string, input: ConsultationQuoteInput, now = new Date()): Promise<ConsultationQuoteDto> {
    const p = await this.listed(slug);
    const { price } = this.priceOf(p, input);
    const { coupon, discount } = await this.coupons.resolve(this.prisma, p.id, input.code, price, now);
    return { code: coupon.code, priceEgp: price, discountEgp: discount, totalEgp: price - discount };
  }

  private async createWithReference(tx: Prisma.TransactionClient, data: Omit<Prisma.ConsultationBookingUncheckedCreateInput, 'reference'>): Promise<{ id: string }> {
    for (let attempt = 0; ; attempt++) {
      const reference = `C-${Array.from({ length: 6 }, () => REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)]).join('')}`;
      // A clash would abort the transaction, so check first; the unique index stays the backstop.
      if (attempt < 5 && (await tx.consultationBooking.findUnique({ where: { reference }, select: { id: true } }))) continue;
      return tx.consultationBooking.create({ data: { ...data, reference }, select: { id: true } });
    }
  }

  async myBookings(session: AuthUser, now = new Date()): Promise<ConsultationBookingDto[]> {
    const rows = await this.prisma.consultationBooking.findMany({ where: { studentId: session.id }, include: bookingInclude, orderBy: { createdAt: 'desc' } });
    return rows.map((b) => this.dto(b, now, 'student'));
  }

  async mine(session: AuthUser, id: string, now = new Date()): Promise<MyConsultationDto> {
    return this.dto(await this.own(session, id), now, 'student');
  }

  private async own(session: AuthUser, id: string): Promise<Booking> {
    const b = await this.prisma.consultationBooking.findFirst({ where: { id, studentId: session.id }, include: bookingInclude });
    if (!b) throw new NotFoundException('Booking not found');
    return b;
  }

  // ------------------------------------------------------------------ students: booking a time

  /** The open times for one of my paid calls (the expert's, even if they were unlisted since I paid). */
  async myOpenTimes(session: AuthUser, id: string, now = new Date()): Promise<string[]> {
    const b = await this.own(session, id);
    if (b.status !== 'PAID' && b.status !== 'CONFIRMED') return [];
    return this.openTimes(b.consultant, b.durationMin, now, { id: b.id, own: ownRange(b) });
  }

  /** Books a time for a paid call. With Google connected, the call gets its own Meet link and an event. */
  async book(session: AuthUser, id: string, startsAtIso: string, now = new Date()): Promise<MyConsultationDto> {
    const before = await this.own(session, id);
    await this.confirmTime(before, new Date(startsAtIso), session.id, now, false);
    return this.mine(session, id, now);
  }

  /**
   * Books a paid call at a time: by the student, or right after approval at the time they picked
   * before paying (`held`: their hold counts even if it is now inside the expert's notice period).
   */
  private async confirmTime(before: Booking, startsAt: Date, actorId: string, now: Date, held: boolean): Promise<void> {
    const id = before.id;
    if (before.status !== 'PAID') throw new ConflictException({ code: 'NOT_PAID', message: 'This call is not ready to book' });
    const endsAt = new Date(startsAt.getTime() + before.durationMin * 60_000);
    // Checked before Google is asked to invite the student (and again under the lock below).
    await this.requireOpen(this.prisma, before, startsAt, now, held);
    await this.refuseIfGoogleBusy(before.consultant, startsAt, endsAt);
    const timed = { ...before, startsAt, endsAt };
    const event = await this.withGoogle(before.consultant, (token) =>
      this.google.createEvent(token, {
        requestId: `${before.id}-${startsAt.getTime()}`,
        summary: this.calendarTitle(timed, 'expert', before.consultant.instructor.user?.locale ?? 'en'),
        description: `${before.reference}${before.note ? `\n\n${before.note}` : ''}`,
        start: startsAt,
        end: endsAt,
        attendeeEmail: before.student.email,
      }),
    );
    const link = event?.meetUrl || before.consultant.meetingUrl;
    const dropEvent = async () => {
      if (event) await this.withGoogle(before.consultant, (token) => this.google.deleteEvent(token, event.eventId));
    };
    if (!link) {
      await dropEvent();
      throw new ConflictException({ code: 'NO_MEETING_LINK', message: "This expert can't take calls right now. Contact us on WhatsApp." });
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await this.lock(tx, before.consultantId);
        const b = await tx.consultationBooking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
        if (b.status !== 'PAID') throw new ConflictException({ code: 'NOT_PAID', message: 'This call is not ready to book' });
        await this.requireOpen(tx, b, startsAt, now, held);
        const r = await tx.consultationBooking.updateMany({
          where: { id, status: 'PAID', updatedAt: b.updatedAt },
          data: { status: 'CONFIRMED', startsAt, endsAt, meetingUrl: link, googleEventId: event?.eventId ?? null },
        });
        if (r.count !== 1) throw new ConflictException({ code: 'CHANGED', message: 'This booking changed meanwhile. Reload and try again.' });
        await this.audit.log({ actorId, action: 'consultation.booked', entityType: 'ConsultationBooking', entityId: id, metadata: { google: Boolean(event), held } }, tx);
        await this.outbox.enqueue(this.confirmedEmails({ ...b, startsAt, endsAt, meetingUrl: link }, false), tx);
      });
    } catch (err) {
      await dropEvent();
      throw err;
    }
    this.outbox.kick();
    this.googleBusyCache.delete(before.consultantId);
  }

  /** Under the expert's lock: the time is one of their open times right now (`held`: ignoring the notice period). */
  private async requireOpen(tx: Prisma.TransactionClient | PrismaService, b: Booking, startsAt: Date, now: Date, held = false): Promise<void> {
    const busy = await this.busy(tx, b.consultantId, now, b.id);
    const schedule = { ...b.consultant, availability: availabilityOf(b.consultant), ...(held ? { minNoticeHours: 0 } : {}) };
    const open = consultationSlots(schedule, b.durationMin, busy, now);
    if (!open.some((s) => s.getTime() === startsAt.getTime())) {
      throw new ConflictException({ code: 'SLOT_TAKEN', message: 'That time is no longer available. Pick another one.' });
    }
  }

  /** Moves a booked call to another open time of the same expert, once, up to 24 hours before. */
  async reschedule(session: AuthUser, id: string, startsAtIso: string, now = new Date()): Promise<MyConsultationDto> {
    const before = await this.own(session, id);
    const startsAt = new Date(startsAtIso);
    const endsAt = new Date(startsAt.getTime() + before.durationMin * 60_000);
    await this.refuseIfGoogleBusy(before.consultant, startsAt, endsAt, ownRange(before));

    const moved = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, before.consultantId);
      const b = await tx.consultationBooking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
      if (!studentCanReschedule(b as { status: ConsultationStatus; startsAt: Date | null; rescheduleCount: number }, now)) {
        throw new ConflictException({ code: 'CANNOT_RESCHEDULE', message: 'This call can no longer be moved' });
      }
      if (startsAt.getTime() === b.startsAt?.getTime()) throw new ConflictException({ code: 'SLOT_TAKEN', message: 'Pick a different time' });
      await this.requireOpen(tx, b, startsAt, now);
      const r = await tx.consultationBooking.updateMany({
        where: { id, status: 'CONFIRMED', updatedAt: b.updatedAt },
        data: { startsAt, endsAt, rescheduleCount: { increment: 1 } },
      });
      if (r.count !== 1) throw new ConflictException({ code: 'CHANGED', message: 'This booking changed meanwhile. Reload and try again.' });
      await this.audit.log(
        { actorId: session.id, action: 'consultation.rescheduled', entityType: 'ConsultationBooking', entityId: id, metadata: { from: b.startsAt?.toISOString(), to: startsAt.toISOString() } },
        tx,
      );
      const after = { ...b, startsAt, endsAt };
      await this.outbox.enqueue(this.confirmedEmails(after, true), tx);
      return after;
    });
    this.outbox.kick();
    if (moved.googleEventId) await this.withGoogle(moved.consultant, (token) => this.google.moveEvent(token, moved.googleEventId!, startsAt, endsAt));
    this.googleBusyCache.delete(moved.consultantId);
    return this.mine(session, id, now);
  }

  /** The .ics of a booked call, for the student or the expert. No meeting link inside. */
  async ics(session: AuthUser, id: string, now = new Date()): Promise<string> {
    const b = await this.prisma.consultationBooking.findFirst({
      where: { id, status: 'CONFIRMED', OR: [{ studentId: session.id }, { consultant: { instructor: { userId: session.id } } }] },
      include: bookingInclude,
    });
    if (!b || !isBooked(b)) throw new NotFoundException('Booking not found');
    const asExpert = b.studentId !== session.id;
    const locale = asExpert ? (b.consultant.instructor.user?.locale ?? 'en') : b.student.locale;
    const title = this.calendarTitle(b, asExpert ? 'expert' : 'student', locale);
    const url = this.bookingUrl(b, asExpert ? 'expert' : 'student', locale);
    return buildIcs(title, [{ uid: `consultation-${b.id}`, title, description: url, url, start: b.startsAt, durationMin: b.durationMin, updatedAt: b.updatedAt }], now);
  }

  // ------------------------------------------------------------------ experts

  private async ownProfile(userId: string): Promise<Profile> {
    const p = await this.prisma.consultantProfile.findFirst({ where: { instructor: { userId } }, include: profileInclude });
    if (!p) throw new NotFoundException({ code: 'NOT_A_CONSULTANT', message: 'Consultations are not set up for your profile. Ask the academy team.' });
    return p;
  }

  private googleStatus(p: ConsultantProfile): GoogleCalendarStatusDto {
    return { available: this.google.isEnabled(), connected: Boolean(p.googleRefreshToken), email: p.googleEmail, error: p.googleError };
  }

  /** The expert's calls: booked ones from the last 30 days on, and paid ones waiting for a time. */
  async expertOverview(userId: string, now = new Date()): Promise<ExpertOverviewDto> {
    const p = await this.ownProfile(userId);
    const rows = await this.prisma.consultationBooking.findMany({
      where: {
        consultantId: p.id,
        OR: [{ status: 'PAID' }, { status: { in: ['CONFIRMED', 'CANCELLED'] }, endsAt: { gt: new Date(now.getTime() - 30 * 86_400_000) } }],
      },
      include: bookingInclude,
      orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }],
    });
    return { settings: settingsOf(p), application: applicationOf(p), google: this.googleStatus(p), bookings: rows.map((b) => this.expertDto(b, now)) };
  }

  /** The expert's profile when the team approved it: listing and promo codes need that. */
  async ownApprovedProfile(userId: string): Promise<Profile> {
    const p = await this.ownProfile(userId);
    if (p.status !== 'APPROVED') throw new ForbiddenException({ code: 'CONSULTANT_NOT_APPROVED', message: 'The academy team hasn’t approved your consultations yet' });
    return p;
  }

  /** Before consultations are set up: only a speaker (an account with a speaker profile) may ask. */
  async eligibility(userId: string): Promise<ConsultantEligibilityDto> {
    const i = await this.prisma.instructor.findUnique({ where: { userId }, select: { consultant: true } });
    return { eligible: Boolean(i), application: i?.consultant ? applicationOf(i.consultant) : null };
  }

  /**
   * A speaker asks to offer consultations. Starts PENDING (not listed); they can set up their hours,
   * prices and calendar meanwhile. After a denial they may ask again. The speakers team is told in
   * the app (no email).
   */
  async apply(userId: string, message: string, now = new Date()): Promise<ConsultantEligibilityDto> {
    const i = await this.prisma.instructor.findUnique({ where: { userId }, select: { id: true, name: true, consultant: { select: { id: true, status: true } } } });
    if (!i) throw new ForbiddenException({ code: 'NOT_A_SPEAKER', message: 'Only speakers can offer consultations' });
    if (i.consultant && i.consultant.status !== 'DENIED') {
      throw new ConflictException({ code: 'ALREADY_APPLIED', message: i.consultant.status === 'APPROVED' ? 'Consultations are already set up for you' : 'Your request is already with the team' });
    }
    const data = { status: 'PENDING', enabled: false, applicationMessage: message, appliedAt: now, decisionNote: null, reviewedAt: null };
    const p = await this.prisma.consultantProfile.upsert({ where: { instructorId: i.id }, create: { instructorId: i.id, ...data }, update: data });
    await this.audit.log({ actorId: userId, action: 'consultant.applied', entityType: 'ConsultantProfile', entityId: p.id });
    await this.notifications.notifyAdmins(
      {
        type: 'admin.consultant_application',
        titleEn: `${i.name} asks to offer consultations`,
        titleAr: `${i.name} يطلب تقديم استشارات`,
        bodyEn: 'Approve or deny it in Admin → Consultations → Experts.',
        bodyAr: 'وافق عليه أو ارفضه من الإدارة ← الاستشارات ← الخبراء.',
        link: '/admin/consultations',
      },
      ['SPEAKERS'],
    );
    return this.eligibility(userId);
  }

  /** An approved expert shows or hides themselves on the consultations page. */
  async setListing(userId: string, enabled: boolean): Promise<ConsultantSettingsDto> {
    const p = await this.ownApprovedProfile(userId);
    if (enabled) {
      if (!p.instructor.slug) throw new BadRequestException({ code: 'NO_PUBLIC_PAGE', message: 'Your speaker page isn’t public yet. Ask the academy team.' });
      if (!offersAnything(p)) throw new BadRequestException({ code: 'LISTING_NEEDS_PRICE', message: 'Add a price or a session type before showing yourself' });
      this.requireLinkWhenListed(true, p.meetingUrl, p);
    }
    const updated = await this.prisma.consultantProfile.update({ where: { id: p.id }, data: { enabled }, include: { offerings: { orderBy: { position: 'asc' } } } });
    await this.audit.log({ actorId: userId, action: enabled ? 'consultant.listed' : 'consultant.unlisted', entityType: 'ConsultantProfile', entityId: p.id });
    return settingsOf(updated);
  }

  async updateExpertSettings(userId: string, input: ConsultantSettingsInput): Promise<ConsultantSettingsDto> {
    const p = await this.ownProfile(userId);
    if (p.enabled && !offersAnything(input)) {
      throw new BadRequestException({ code: 'LISTED_NEEDS_LINK_AND_PRICE', message: 'While you are listed, keep at least one price or offering' });
    }
    this.requireLinkWhenListed(p.enabled, input.meetingUrl, p);
    const { offerings, ...rest } = input;
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.consultantProfile.update({ where: { id: p.id }, data: { ...rest, availability: rest.availability as Prisma.InputJsonValue } });
      if (offerings) await this.saveOfferings(tx, p.id, offerings);
      return tx.consultantProfile.findUniqueOrThrow({ where: { id: p.id }, include: { offerings: { orderBy: { position: 'asc' } } } });
    });
    await this.audit.log({ actorId: userId, action: 'consultant.settings_updated', entityType: 'ConsultantProfile', entityId: p.id });
    return settingsOf(updated);
  }

  async expertCancel(userId: string, id: string, reason: string, now = new Date()): Promise<ConsultationBookingAdminDto> {
    const p = await this.ownProfile(userId);
    const own = await this.prisma.consultationBooking.findFirst({ where: { id, consultantId: p.id }, select: { id: true } });
    if (!own) throw new NotFoundException('Booking not found');
    await this.cancel(id, 'expert', userId, reason, now, (b) => (this.cancellable(b, now) ? null : 'Only paid calls that have not happened yet can be cancelled'));
    return this.expertDto(await this.prisma.consultationBooking.findUniqueOrThrow({ where: { id }, include: bookingInclude }), now);
  }

  /** Google's consent page for this expert (calendar free/busy and events). */
  async googleConnectUrl(userId: string): Promise<{ url: string }> {
    await this.ownProfile(userId);
    if (!this.google.isEnabled()) throw new ServiceUnavailableException({ code: 'GOOGLE_NOT_CONFIGURED', message: 'Google Calendar is not set up for the academy' });
    return { url: this.google.connectUrl(userId) };
  }

  /** Back from Google: stores the connection (encrypted). Returns the page to send the expert to. */
  async googleCallback(session: AuthUser, code: string | undefined, state: string | undefined, error: string | undefined): Promise<string> {
    const { locale } = await this.prisma.user.findUniqueOrThrow({ where: { id: session.id }, select: { locale: true } });
    const page = (result: string) => `${this.env.WEB_URL}/${locale}/consultations/expert?google=${result}`;
    if (error || !code || !state) return page('cancelled');
    if (this.google.stateUser(state) !== session.id) return page('failed');
    const p = await this.ownProfile(session.id);
    try {
      const r = await this.google.exchange(code);
      const canSeeBusy = r.scopes.includes('https://www.googleapis.com/auth/calendar.freebusy');
      const canManageEvents = GOOGLE_CALENDAR_EVENT_SCOPES_ACCEPTED.some((s) => r.scopes.includes(s));
      if (!canSeeBusy || !canManageEvents) {
        await this.google.revoke(r.refreshToken);
        return page('permissions');
      }
      await this.prisma.consultantProfile.update({
        where: { id: p.id },
        data: { googleRefreshToken: this.google.encrypt(r.refreshToken), googleEmail: r.email, googleConnectedAt: new Date(), googleError: null },
      });
      this.googleBusyCache.delete(p.id);
      await this.audit.log({ actorId: session.id, action: 'consultant.google_connected', entityType: 'ConsultantProfile', entityId: p.id });
      return page('connected');
    } catch (err) {
      this.logger.warn(`Google Calendar connect failed: ${(err as Error).name}`);
      return page('failed');
    }
  }

  async googleDisconnect(userId: string): Promise<GoogleCalendarStatusDto> {
    const p = await this.ownProfile(userId);
    this.requireLinkWhenListed(p.enabled, p.meetingUrl, { googleRefreshToken: null, googleError: null });
    const token = p.googleRefreshToken ? this.google.decrypt(p.googleRefreshToken) : null;
    if (token) await this.google.revoke(token);
    const updated = await this.prisma.consultantProfile.update({ where: { id: p.id }, data: { googleRefreshToken: null, googleEmail: null, googleConnectedAt: null, googleError: null } });
    this.googleBusyCache.delete(p.id);
    await this.audit.log({ actorId: userId, action: 'consultant.google_disconnected', entityType: 'ConsultantProfile', entityId: p.id });
    return this.googleStatus(updated);
  }

  /**
   * Replaces the expert's offerings with these, in this order: ones with an id are updated (an id
   * from another expert is ignored and becomes a new offering), the rest created, the missing
   * ones deleted (past bookings and requests keep the name they were paid or sent with).
   */
  private async saveOfferings(tx: Prisma.TransactionClient, consultantId: string, offerings: ConsultationOfferingInput[]): Promise<void> {
    const existing = new Set((await tx.consultationOffering.findMany({ where: { consultantId }, select: { id: true } })).map((o) => o.id));
    const kept = offerings.map((o) => o.id).filter((id): id is string => Boolean(id && existing.has(id)));
    await tx.consultationOffering.deleteMany({ where: { consultantId, id: { notIn: kept } } });
    for (const [position, { id, ...o }] of offerings.entries()) {
      if (id && existing.has(id)) await tx.consultationOffering.update({ where: { id }, data: { ...o, position } });
      else await tx.consultationOffering.create({ data: { ...o, position, consultantId } });
    }
  }

  /** A listed expert needs a way to meet: a fixed link, or a Google Calendar that makes Meet links. */
  private requireLinkWhenListed(enabled: boolean, meetingUrl: string, google: Pick<ConsultantProfile, 'googleRefreshToken' | 'googleError'>): void {
    if (enabled && !meetingUrl && !googleUsable(google)) {
      throw new BadRequestException({ code: 'LINK_OR_GOOGLE_NEEDED', message: 'A listed expert needs a meeting link or a connected Google Calendar' });
    }
  }

  // ------------------------------------------------------------------ admin

  async adminConsultants(now = new Date()): Promise<AdminConsultantRowDto[]> {
    const instructors = await this.prisma.instructor.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, slug: true, name: true, userId: true, consultant: { include: { offerings: { orderBy: { position: 'asc' } } } } },
    });
    const upcoming = await this.prisma.consultationBooking.groupBy({
      by: ['consultantId'],
      where: { OR: [{ status: 'PAID' }, { status: 'CONFIRMED', startsAt: { gt: now } }] },
      _count: { _all: true },
    });
    const count = new Map(upcoming.map((u) => [u.consultantId, u._count._all]));
    return instructors.map((i) => ({
      instructorId: i.id,
      slug: i.slug,
      name: i.name,
      hasAccount: Boolean(i.userId),
      settings: i.consultant ? settingsOf(i.consultant) : null,
      application: i.consultant ? applicationOf(i.consultant) : null,
      google: i.consultant ? { connected: Boolean(i.consultant.googleRefreshToken), email: i.consultant.googleEmail, error: i.consultant.googleError } : null,
      upcoming: i.consultant ? (count.get(i.consultant.id) ?? 0) : 0,
    }));
  }

  async upsertConsultant(admin: AuthUser, instructorId: string, input: AdminConsultantInput): Promise<ConsultantSettingsDto> {
    const instructor = await this.prisma.instructor.findUnique({ where: { id: instructorId }, select: { id: true, slug: true } });
    if (!instructor) throw new NotFoundException('Speaker not found');
    if (input.enabled && !instructor.slug) throw new BadRequestException({ code: 'NO_PUBLIC_PAGE', message: 'This speaker has no public page yet' });
    const existing = await this.prisma.consultantProfile.findUnique({ where: { instructorId } });
    this.requireLinkWhenListed(input.enabled, input.meetingUrl, existing ?? { googleRefreshToken: null, googleError: null });
    const { offerings, ...rest } = input;
    // Listing an expert approves them (an admin setting someone up is their approval).
    const approval = input.enabled && existing?.status !== 'APPROVED' ? { status: 'APPROVED', reviewedAt: new Date(), decisionNote: null } : {};
    const data = { ...rest, availability: rest.availability as Prisma.InputJsonValue };
    const p = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.consultantProfile.upsert({ where: { instructorId }, create: { instructorId, ...data, status: 'APPROVED' }, update: { ...data, ...approval } });
      if (offerings) await this.saveOfferings(tx, saved.id, offerings);
      const full = await tx.consultantProfile.findUniqueOrThrow({ where: { id: saved.id }, include: { offerings: { orderBy: { position: 'asc' } } } });
      if (input.enabled && !offersAnything(full)) {
        throw new BadRequestException({
          statusCode: 400,
          message: 'Validation failed',
          errors: [{ path: 'price30Egp', message: 'Offer at least one call length or offering before listing this expert' }],
        });
      }
      return full;
    });
    await this.audit.log({ actorId: admin.id, action: 'consultant.updated', entityType: 'ConsultantProfile', entityId: p.id, metadata: { instructorId, enabled: input.enabled } });
    return settingsOf(p);
  }

  /**
   * The speakers team approves or denies a speaker's request (or later stops an approved expert:
   * DENY unlists them; calls already paid for stay). The speaker is told in the app (no email).
   */
  async decide(admin: AuthUser, instructorId: string, input: ConsultantDecisionInput, now = new Date()): Promise<ConsultantApplicationDto> {
    const p = await this.prisma.consultantProfile.findUnique({ where: { instructorId }, include: { instructor: { select: { userId: true } } } });
    if (!p) throw new NotFoundException('Expert not found');
    const approve = input.decision === 'APPROVE';
    if (approve && p.status === 'APPROVED') throw new ConflictException({ code: 'ALREADY_APPROVED', message: 'This expert is already approved' });
    if (!approve && p.status === 'DENIED') throw new ConflictException({ code: 'ALREADY_DENIED', message: 'This request is already denied' });
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.consultantProfile.update({
        where: { id: p.id },
        data: approve ? { status: 'APPROVED', decisionNote: null, reviewedAt: now } : { status: 'DENIED', enabled: false, decisionNote: input.note, reviewedAt: now },
      });
      if (p.instructor.userId) {
        await this.notifications.create(
          p.instructor.userId,
          approve
            ? {
                type: 'consultant.approved',
                titleEn: 'You can now offer consultations',
                titleAr: 'تقدر دلوقتي تقدّم استشارات',
                bodyEn: 'Set your hours, prices and calendar, then show yourself on the consultations page.',
                bodyAr: 'حدد مواعيدك وأسعارك وتقويمك، وبعدها اظهر في صفحة الاستشارات.',
                link: '/consultations/expert',
              }
            : {
                type: 'consultant.denied',
                titleEn: 'Your consultations request was not approved',
                titleAr: 'طلبك لتقديم الاستشارات لم تتم الموافقة عليه',
                bodyEn: `Reason: ${input.note}`,
                bodyAr: `السبب: ${input.note}`,
                link: '/consultations/expert',
              },
          tx,
        );
      }
      return u;
    });
    await this.audit.log({ actorId: admin.id, action: approve ? 'consultant.approved' : 'consultant.denied', entityType: 'ConsultantProfile', entityId: p.id, metadata: { instructorId } });
    return applicationOf(updated);
  }

  // ------------------------------------------------------------------ requests (invoiced by hand)

  /** Asks for a REQUEST offering (e.g. a company consultation): the team gets it and follows up. */
  async request(session: AuthUser, slug: string, body: unknown): Promise<{ id: string }> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: session.id }, select: { emailVerifiedAt: true } });
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException({ code: 'EMAIL_NOT_VERIFIED', message: 'Confirm your email address before sending a request' });
    }
    const p = await this.listed(slug);
    if (p.instructor.userId === session.id) throw new BadRequestException({ code: 'OWN_PROFILE', message: "You can't request a consultation with yourself" });
    const parsed = consultationRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ statusCode: 400, message: 'Validation failed', errors: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    }
    const input: ConsultationRequestInput = parsed.data;
    const o = p.offerings.find((x) => x.id === input.offeringId && x.mode === 'REQUEST');
    if (!o) throw new BadRequestException({ code: 'OFFERING_NOT_FOUND', message: 'This expert does not offer that consultation any more' });
    const id = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${session.id} FOR NO KEY UPDATE`;
      const open = await tx.consultationRequest.count({ where: { userId: session.id, status: 'NEW' } });
      if (open >= CONSULTATION_MAX_OPEN_REQUESTS) {
        throw new ConflictException({ code: 'TOO_MANY_REQUESTS', message: 'We are still answering your earlier requests. We will be in touch soon.' });
      }
      const r = await tx.consultationRequest.create({
        data: {
          consultantId: p.id,
          offeringId: o.id,
          offeringNameEn: o.nameEn,
          offeringNameAr: o.nameAr,
          price: o.price,
          currency: o.currency,
          userId: session.id,
          company: input.company,
          phone: input.phone,
          message: input.message,
        },
        select: { id: true },
      });
      await this.audit.log({ actorId: session.id, action: 'consultation.requested', entityType: 'ConsultationRequest', entityId: r.id }, tx);
      return r.id;
    });
    await this.notifications
      .notifyAdmins(
        {
          type: 'consultation.request',
          titleEn: 'New consultation request',
          titleAr: 'طلب استشارة جديد',
          bodyEn: `${p.instructor.name}, ${o.nameEn}: ${input.company}`,
          bodyAr: `${p.instructor.nameAr || p.instructor.name}، ${o.nameAr}: ${input.company}`,
          link: '/admin/consultations',
        },
        ['FINANCE'],
      )
      .catch(() => undefined);
    return { id };
  }

  async adminRequests(): Promise<ConsultationRequestDto[]> {
    const include = {
      consultant: { include: { instructor: { select: { slug: true, name: true, nameAr: true } } } },
      user: { select: { email: true, profile: { select: { fullNameEn: true, fullNameAr: true } } } },
    } as const;
    // Every new one (oldest first, fair: at most 3 per account), then the latest handled ones.
    const [open, handled] = await Promise.all([
      this.prisma.consultationRequest.findMany({ where: { status: 'NEW' }, include, orderBy: { createdAt: 'asc' } }),
      this.prisma.consultationRequest.findMany({ where: { status: { not: 'NEW' } }, include, orderBy: { createdAt: 'desc' }, take: 300 }),
    ]);
    const rank = { CONTACTED: 0, CLOSED: 1 } as Record<string, number>;
    handled.sort((a, b) => rank[a.status]! - rank[b.status]! || b.createdAt.getTime() - a.createdAt.getTime());
    const rows = [...open, ...handled];
    return rows.map((r) => ({
      id: r.id,
      status: r.status as ConsultationRequestStatus,
      consultant: { slug: r.consultant.instructor.slug ?? '', name: r.consultant.instructor.name, nameAr: r.consultant.instructor.nameAr },
      offeringNameEn: r.offeringNameEn,
      offeringNameAr: r.offeringNameAr,
      price: r.price,
      currency: r.currency as ConsultationRequestDto['currency'],
      requester: { name: r.user.profile?.fullNameEn || r.user.profile?.fullNameAr || r.user.email.split('@')[0]!, email: r.user.email },
      company: r.company,
      phone: r.phone,
      message: r.message,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async setRequestStatus(admin: AuthUser, id: string, status: ConsultationRequestStatus): Promise<{ id: string; status: ConsultationRequestStatus }> {
    const r = await this.prisma.consultationRequest.updateMany({ where: { id }, data: { status } });
    if (r.count !== 1) throw new NotFoundException('Request not found');
    await this.audit.log({ actorId: admin.id, action: 'consultation.request_status', entityType: 'ConsultationRequest', entityId: id, metadata: { status } });
    return { id, status };
  }

  async adminBookings(status: ConsultationStatus | undefined, now = new Date()): Promise<ConsultationBookingAdminDto[]> {
    const rows = await this.prisma.consultationBooking.findMany({
      where: status ? { status } : {},
      include: bookingInclude,
      // The review queue oldest first (fair), everything else newest first.
      orderBy: { createdAt: status === 'PAYMENT_REVIEW' ? 'asc' : 'desc' },
      take: 500,
    });
    return this.adminDtos(rows, now);
  }

  async adminBooking(id: string, now = new Date()): Promise<ConsultationBookingAdminDto> {
    const b = await this.prisma.consultationBooking.findUnique({ where: { id }, include: bookingInclude });
    if (!b) throw new NotFoundException('Booking not found');
    return (await this.adminDtos([b], now))[0]!;
  }

  /** A short-lived link to the payment screenshot. Every view is audited. */
  async screenshotUrl(admin: AuthUser, id: string): Promise<{ url: string; mime: string | null; expiresIn: number }> {
    const b = await this.prisma.consultationBooking.findUnique({ where: { id }, select: { screenshotKey: true, screenshotMime: true } });
    if (!b) throw new NotFoundException('Booking not found');
    if (!b.screenshotKey) throw new NotFoundException({ code: 'SCREENSHOT_DELETED', message: 'The screenshot was deleted by the retention policy' });
    await this.audit.log({ actorId: admin.id, action: 'consultation.screenshot_viewed', entityType: 'ConsultationBooking', entityId: id });
    return { url: await this.storage.signedUrl(b.screenshotKey), mime: b.screenshotMime, expiresIn: SIGNED_URL_TTL_SECONDS };
  }

  /**
   * The payment checks out. With a time picked before paying, the call is booked at that time
   * (both sides get the confirmation); otherwise, or if that time can't be booked any more, the
   * student is emailed and notified to book one.
   */
  async approve(admin: AuthUser, id: string, now = new Date()): Promise<ConsultationBookingAdminDto> {
    const held = await this.review(admin, id, now, { status: 'PAID', paidAt: now }, 'approved');
    if (held) {
      try {
        const b = await this.prisma.consultationBooking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
        await this.confirmTime(b, held, admin.id, now, true);
      } catch (err) {
        this.logger.warn(`Consultation ${id}: the held time could not be booked (${err instanceof Error ? err.message : String(err)}); the student picks another`);
        await this.prisma.$transaction(async (tx) => {
          const b = await tx.consultationBooking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
          await this.reviewNotice(tx, b, 'approved');
        });
        this.outbox.kick();
      }
    }
    return this.adminBooking(id, now);
  }

  /** The payment doesn't check out: the student is told why. */
  async reject(admin: AuthUser, id: string, reason: string, now = new Date()): Promise<ConsultationBookingAdminDto> {
    await this.review(admin, id, now, { status: 'REJECTED', rejectionReason: reason }, 'rejected');
    return this.adminBooking(id, now);
  }

  /** Returns the held time to book when an approval has one (the student isn't told to pick then). */
  private async review(admin: AuthUser, id: string, now: Date, data: Prisma.ConsultationBookingUpdateManyMutationInput, kind: 'approved' | 'rejected'): Promise<Date | null> {
    const held = await this.prisma.$transaction(async (tx) => {
      const b = await tx.consultationBooking.findUnique({ where: { id }, include: bookingInclude });
      if (!b) throw new NotFoundException('Booking not found');
      if (b.studentId === admin.id) throw new ForbiddenException({ code: 'OWN_BOOKING', message: 'Another admin has to review your own payment' });
      if (b.status !== 'PAYMENT_REVIEW') throw new ConflictException({ code: 'ALREADY_REVIEWED', message: 'This payment has already been reviewed' });
      const r = await tx.consultationBooking.updateMany({ where: { id, status: 'PAYMENT_REVIEW' }, data: { ...data, reviewedById: admin.id, reviewedAt: now } });
      if (r.count !== 1) throw new ConflictException({ code: 'ALREADY_REVIEWED', message: 'This payment has already been reviewed' });
      await this.audit.log({ actorId: admin.id, action: `consultation.payment_${kind}`, entityType: 'ConsultationBooking', entityId: id }, tx);
      const after = { ...b, rejectionReason: (data.rejectionReason as string | undefined) ?? null };
      const heldAt = kind === 'approved' && b.requestedStartsAt && b.requestedStartsAt > now ? b.requestedStartsAt : null;
      if (!heldAt) await this.reviewNotice(tx, after, kind);
      return heldAt;
    });
    this.outbox.kick();
    return held;
  }

  /**
   * Tells the expert, by email and in the app, that someone booked and paid for a call with them
   * (the payment is under the academy's review; the confirmation with the link follows).
   */
  private async expertNewBooking(tx: Prisma.TransactionClient, b: Booking): Promise<void> {
    const to = this.recipient(b, 'expert');
    if (!to) return;
    const when = (l: Locale) => (b.requestedStartsAt ? formatDueAt(b.requestedStartsAt, l, b.consultant.timezone) : '');
    const session = (l: Locale) => (l === 'ar' ? b.offeringNameAr || b.offeringNameEn : b.offeringNameEn) ?? '';
    await this.outbox.enqueue(
      [
        {
          userId: to.id,
          locale: to.locale,
          category: 'consultation',
          lane: 'transactional',
          dedupeKey: `consultation-new-booking:${b.id}`,
          template: {
            name: 'consultationNewBooking',
            studentName: studentName(b.student, to.locale),
            session: session(to.locale),
            durationMin: b.durationMin,
            when: when(to.locale),
            note: b.note ?? '',
            reference: b.reference,
            url: this.bookingUrl(b, 'expert', to.locale),
          },
        },
      ],
      tx,
    );
    const name = { en: studentName(b.student, 'en'), ar: studentName(b.student, 'ar') };
    const whenEn = when('en');
    const whenAr = when('ar');
    await this.notifications.create(
      to.id,
      {
        type: 'consultation.new_booking',
        titleEn: `New booking: ${name.en} booked a ${b.durationMin}-minute call with you`,
        titleAr: `حجز جديد: حجز ${name.ar} مكالمة ${b.durationMin} دقيقة معك`,
        bodyEn: `${whenEn ? `Requested time: ${whenEn}. ` : ''}They paid; the academy is checking the payment, then you get the confirmation and meeting link.`,
        bodyAr: `${whenAr ? `الموعد المطلوب: ${whenAr}. ` : ''}تم الدفع، ويراجع فريق الأكاديمية الدفع، ثم يصلك التأكيد ورابط المكالمة.`,
        link: '/consultations/expert',
      },
      tx,
    );
  }

  /** The student's email and notification about a reviewed payment. */
  private async reviewNotice(tx: Prisma.TransactionClient, b: Booking, kind: 'approved' | 'rejected'): Promise<void> {
      await this.outbox.enqueue([this.studentEmail(b, kind, `consultation-${kind}:${b.id}`)], tx);
      const name = { en: expertName(b.consultant.instructor, 'en'), ar: expertName(b.consultant.instructor, 'ar') };
      await this.notifications.create(
        b.studentId,
        kind === 'approved'
          ? {
              type: 'consultation.paid',
              titleEn: `Payment confirmed: book your call with ${name.en}`,
              titleAr: `تأكد الدفع: احجز موعد مكالمتك مع ${name.ar}`,
              bodyEn: 'Pick one of the open times on your booking page.',
              bodyAr: 'اختر أحد المواعيد المتاحة من صفحة الحجز.',
              link: `/consultations/bookings/${b.id}`,
            }
          : {
              type: 'consultation.rejected',
              titleEn: `Payment not confirmed for your call with ${name.en}`,
              titleAr: `لم يتأكد الدفع لمكالمتك مع ${name.ar}`,
              bodyEn: `Reason: ${b.rejectionReason ?? ''}`,
              bodyAr: `السبب: ${b.rejectionReason ?? ''}`,
              link: `/consultations/bookings/${b.id}`,
            },
        tx,
      );
  }

  async adminCancel(admin: AuthUser, id: string, reason: string, now = new Date()): Promise<ConsultationBookingAdminDto> {
    await this.cancel(id, 'admin', admin.id, reason, now, (b) => (this.cancellable(b, now) ? null : 'Only paid calls that have not happened yet can be cancelled'));
    return this.adminBooking(id, now);
  }

  /** A paid call not booked yet, or a booked one still ahead. */
  private cancellable(b: ConsultationBooking, now: Date): boolean {
    return b.status === 'PAID' || (b.status === 'CONFIRMED' && b.startsAt !== null && b.startsAt > now);
  }

  // ------------------------------------------------------------------ deleted accounts

  /**
   * An account was deleted. As a student: their paid and pending calls are cancelled (refund due,
   * in Admin → Consultations) and the expert is told about booked ones. As an expert: they're
   * unlisted, their Google connection is dropped, and their paid calls are cancelled with the
   * students told. Never throws: deletion must not fail on this.
   */
  async releaseForDeletedAccount(userId: string, now = new Date()): Promise<void> {
    try {
      const reason = 'The account was closed';
      // Unlisted first, so no new payment lands while their calls are being cancelled.
      const profile = await this.prisma.consultantProfile.findFirst({ where: { instructor: { userId } } });
      if (profile) await this.prisma.consultantProfile.update({ where: { id: profile.id }, data: { enabled: false } });
      const open = { OR: [{ status: { in: UNBOOKED } }, { status: 'CONFIRMED', startsAt: { gt: now } }] };
      const asStudent = await this.prisma.consultationBooking.findMany({ where: { studentId: userId, ...open }, select: { id: true } });
      const asExpert = profile ? await this.prisma.consultationBooking.findMany({ where: { consultantId: profile.id, ...open }, select: { id: true } }) : [];
      for (const [rows, by] of [
        [asStudent, 'student'],
        [asExpert, 'expert'],
      ] as const) {
        for (const { id } of rows) {
          await this.cancel(id, by, userId, reason, now, () => null).catch(() => undefined);
        }
      }
      if (profile) {
        const token = profile.googleRefreshToken ? this.google.decrypt(profile.googleRefreshToken) : null;
        if (token) await this.google.revoke(token);
        await this.prisma.consultantProfile.update({ where: { id: profile.id }, data: { googleRefreshToken: null, googleEmail: null, googleConnectedAt: null, googleError: null } });
      }
    } catch (err) {
      this.logger.error(`Releasing consultations for a deleted account failed: ${(err as Error).name}`);
    }
  }

  // ------------------------------------------------------------------ jobs

  /** "Tomorrow" (22–24 h ahead) and "in 1 hour" (10–75 min ahead) emails for booked calls. Each sends once per time. */
  async queueReminders(now = new Date()): Promise<number> {
    const windows: { hours: 24 | 1; from: number; to: number }[] = [
      { hours: 24, from: 22 * 60, to: 24 * 60 },
      { hours: 1, from: 10, to: 75 },
    ];
    const messages: OutboxMessage[] = [];
    for (const w of windows) {
      const due = await this.prisma.consultationBooking.findMany({
        where: {
          status: 'CONFIRMED',
          startsAt: { gte: new Date(now.getTime() + w.from * 60_000), lte: new Date(now.getTime() + w.to * 60_000) },
          // Booked or moved in the last 2 hours: the confirmation just went out, no "tomorrow" email on top.
          ...(w.hours === 24 ? { updatedAt: { lt: new Date(now.getTime() - 2 * 3_600_000) } } : {}),
        },
        include: bookingInclude,
      });
      for (const b of due.filter(isBooked)) {
        for (const role of ['student', 'expert'] as const) {
          const to = this.recipient(b, role);
          if (!to) continue;
          messages.push({
            userId: to.id,
            locale: to.locale,
            category: 'consultation',
            lane: 'transactional',
            // The time is part of the key: a moved call is reminded again at its new time.
            dedupeKey: `consultation-reminder${w.hours}:${b.id}:${role}:${b.startsAt.getTime()}`,
            template: {
              name: 'consultationReminder',
              role,
              otherName: this.otherName(b, role, to.locale),
              when: this.when(b, role, to.locale),
              hours: w.hours,
              meetingUrl: this.linkOf(b),
              url: this.bookingUrl(b, role, to.locale),
            },
          });
        }
      }
    }
    const added = messages.length ? await this.outbox.enqueue(messages) : new Set<string>();
    return added.size;
  }

  /** Retention: screenshots older than the setting go (never one still waiting for review); the record stays. */
  async purgeOldScreenshots(now = new Date()): Promise<number> {
    const { screenshotRetentionDays } = await this.settings.get();
    const due = await this.prisma.consultationBooking.findMany({
      where: { screenshotKey: { not: null }, createdAt: { lt: new Date(now.getTime() - screenshotRetentionDays * 86_400_000) }, status: { not: 'PAYMENT_REVIEW' } },
      select: { id: true, screenshotKey: true },
      take: 500,
    });
    let removed = 0;
    for (const b of due) {
      try {
        await this.storage.delete(b.screenshotKey!);
      } catch {
        continue; // retried on the next run; the key stays referenced
      }
      await this.prisma.consultationBooking.update({ where: { id: b.id }, data: { screenshotKey: null, screenshotDeletedAt: now } });
      removed++;
    }
    return removed;
  }

  // ------------------------------------------------------------------ helpers

  /**
   * Cancels under the expert's lock, judging the rule (`refusal`: a message, or null to allow) on
   * the booking as it is now. A paid call cancelled this way is refunded (by hand). The call's
   * Google Calendar event (if any) is removed afterwards.
   */
  private async cancel(id: string, by: CancelledBy, actorId: string, reason: string, now: Date, refusal: (b: Booking) => string | null): Promise<void> {
    const b = await this.prisma.$transaction(async (tx) => {
      const head = await tx.consultationBooking.findUnique({ where: { id }, select: { consultantId: true } });
      if (!head) throw new NotFoundException('Booking not found');
      await this.lock(tx, head.consultantId);
      const current = await tx.consultationBooking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
      const refused = refusal(current);
      if (refused) throw new ConflictException({ code: 'CANNOT_CANCEL', message: refused });
      const r = await tx.consultationBooking.updateMany({
        where: { id: current.id, status: current.status, updatedAt: current.updatedAt },
        data: { status: 'CANCELLED', cancelledAt: now, cancelledBy: by, cancelReason: reason || null },
      });
      if (r.count !== 1) throw new ConflictException({ code: 'CHANGED', message: 'This booking changed meanwhile. Reload and try again.' });
      // Pay first: the money was sent even while the proof is under review, so any cancellation is refunded.
      const wasPaid = true;
      await this.audit.log({ actorId, action: 'consultation.cancelled', entityType: 'ConsultationBooking', entityId: current.id, metadata: { by, wasPaid } }, tx);
      // The student always hears; the expert only about calls that had a time (the others never reached them).
      const emails = [this.cancelledEmail(current, 'student', by, reason, wasPaid)];
      if (isBooked(current)) emails.push(this.cancelledEmail(current, 'expert', by, reason, wasPaid));
      await this.outbox.enqueue(emails.filter((e): e is OutboxMessage => e !== null), tx);
      return current;
    });
    this.outbox.kick();
    if (b.googleEventId) await this.withGoogle(b.consultant, (token) => this.google.deleteEvent(token, b.googleEventId!));
    this.googleBusyCache.delete(b.consultantId);
  }

  /** The call's link: set when it was booked (a Meet link, or the expert's fixed link then). */
  private linkOf(b: Booking): string {
    return b.meetingUrl || b.consultant.meetingUrl;
  }

  private dto(b: Booking, now: Date, as: 'student' | 'expert' | 'admin'): ConsultationBookingDto {
    const status = b.status as ConsultationStatus;
    return {
      id: b.id,
      reference: b.reference,
      status,
      durationMin: b.durationMin,
      priceEgp: b.priceEgp,
      discountEgp: b.discountEgp,
      couponCode: b.couponCode,
      requestedStartsAt: b.requestedStartsAt?.toISOString() ?? null,
      offering: b.offeringNameEn ? { nameEn: b.offeringNameEn, nameAr: b.offeringNameAr || b.offeringNameEn } : null,
      note: b.note,
      method: b.method as ConsultationWallet,
      transactionRef: as === 'expert' ? '' : b.transactionRef,
      createdAt: b.createdAt.toISOString(),
      paidAt: b.paidAt?.toISOString() ?? null,
      rejectionReason: b.rejectionReason,
      startsAt: b.startsAt?.toISOString() ?? null,
      endsAt: b.endsAt?.toISOString() ?? null,
      cancelledAt: b.cancelledAt?.toISOString() ?? null,
      cancelReason: b.cancelReason,
      meetingUrl: status === 'CONFIRMED' ? this.linkOf(b) || null : null,
      consultant: {
        slug: b.consultant.instructor.slug ?? '',
        name: b.consultant.instructor.name,
        nameAr: b.consultant.instructor.nameAr,
        photoUrl: b.consultant.instructor.photoUrl,
        horizonDays: b.consultant.horizonDays,
      },
      canBook: as === 'student' && status === 'PAID',
      rescheduleCount: b.rescheduleCount,
      canReschedule: as === 'student' && studentCanReschedule({ status, startsAt: b.startsAt, rescheduleCount: b.rescheduleCount }, now),
      canCancel: as !== 'student' && this.cancellable(b, now),
    };
  }

  /**
   * Admins: who paid, the proof, and other bookings or course payments that used the same
   * screenshot or reference (indexed lookups: the screenshot hash, and the reference as written).
   */
  private async adminDtos(rows: Booking[], now: Date): Promise<ConsultationBookingAdminDto[]> {
    const shas = [...new Set(rows.map((b) => b.screenshotSha256).filter((x): x is string => Boolean(x)))];
    const refs = [...new Set(rows.map((b) => b.transactionRef.trim()).filter(Boolean))];
    const keys = [...new Set(refs.map(normalizeTransactionRef).filter(Boolean))];
    const [others, payments] = await Promise.all([
      shas.length || refs.length
        ? this.prisma.consultationBooking.findMany({
            where: { OR: [...(shas.length ? [{ screenshotSha256: { in: shas } }] : []), ...(refs.length ? [{ transactionRef: { in: refs, mode: 'insensitive' as const } }] : [])] },
            select: { id: true, reference: true, screenshotSha256: true, transactionRef: true },
          })
        : [],
      shas.length || keys.length
        ? this.prisma.payment.findMany({
            where: { OR: [...(shas.length ? [{ screenshotSha256: { in: shas } }] : []), ...(keys.length ? [{ transactionRefKey: { in: keys } }] : [])] },
            select: { id: true, screenshotSha256: true, transactionRefKey: true },
          })
        : [],
    ]);
    return rows.map((b) => {
      const key = normalizeTransactionRef(b.transactionRef);
      const sameSha = (x: string | null) => Boolean(b.screenshotSha256 && x === b.screenshotSha256);
      const same = [
        ...others.filter((o) => o.id !== b.id && (sameSha(o.screenshotSha256) || (key && normalizeTransactionRef(o.transactionRef) === key))).map((o) => o.reference),
        ...payments.filter((p) => sameSha(p.screenshotSha256) || (key && p.transactionRefKey === key)).map((p) => `course payment ${p.id.slice(-6)}`),
      ];
      return {
        ...this.dto(b, now, 'admin'),
        student: { id: b.student.id, name: studentName(b.student), email: b.student.email },
        hasScreenshot: Boolean(b.screenshotKey),
        sameProofAs: [...new Set(same)],
      };
    });
  }

  /** What the expert sees: the student's name and note, never their email or payment proof. */
  private expertDto(b: Booking, now: Date): ConsultationBookingAdminDto {
    return { ...this.dto(b, now, 'expert'), student: { id: b.student.id, name: studentName(b.student), email: null }, hasScreenshot: false, sameProofAs: [] };
  }

  private recipient(b: Booking, role: 'student' | 'expert'): { id: string; locale: Locale } | null {
    if (role === 'student') return { id: b.student.id, locale: b.student.locale };
    const u = b.consultant.instructor.user;
    return u ? { id: u.id, locale: u.locale } : null;
  }

  private otherName(b: Booking, role: 'student' | 'expert', locale: Locale): string {
    return role === 'student' ? expertName(b.consultant.instructor, locale) : studentName(b.student, locale);
  }

  /** In the reader's time zone: the student's profile zone, the expert's working zone. */
  private when(b: Booked, role: 'student' | 'expert', locale: Locale): string {
    return formatDueAt(b.startsAt, locale, role === 'student' ? b.student.profile?.timezone : b.consultant.timezone);
  }

  private bookingUrl(b: Booking, role: 'student' | 'expert', locale: Locale): string {
    return this.email.url(locale, role === 'student' ? `/consultations/bookings/${b.id}` : '/consultations/expert');
  }

  private calendarTitle(b: Booking, role: 'student' | 'expert', locale: Locale): string {
    const other = this.otherName(b, role, locale);
    return locale === 'ar' ? `مكالمة مع ${other} (MLOps MENA)` : locale === 'fr' ? `Appel avec ${other} (MLOps MENA)` : `Call with ${other} (MLOps MENA)`;
  }

  /** To the student about their payment: received, approved (book a time) or rejected (why). */
  private studentEmail(b: Booking, kind: 'received' | 'approved' | 'rejected', dedupeKey: string): OutboxMessage {
    const locale = b.student.locale;
    return {
      userId: b.studentId,
      locale,
      category: 'consultation',
      lane: 'transactional',
      dedupeKey,
      template: {
        name: 'consultationPayment',
        kind,
        expertName: expertName(b.consultant.instructor, locale),
        durationMin: b.durationMin,
        priceEgp: b.priceEgp,
        reference: b.reference,
        reason: b.rejectionReason ?? '',
        url: this.bookingUrl(b, 'student', locale),
      },
    };
  }

  /** "Confirmed" when a time is booked, or "moved" after a reschedule (the new time is part of that key). */
  private confirmedEmails(b: Booked, moved: boolean): OutboxMessage[] {
    const out: OutboxMessage[] = [];
    const link = this.linkOf(b);
    for (const role of ['student', 'expert'] as const) {
      const to = this.recipient(b, role);
      if (!to) continue;
      const url = this.bookingUrl(b, role, to.locale);
      out.push({
        userId: to.id,
        locale: to.locale,
        category: 'consultation',
        lane: 'transactional',
        dedupeKey: moved ? `consultation-moved:${b.id}:${role}:${b.startsAt.getTime()}` : `consultation-confirmed:${b.id}:${role}`,
        template: {
          name: 'consultationConfirmed',
          role,
          moved,
          otherName: this.otherName(b, role, to.locale),
          when: this.when(b, role, to.locale),
          durationMin: b.durationMin,
          meetingUrl: link,
          // The link stays out of calendar entries (they get shared and synced); the booking page has it.
          calendarUrl: googleCalendarLink({ title: this.calendarTitle(b, role, to.locale), start: b.startsAt, end: b.endsAt, details: url }),
          icsUrl: `${this.env.WEB_URL}/api/consultations/bookings/${b.id}/calendar.ics`,
          url,
          note: role === 'expert' ? b.note : '',
        },
      });
    }
    return out;
  }

  private cancelledEmail(b: Booking, role: 'student' | 'expert', by: CancelledBy, reason: string, wasPaid: boolean): OutboxMessage | null {
    const to = this.recipient(b, role);
    if (!to) return null;
    return {
      userId: to.id,
      locale: to.locale,
      category: 'consultation',
      lane: 'transactional',
      dedupeKey: `consultation-cancelled:${b.id}:${role}`,
      template: {
        name: 'consultationCancelled',
        role,
        otherName: this.otherName(b, role, to.locale),
        when: isBooked(b) ? this.when(b, role, to.locale) : '',
        by,
        wasPaid,
        reason,
        url: this.bookingUrl(b, role, to.locale),
      },
    };
  }
}
