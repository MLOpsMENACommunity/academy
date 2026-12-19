import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { courseTakesPayments, normalizeTransactionRef, PAYMENTS_PAUSED_ERROR, type CardCheckoutDto, type CardCheckoutStartDto, type Locale } from '@academy/shared';
import type { CardCheckout } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { ApplicationWorkflow, PAYMENT_CLOSED_PAID_BY_CARD } from '../applications/workflow.service';
import { AuditService } from '../audit/audit.service';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentAlertsService, paymentAlerts } from '../telegram/payment-alerts.service';
import { CouponsService } from './coupons.service';
import { verifyXpaySignature, XpayClient, type XpayEvent, type XpaySession } from './xpay.client';

/** Statuses from which a student may start paying online (as for a manual proof). */
const PAYABLE = ['AWAITING_PAYMENT', 'PAYMENT_REJECTED'] as const;
/** How long the hosted page stays usable. A Fawry reference, once issued, outlives it. */
const CHECKOUT_MINUTES = 60;
/** An open page is reused while it has at least this long left. */
const REUSE_MARGIN_MS = 10 * 60_000;
/** Checkouts still waiting for XPay's answer. */
const UNSETTLED = ['OPEN', 'PENDING'] as const;

/** Thrown inside the transaction when another request settled the checkout first: rolls back quietly. */
class AlreadySettled extends Error {}

function toDto(c: CardCheckout): CardCheckoutDto {
  return {
    id: c.id,
    status: c.status,
    amount: c.amount,
    currency: c.currency,
    amountChargedMinor: c.amountChargedMinor,
    url: c.status === 'OPEN' && c.expiresAt.getTime() > Date.now() ? c.url : null,
    createdAt: c.createdAt.toISOString(),
  };
}

/**
 * Online payment of a paid course through XPay (card, Fawry, Apple Pay), next to the manual
 * InstaPay / Vodafone Cash proofs (payments.service.ts):
 * - the student starts a hosted XPay checkout for the amount due (course price less any coupon); XPay adds its fee on top
 *   when the account's fee pass-through is on;
 * - XPay's signed webhook, or the student's return to the academy, makes the API read the
 *   session back from XPay with the secret key. Only that answer counts: never the webhook
 *   body alone, never the redirect;
 * - a paid session writes a CARD Payment (already APPROVED, no human review) and enrols the
 *   student (CONFIRM_CARD_PAYMENT), once, however many times it is reported;
 * - money that arrives for an application that can no longer take it (enrolled, rejected or
 *   withdrawn meanwhile) is never applied: the checkout is marked NEEDS_REFUND and the finance
 *   team is told.
 */
@Injectable()
export class CardPaymentsService {
  private readonly logger = new Logger(CardPaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly workflow: ApplicationWorkflow,
    private readonly xpay: XpayClient,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly alerts: PaymentAlertsService,
    @Inject(ENV) private readonly env: Env,
    private readonly coupons: CouponsService,
  ) {}

  get enabled(): boolean {
    return this.xpay.enabled;
  }

  private async ownApplication(userId: string, applicationId: string) {
    const app = await this.prisma.application.findFirst({
      where: { id: applicationId, userId },
      include: { course: { select: { id: true, type: true, status: true, price: true, currency: true, titleEn: true, titleAr: true, recordingsPlatform: true } } },
    });
    if (!app) throw new NotFoundException('Application not found');
    if (app.course.type !== 'PAID') throw new BadRequestException({ code: 'NOT_PAID', message: 'This course is free' });
    return app;
  }

  /** Starts (or reuses) a hosted checkout and returns the page to send the student to. */
  async start(user: { id: string }, applicationId: string, locale: Locale): Promise<CardCheckoutStartDto> {
    const app = await this.ownApplication(user.id, applicationId);
    if (!(PAYABLE as readonly string[]).includes(app.status)) {
      throw new ConflictException({ code: 'NOT_AWAITING_PAYMENT', message: 'This application is not awaiting payment' });
    }
    if (!courseTakesPayments(app.course.status)) throw new ConflictException(PAYMENTS_PAUSED_ERROR);
    if (!this.xpay.enabled) {
      throw new ServiceUnavailableException({ code: 'CARD_PAYMENTS_OFF', message: 'Online payment is not available' });
    }
    if (app.course.recordingsPlatform === 'GOOGLE_DRIVE') {
      // Same rule as a manual payment: recordings are shared with this account (Risk 1).
      const profile = await this.prisma.profile.findUnique({ where: { userId: user.id }, select: { googleEmail: true } });
      if (!profile?.googleEmail) {
        throw new BadRequestException({ code: 'GOOGLE_EMAIL_REQUIRED', message: 'Add your Google account email to your profile first' });
      }
    }
    if (app.course.price <= 0) throw new BadRequestException({ code: 'NOT_PAID', message: 'This course has no price' });
    // The course price less the student's coupon, if any.
    const { amount } = await this.coupons.amountDue(applicationId, app.course.price);

    const recent = await this.prisma.cardCheckout.findMany({
      where: { applicationId, status: { in: [...UNSETTLED] } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    // An unpaid Fawry reference (PENDING) never blocks: the student may change their mind and pay
    // another way. If both are paid, the second one can't be applied and is marked NEEDS_REFUND.
    const reusable = recent.find(
      (c) => c.status === 'OPEN' && c.url && c.amount === amount && c.expiresAt.getTime() - Date.now() > REUSE_MARGIN_MS,
    );
    if (reusable?.url) return { url: reusable.url };

    const base = `${this.env.WEB_URL.replace(/\/$/, '')}/${locale}/dashboard/applications/${applicationId}`;
    const session = await this.xpay.createSession({
      idempotencyKey: randomUUID(),
      amountMinor: amount * 100,
      currency: app.course.currency,
      productName: locale === 'ar' ? app.course.titleAr : app.course.titleEn,
      returnUrl: `${base}?checkout=return#payment-title`,
      cancelUrl: `${base}?checkout=failed#payment-title`,
      // XPay's hosted page comes in English and Arabic only: French students get it in English.
      locale: locale === 'ar' ? 'ar' : 'en',
      externalCustomerId: user.id,
      paymentMethodTypes: this.xpay.paymentMethodTypes,
      expiresAfterMinutes: CHECKOUT_MINUTES,
      metadata: { applicationId, courseId: app.course.id },
    });
    if (!/^cs_(test|live)_/.test(session.id) || !session.url?.startsWith('https://')) {
      this.logger.error(`XPay returned an unusable checkout session (${session.id?.slice(0, 8) ?? 'no id'})`);
      throw new ServiceUnavailableException({ code: 'CARD_PROVIDER_ERROR', message: 'The payment provider refused the request. Try again, or pay by InstaPay or Vodafone Cash.' });
    }
    await this.prisma.cardCheckout.create({
      data: {
        applicationId,
        sessionId: session.id,
        amount,
        currency: app.course.currency,
        url: session.url,
        livemode: Boolean(session.livemode),
        expiresAt: session.expiresAt ? new Date(session.expiresAt) : new Date(Date.now() + CHECKOUT_MINUTES * 60_000),
      },
    });
    await this.audit.log({
      actorId: user.id,
      action: 'payment.card_checkout_started',
      entityType: 'Application',
      entityId: applicationId,
      metadata: { sessionId: session.id, amount },
    });
    return { url: session.url };
  }

  /**
   * The student's latest checkout. One still waiting is read back from XPay first, so the
   * return page shows the outcome even if the webhook hasn't arrived (or isn't set up locally).
   */
  async latest(userId: string, applicationId: string): Promise<CardCheckoutDto | null> {
    await this.ownApplication(userId, applicationId);
    const last = await this.prisma.cardCheckout.findFirst({ where: { applicationId }, orderBy: { createdAt: 'desc' } });
    if (!last) return null;
    if ((UNSETTLED as readonly string[]).includes(last.status) && this.xpay.enabled) {
      await this.settle(last.sessionId).catch((err: unknown) =>
        this.logger.warn(`Reading back checkout ${last.id} failed: ${(err as Error).name}`),
      );
      return toDto(await this.prisma.cardCheckout.findUniqueOrThrow({ where: { id: last.id } }));
    }
    return toDto(last);
  }

  /**
   * POST /api/webhooks/xpay. The signature proves the message is XPay's; the session is still
   * read back from XPay before any money is applied. Unknown sessions (payment links, another
   * site on the same account) are acknowledged and ignored, so XPay doesn't retry them.
   */
  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined): Promise<void> {
    const secret = this.xpay.webhookSecret;
    if (!secret) throw new ServiceUnavailableException({ code: 'WEBHOOK_NOT_CONFIGURED', message: 'Webhook not configured' });
    if (!rawBody?.length || !verifyXpaySignature(rawBody, signature, secret)) {
      throw new BadRequestException({ code: 'BAD_SIGNATURE', message: 'Invalid signature' });
    }
    let event: XpayEvent;
    try {
      event = JSON.parse(rawBody.toString('utf8')) as XpayEvent;
    } catch {
      throw new BadRequestException({ code: 'BAD_BODY', message: 'Invalid JSON' });
    }
    if (typeof event?.type !== 'string' || !event.type.startsWith('checkout.session.')) return;
    const sessionId = event.data?.object?.id;
    if (typeof sessionId !== 'string' || !/^cs_(test|live)_/.test(sessionId)) return;
    await this.settle(sessionId, event.type === 'checkout.session.async_payment_failed');
  }

  /** Brings a checkout up to date with XPay. Idempotent: safe for repeated webhooks and returns. */
  async settle(sessionId: string, asyncPaymentFailed = false): Promise<void> {
    const checkout = await this.prisma.cardCheckout.findUnique({ where: { sessionId } });
    if (!checkout || !(UNSETTLED as readonly string[]).includes(checkout.status)) return;
    const session = await this.xpay.getSession(sessionId);
    if (session.id !== sessionId) throw new Error('XPay answered for another session');

    if (session.status === 'complete' && session.paymentStatus === 'paid') {
      const problem = this.mismatch(checkout, session);
      if (problem) return this.needsRefund(checkout, session, problem);
      return this.confirm(checkout, session);
    }
    if (asyncPaymentFailed || session.status === 'expired') {
      await this.prisma.cardCheckout.updateMany({
        where: { id: checkout.id, status: { in: [...UNSETTLED] } },
        data: { status: asyncPaymentFailed ? 'FAILED' : 'EXPIRED', url: null, settledAt: new Date() },
      });
      return;
    }
    if (session.status === 'complete' && session.paymentStatus === 'unpaid') {
      // Fawry: a reference was issued; the money comes later (checkout.session.async_payment_succeeded).
      await this.prisma.cardCheckout.updateMany({ where: { id: checkout.id, status: 'OPEN' }, data: { status: 'PENDING', url: null } });
    }
  }

  /** A paid session must be exactly what we asked for, before fees. */
  private mismatch(checkout: CardCheckout, session: XpaySession): string | null {
    if (session.currency?.toUpperCase() !== checkout.currency.toUpperCase()) return 'currency';
    if (session.amountSubtotal !== checkout.amount * 100) return 'amount';
    if (session.metadata?.applicationId && session.metadata.applicationId !== checkout.applicationId) return 'application';
    return null;
  }

  private paymentDetails(session: XpaySession) {
    return {
      paymentIntentId: session.paymentIntentId ?? session.paymentIntent?.id ?? null,
      paymentMethodType: session.paymentIntent?.paymentMethodType ?? session.fees?.paymentMethodType ?? null,
      amountChargedMinor: Number.isInteger(session.amountTotal) ? session.amountTotal : null,
    };
  }

  private async confirm(checkout: CardCheckout, session: XpaySession): Promise<void> {
    const details = this.paymentDetails(session);
    let closedManual: string[] = [];
    try {
      await this.workflow.transition(checkout.applicationId, 'CONFIRM_CARD_PAYMENT', null, {
        reason: null,
        within: async (tx, app) => {
          const now = new Date();
          // Claim first: of two concurrent reports, only one gets past this.
          const claimed = await tx.cardCheckout.updateMany({
            where: { id: checkout.id, status: { in: [...UNSETTLED] } },
            data: { status: 'PAID', url: null, settledAt: now, ...details },
          });
          if (claimed.count === 0) throw new AlreadySettled();
          const profile = await tx.profile.findUnique({ where: { userId: app.userId }, select: { fullNameEn: true } });
          const ref = details.paymentIntentId ?? session.id;
          // A manual proof still under review is superseded (before the new payment exists).
          closedManual = await this.workflow.closePendingPayments(tx, app, null, PAYMENT_CLOSED_PAID_BY_CARD, 'paid_by_card');
          const payment = await tx.payment.create({
            data: {
              applicationId: app.id,
              method: 'CARD',
              amount: checkout.amount,
              currency: checkout.currency,
              transactionRef: ref,
              transactionRefKey: normalizeTransactionRef(ref),
              senderName: profile?.fullNameEn ?? '',
              senderPhone: '',
              paidAt: now,
              status: 'APPROVED',
              verifiedInHistory: true,
              reviewedAt: now,
            },
          });
          await tx.cardCheckout.update({ where: { id: checkout.id }, data: { paymentId: payment.id } });
          await this.audit.log(
            {
              actorId: null,
              action: 'payment.card_paid',
              entityType: 'Payment',
              entityId: payment.id,
              metadata: { applicationId: app.id, sessionId: session.id, amountChargedMinor: details.amountChargedMinor, livemode: session.livemode },
            },
            tx,
          );
        },
      });
    } catch (err) {
      if (err instanceof AlreadySettled) return;
      // The application can't take the payment any more (enrolled, rejected or withdrawn meanwhile).
      if (err instanceof ConflictException) return this.needsRefund(checkout, session, 'application_closed');
      throw err;
    }
    void this.prisma.application
      .findUnique({ where: { id: checkout.applicationId }, select: { course: { select: { titleEn: true, titleAr: true } } } })
      .then((a) => a && this.alerts.send(paymentAlerts.coursePaidOnline(a.course, checkout.amount, checkout.currency, checkout.applicationId)))
      .catch(() => undefined);
    for (const paymentId of closedManual) {
      await this.notifications
        .notifyAdmins(
          {
            type: 'admin.payment_closed',
            titleEn: 'A payment under review was closed',
            titleAr: 'تم إغلاق دفعة قيد المراجعة',
            bodyEn: 'The student paid online while their transfer proof was under review, so the proof was closed. If that transfer was also received, refund it.',
            bodyAr: 'دفع الطالب أونلاين بينما كان إثبات التحويل قيد المراجعة، لذا أُغلق الإثبات. إذا وصل ذلك التحويل أيضًا، فرتّب استرداده.',
            link: `/admin/payments/${paymentId}`,
          },
          ['FINANCE'],
        )
        .catch(() => this.logger.error('Telling the finance team about a closed payment failed'));
    }
  }

  private async needsRefund(checkout: CardCheckout, session: XpaySession, why: string): Promise<void> {
    const details = this.paymentDetails(session);
    const marked = await this.prisma.cardCheckout.updateMany({
      where: { id: checkout.id, status: { in: [...UNSETTLED] } },
      data: { status: 'NEEDS_REFUND', url: null, settledAt: new Date(), ...details },
    });
    if (marked.count === 0) return;
    this.logger.error(`Online payment ${checkout.id} for application ${checkout.applicationId} needs a refund (${why})`);
    await this.audit.log({
      actorId: null,
      action: 'payment.card_needs_refund',
      entityType: 'Application',
      entityId: checkout.applicationId,
      metadata: { sessionId: session.id, paymentIntentId: details.paymentIntentId, amountChargedMinor: details.amountChargedMinor, why },
    });
    await this.notifications
      .notifyAdmins(
        {
          type: 'admin.card_payment_refund',
          titleEn: 'An online payment needs a refund',
          titleAr: 'دفعة أونلاين تحتاج إلى استرداد',
          bodyEn: `XPay received a payment (${session.id}) the application could not take (${why}). Refund it from the XPay dashboard, or settle it with the student.`,
          bodyAr: `استلم XPay دفعة (${session.id}) لم يكن الطلب يستطيع قبولها. استردّها من لوحة XPay، أو تواصل مع الطالب لتسويتها.`,
          link: `/admin/applications/${checkout.applicationId}`,
        },
        ['FINANCE'],
      )
      .catch(() => this.logger.error('Telling the finance team about a refund failed'));
    void this.alerts.send(paymentAlerts.cardNeedsRefund(checkout.applicationId));
  }
}
