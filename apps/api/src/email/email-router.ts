import { Logger } from '@nestjs/common';
import {
  EMAIL_PROVIDERS,
  EMAIL_QUOTA_WARN,
  hasQuotaLeft,
  type EmailPriority,
  type EmailProviderName,
  type EmailProviderUsage,
  type EmailQuota,
} from '@academy/shared';
import type { PrismaService } from '../prisma/prisma.service';
import {
  ALL_PROVIDERS_UNAVAILABLE,
  classifySendError,
  EmailSendError,
  EmailTransport,
  type EmailMessage,
  type SendOptions,
  type SendReceipt,
} from './email.transport';

/** How long a provider that failed (outage, rate limit, bad key) is skipped before trying it again. */
export const PROVIDER_COOLDOWN_MS = 15 * 60_000;

/** Sends per provider per UTC day, kept so the free quotas survive restarts and several instances. */
export interface EmailUsageStore {
  usage(provider: EmailProviderName, now: Date): Promise<{ daily: number; monthly: number }>;
  record(provider: EmailProviderName, now: Date): Promise<void>;
}

function utcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function utcMonthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function nextUtcDay(now: Date): Date {
  return new Date(utcDay(now).getTime() + 86_400_000);
}

/** The EmailProviderUsage table: one row per provider per UTC day. */
export class PrismaEmailUsageStore implements EmailUsageStore {
  constructor(private readonly prisma: PrismaService) {}

  async usage(provider: EmailProviderName, now: Date): Promise<{ daily: number; monthly: number }> {
    const rows = await this.prisma.emailProviderUsage.findMany({
      where: { provider, day: { gte: utcMonthStart(now) } },
      select: { day: true, count: true },
    });
    const today = utcDay(now).getTime();
    let daily = 0;
    let monthly = 0;
    for (const r of rows) {
      monthly += r.count;
      if (r.day.getTime() === today) daily += r.count;
    }
    return { daily, monthly };
  }

  async record(provider: EmailProviderName, now: Date): Promise<void> {
    const day = utcDay(now);
    await this.prisma.emailProviderUsage.upsert({
      where: { provider_day: { provider, day } },
      create: { provider, day, count: 1 },
      update: { count: { increment: 1 } },
    });
  }
}

export interface RouterOptions {
  transports: Partial<Record<EmailProviderName, EmailTransport>>;
  chains: Record<EmailPriority, readonly EmailProviderName[]>;
  quotas: Record<EmailProviderName, EmailQuota>;
  usage: EmailUsageStore;
  clock?: () => Date;
}

/**
 * Sends each email through the first provider in its chain (by priority) that is configured,
 * not cooling down after a failure and still inside its free quota (DEPLOY.md, "Email providers").
 *
 * - A provider that is down, rate-limited or rejects our key is skipped for 15 minutes and the
 *   next one is tried; one that reports its quota spent is skipped until the next UTC day.
 * - A rejection of the email itself (an invalid address, a validation error) is not retried
 *   with another provider: it would fail the same way.
 * - Nobody left: normal mail reports the daily quota (the outbox waits for tomorrow); critical
 *   mail reports ALL_PROVIDERS_UNAVAILABLE (the outbox tries again in a few minutes, without
 *   using up an attempt), so it is never given up on.
 */
export class RouterTransport extends EmailTransport {
  private readonly logger = new Logger('EmailRouter');
  private readonly cooldownUntil = new Map<EmailProviderName, number>();
  private readonly warnedMonth = new Map<EmailProviderName, string>();
  private readonly clock: () => Date;

  constructor(private readonly opts: RouterOptions) {
    super();
    this.clock = opts.clock ?? (() => new Date());
  }

  configured(provider: EmailProviderName): boolean {
    return Boolean(this.opts.transports[provider]);
  }

  async send(m: EmailMessage, options?: SendOptions): Promise<SendReceipt> {
    const priority = m.priority ?? 'normal';
    let providerTrouble = false;
    for (const name of this.opts.chains[priority]) {
      const transport = this.opts.transports[name];
      if (!transport) continue;
      const now = this.clock();
      if ((this.cooldownUntil.get(name) ?? 0) > now.getTime()) {
        providerTrouble = true;
        continue;
      }
      let used = { daily: 0, monthly: 0 };
      try {
        used = await this.opts.usage.usage(name, now);
      } catch (err) {
        // Better to send and miscount than to stop all email when the counter can't be read.
        this.logger.warn(`Could not read ${name} usage: ${(err as Error).name}`);
      }
      if (!hasQuotaLeft(used, this.opts.quotas[name])) continue;
      try {
        await transport.send(m, options);
      } catch (err) {
        const kind = classifySendError(err);
        const status = err instanceof EmailSendError ? err.statusCode : undefined;
        const providerSide = status === 401 || status === 403;
        if (kind === 'permanent' && !providerSide) throw err;
        if (kind === 'quota') {
          this.cooldownUntil.set(name, nextUtcDay(now).getTime());
        } else {
          this.cooldownUntil.set(name, now.getTime() + PROVIDER_COOLDOWN_MS);
          providerTrouble = true;
        }
        const code = err instanceof EmailSendError ? err.code : (err as Error).name;
        this.logger.warn(`${name} could not send (${code}${status ? ` ${status}` : ''}); trying the next provider`);
        continue;
      }
      await this.afterSend(name, now, used.monthly + 1);
      return { provider: name };
    }
    if (priority === 'critical') throw new EmailSendError(ALL_PROVIDERS_UNAVAILABLE, 503);
    if (providerTrouble) throw new EmailSendError('all_providers_down', 503);
    throw new EmailSendError('daily_quota_exceeded', 429);
  }

  private async afterSend(name: EmailProviderName, now: Date, monthly: number): Promise<void> {
    try {
      await this.opts.usage.record(name, now);
    } catch (err) {
      this.logger.warn(`Could not record ${name} usage: ${(err as Error).name}`);
    }
    const limit = this.opts.quotas[name].monthly;
    const month = now.toISOString().slice(0, 7);
    if (limit !== null && monthly >= limit * EMAIL_QUOTA_WARN && this.warnedMonth.get(name) !== month) {
      this.warnedMonth.set(name, month);
      this.logger.warn(`${name} has used ${monthly} of its ${limit} free emails this month (over ${Math.round(EMAIL_QUOTA_WARN * 100)}%)`);
    }
  }

  /** Today's and this month's sends per provider, for the admin summary. */
  async summary(): Promise<EmailProviderUsage[]> {
    const now = this.clock();
    return Promise.all(
      EMAIL_PROVIDERS.map(async (provider) => {
        const used = await this.opts.usage.usage(provider, now).catch(() => ({ daily: 0, monthly: 0 }));
        return { provider, configured: this.configured(provider), today: used.daily, month: used.monthly, quota: this.opts.quotas[provider] };
      }),
    );
  }
}
