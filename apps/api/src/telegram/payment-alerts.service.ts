import { CONSULTATION_WALLET_LABELS, type Locale } from '@academy/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramApi, type TelegramError } from './telegram-api';

/** One alert in every language; the admin gets theirs. Plain text (no Markdown). */
export type PaymentAlert = { text: Record<Locale, string>; /** Path without locale, e.g. /admin/payments */ link: string };

/**
 * Telegram alerts for money coming in, to the admins who see payments (SUPER and FINANCE) and
 * connected their Telegram account (Profile → Community → Connect Telegram), and to the optional
 * TELEGRAM_ALERTS_CHAT_ID (a team group, or one person's chat with the bot). Only what the
 * finance team needs to go and look: never the student's name, phone or the transfer details,
 * which stay on the academy. Best effort: never throws and never delays the student.
 */
@Injectable()
export class PaymentAlertsService {
  private readonly logger = new Logger(PaymentAlertsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly api: TelegramApi,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Sends in the background; returns how many admins it was sent to (for tests). */
  send(alert: PaymentAlert): Promise<number> {
    return this.deliver(alert).catch((err: unknown) => {
      this.logger.warn(`Payment alert failed: ${(err as Error).name}`);
      return 0;
    });
  }

  private async deliver(alert: PaymentAlert): Promise<number> {
    if (!this.api.isEnabled()) return 0;
    const admins = await this.prisma.user.findMany({
      where: {
        role: 'ADMIN',
        deletedAt: null,
        adminPermissions: { hasSome: ['SUPER', 'FINANCE'] },
        profile: { telegramUserId: { not: null } },
      },
      select: { locale: true, profile: { select: { telegramUserId: true } } },
    });
    let sent = 0;
    const group = this.env.TELEGRAM_ALERTS_CHAT_ID;
    if (group) {
      // A shared chat: English then Arabic, like the bot's other messages to people it doesn't know.
      const text = `${alert.text.en}\n\n${alert.text.ar}\n${this.env.WEB_URL}/en${alert.link}`;
      try {
        await this.api.sendMessage(Number(group), text);
        sent++;
      } catch (err) {
        this.logger.warn(`Payment alert to the alerts chat not delivered: ${(err as TelegramError).description ?? (err as Error).name}`);
      }
    }
    for (const a of admins) {
      const chatId = a.profile?.telegramUserId;
      if (!chatId) continue;
      const text = `${alert.text[a.locale]}\n${this.env.WEB_URL}/${a.locale}${alert.link}`;
      try {
        await this.api.sendMessage(chatId, text);
        sent++;
      } catch (err) {
        // An admin who never pressed Start, or blocked the bot, can't be messaged.
        this.logger.warn(`Payment alert not delivered: ${(err as TelegramError).description ?? (err as Error).name}`);
      }
    }
    return sent;
  }
}

const money = (amount: number, currency: string) => `${amount.toLocaleString('en-US')} ${currency}`;
const method = (m: string, l: Locale) => (CONSULTATION_WALLET_LABELS as Record<string, Record<Locale, string> | undefined>)[m]?.[l] ?? m;
type Course = { titleEn: string; titleAr: string };

export const paymentAlerts = {
  /** A student sent a transfer proof for a paid course. */
  courseProof: (course: Course, amount: number, currency: string, via: string, applicationId: string): PaymentAlert => ({
    text: {
      en: `💰 New course payment to review\n${course.titleEn}: ${money(amount, currency)} by ${method(via, 'en')}`,
      ar: `💰 دفعة دورة جديدة للمراجعة\n${course.titleAr || course.titleEn}: ${money(amount, currency)} عبر ${method(via, 'ar')}`,
      fr: `💰 Nouveau paiement de cours à vérifier\n${course.titleEn} : ${money(amount, currency)} par ${method(via, 'fr')}`,
    },
    link: `/admin/applications/${applicationId}`,
  }),

  /** XPay confirmed an online payment: the student is enrolled, nothing to review. */
  coursePaidOnline: (course: Course, amount: number, currency: string, applicationId: string): PaymentAlert => ({
    text: {
      en: `✅ Online payment received\n${course.titleEn}: ${money(amount, currency)} (card, confirmed by XPay)`,
      ar: `✅ وصلت دفعة أونلاين\n${course.titleAr || course.titleEn}: ${money(amount, currency)} (بطاقة، أكّدها XPay)`,
      fr: `✅ Paiement en ligne reçu\n${course.titleEn} : ${money(amount, currency)} (carte, confirmé par XPay)`,
    },
    link: `/admin/applications/${applicationId}`,
  }),

  /** XPay took money the application could not accept. */
  cardNeedsRefund: (applicationId: string): PaymentAlert => ({
    text: {
      en: '⚠️ An online payment needs a refund: XPay received money the application could not take.',
      ar: '⚠️ دفعة أونلاين تحتاج إلى استرداد: استلم XPay مبلغًا لم يكن الطلب يستطيع قبوله.',
      fr: '⚠️ Un paiement en ligne doit être remboursé : XPay a reçu un montant que la candidature ne pouvait pas accepter.',
    },
    link: `/admin/applications/${applicationId}`,
  }),

  /** A student paid for a consultation and sent the proof. */
  consultationProof: (expert: { en: string; ar: string }, durationMin: number, price: number, via: string): PaymentAlert => ({
    text: {
      en: `💰 New consultation payment to review\n${expert.en}, ${durationMin} min: ${money(price, 'EGP')} by ${method(via, 'en')}`,
      ar: `💰 دفعة استشارة جديدة للمراجعة\n${expert.ar}، ${durationMin} دقيقة: ${money(price, 'EGP')} عبر ${method(via, 'ar')}`,
      fr: `💰 Nouveau paiement de consultation à vérifier\n${expert.en}, ${durationMin} min : ${money(price, 'EGP')} par ${method(via, 'fr')}`,
    },
    link: '/admin/consultations',
  }),
};
