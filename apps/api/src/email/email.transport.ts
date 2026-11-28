import { Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { Resend } from 'resend';
import type { EmailPriority, EmailProviderName } from '@academy/shared';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers, e.g. List-Unsubscribe on bulk mail. */
  headers?: Record<string, string>;
  /** Which provider chain the router uses (EMAIL_PROVIDER=router); single providers ignore it. */
  priority?: EmailPriority;
}

/** What a transport reports about a successful send: which provider took it (the router sets it). */
export interface SendReceipt {
  provider?: EmailProviderName;
}

/** Per-send options a provider may honour. */
export interface SendOptions {
  /**
   * The provider sends at most one email per key (Resend keeps keys for 24 hours), so a
   * retry after a crash can't send the same outbox row twice. SMTP and log ignore it.
   */
  idempotencyKey?: string;
}

/** What a failed send means for the next try (see OutboxProcessor). */
export type SendErrorKind = 'retryable' | 'permanent' | 'quota' | 'deferred';

/** A provider rejection with enough detail to decide whether to retry (no addresses in it). */
export class EmailSendError extends Error {
  constructor(
    readonly code: string,
    readonly statusCode?: number,
  ) {
    super(`Email provider error: ${code}${statusCode ? ` (${statusCode})` : ''}`);
    this.name = 'EmailSendError';
  }

  /** Too many requests right now: worth retrying shortly. A daily quota is not. */
  get retryable(): boolean {
    return this.statusCode === 429 && !isQuotaCode(this.code);
  }
}

function isQuotaCode(code: string): boolean {
  return code === 'daily_quota_exceeded' || code === 'monthly_quota_exceeded';
}

/**
 * The router's "no provider can take critical mail right now" (every one out of quota or
 * down): retried soon without using up an attempt, so critical mail is never given up on.
 */
export const ALL_PROVIDERS_UNAVAILABLE = 'all_providers_unavailable';

/**
 * Sorts a send failure into what to do next:
 * - quota: the provider's daily (or monthly) limit; try again tomorrow, it isn't the email's fault.
 * - permanent: the provider rejected this email (invalid address, validation, a 5xx SMTP reply);
 *   retrying sends the same bad request again.
 * - deferred: the router found no provider for critical mail; try again in a few minutes.
 * - retryable: rate limits, provider outages, network errors and anything unrecognised.
 */
export function classifySendError(err: unknown): SendErrorKind {
  if (err instanceof EmailSendError) {
    if (err.code === ALL_PROVIDERS_UNAVAILABLE) return 'deferred';
    if (isQuotaCode(err.code)) return 'quota';
    // 429: rate limited. 409: the same idempotency key is still being processed.
    if (err.statusCode === 429 || err.statusCode === 409) return 'retryable';
    if (err.statusCode !== undefined && err.statusCode >= 400 && err.statusCode < 500) return 'permanent';
    return 'retryable';
  }
  // nodemailer: responseCode is the SMTP reply (5xx = permanent rejection, 4xx = try later).
  const smtp = (err as { responseCode?: number } | null)?.responseCode;
  if (typeof smtp === 'number' && smtp >= 500) return 'permanent';
  return 'retryable';
}

/**
 * Delivery adapter. Swapping provider (e.g. to Amazon SES) means adding one
 * class here and one case in email.module.ts; nothing else changes.
 */
export abstract class EmailTransport {
  abstract send(message: EmailMessage, options?: SendOptions): Promise<SendReceipt | void>;
}

export class SmtpTransport extends EmailTransport {
  private readonly transporter: Transporter;

  constructor(
    host: string,
    port: number,
    private readonly from: string,
  ) {
    super();
    this.transporter = nodemailer.createTransport({ host, port, secure: false });
  }

  async send(m: EmailMessage): Promise<void> {
    await this.transporter.sendMail({ from: this.from, to: m.to, subject: m.subject, html: m.html, text: m.text, headers: m.headers });
  }
}

export class ResendTransport extends EmailTransport {
  private readonly client: Resend;

  constructor(
    apiKey: string,
    private readonly from: string,
  ) {
    super();
    this.client = new Resend(apiKey);
  }

  async send(m: EmailMessage, options: SendOptions = {}): Promise<void> {
    const { error } = await this.client.emails.send(
      {
        from: this.from,
        to: m.to,
        subject: m.subject,
        html: m.html,
        text: m.text,
        ...(m.headers ? { headers: m.headers } : {}),
      },
      options.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : undefined,
    );
    if (error) throw new EmailSendError(error.name, (error as { statusCode?: number }).statusCode ?? undefined);
  }
}

/** Splits "Name <address>" (EMAIL_FROM) into its parts; a bare address has no name. */
export function parseFrom(from: string): { address: string; name?: string } {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  if (!m) return { address: from.trim() };
  const name = m[1]!.replace(/^"|"$/g, '').trim();
  return name ? { address: m[2]!.trim(), name } : { address: m[2]!.trim() };
}

/** Cloudflare API error codes (email/sending/send) that mean "this account can't send right now". */
const CLOUDFLARE_PAUSED = new Set([10105, 10203, 10207]);

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Cloudflare Email Service (Email Sending), through its REST API: one POST per email, no SDK.
 * Needs the sending domain onboarded in the account (DEPLOY.md, "Email") and an account API
 * token with Email Sending: Edit. Cloudflare has no idempotency keys, so a crash between the
 * send and the outbox update can send a row twice (the outbox's lease keeps that rare).
 *
 * Errors become EmailSendError so the outbox decides as it does for Resend:
 *   - the daily quota of a new account ("daily" in the message) waits for tomorrow,
 *   - 429 (10004, throttled) is retried shortly,
 *   - sending disabled or the account paused (10105, 10203, 10207) is retried later: it isn't
 *     the email's fault, and failing every queued row for it would lose them,
 *   - other 4xx (an invalid or suppressed address, a rejected header) and a permanent bounce
 *     or suppressed recipient reported in the response fail that one email.
 */
export class CloudflareTransport extends EmailTransport {
  private readonly url: string;
  private readonly from: { address: string; name?: string };

  constructor(
    accountId: string,
    private readonly apiToken: string,
    from: string,
    private readonly fetchFn: Fetch = (url, init) => fetch(url, init),
  ) {
    super();
    this.url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/email/sending/send`;
    this.from = parseFrom(from);
  }

  async send(m: EmailMessage): Promise<void> {
    let res: Response;
    try {
      res = await this.fetchFn(this.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.apiToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: this.from,
          to: [m.to],
          subject: m.subject,
          html: m.html,
          text: m.text,
          ...(m.headers ? { headers: m.headers } : {}),
        }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err) {
      throw new EmailSendError(`network_${(err as Error).name}`);
    }
    const body = (await res.json().catch(() => null)) as {
      success?: boolean;
      errors?: { code?: number; message?: string }[];
      result?: { permanent_bounces?: unknown[]; suppressed_recipients?: unknown[] } | null;
    } | null;
    if (res.ok && body?.success) {
      if (body.result?.permanent_bounces?.length) throw new EmailSendError('permanent_bounce', 400);
      // An earlier hard bounce or complaint: Cloudflare accepts the request but doesn't send.
      if (body.result?.suppressed_recipients?.length) throw new EmailSendError('suppressed_recipient', 400);
      return;
    }
    const first = body?.errors?.[0];
    const code = first?.code;
    if (/daily/i.test(first?.message ?? '')) throw new EmailSendError('daily_quota_exceeded', 429);
    if (code !== undefined && CLOUDFLARE_PAUSED.has(code)) throw new EmailSendError(`cloudflare_${code}`, 503);
    throw new EmailSendError(code !== undefined ? `cloudflare_${code}` : 'cloudflare_error', res.status);
  }
}

/** Reads a JSON error body without failing on an empty or non-JSON one. */
async function jsonBody<T>(res: Response): Promise<T | null> {
  return (await res.json().catch(() => null)) as T | null;
}

/**
 * Brevo transactional email (free plan: 300 emails a day), through its REST API:
 * POST https://api.brevo.com/v3/smtp/email with the `api-key` header
 * (https://developers.brevo.com/reference/sendtransacemail). Success is 201 with a messageId.
 * Errors are { code, message }: 429 is a rate limit (retried shortly); running out of the plan's
 * sends (not_enough_credits) waits for tomorrow; 401/403 (a bad or revoked key) is a provider
 * problem, so the router moves on to the next provider; other 4xx reject this email.
 * Brevo has no idempotency key, so the outbox lease is what keeps a resend rare.
 */
export class BrevoTransport extends EmailTransport {
  static readonly URL = 'https://api.brevo.com/v3/smtp/email';
  private readonly from: { address: string; name?: string };

  constructor(
    private readonly apiKey: string,
    from: string,
    private readonly fetchFn: Fetch = (url, init) => fetch(url, init),
  ) {
    super();
    this.from = parseFrom(from);
  }

  async send(m: EmailMessage): Promise<void> {
    let res: Response;
    try {
      res = await this.fetchFn(BrevoTransport.URL, {
        method: 'POST',
        headers: { 'api-key': this.apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: this.from.address, ...(this.from.name ? { name: this.from.name } : {}) },
          to: [{ email: m.to }],
          subject: m.subject,
          htmlContent: m.html,
          textContent: m.text,
          ...(m.headers ? { headers: m.headers } : {}),
        }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err) {
      throw new EmailSendError(`network_${(err as Error).name}`);
    }
    if (res.ok) return;
    const body = await jsonBody<{ code?: string; message?: string }>(res);
    const code = String(body?.code ?? 'error').replace(/\s+/g, '_').toLowerCase();
    if (/credit/.test(code) || /daily|quota|limit/i.test(body?.message ?? '')) throw new EmailSendError('daily_quota_exceeded', 429);
    throw new EmailSendError(`brevo_${code}`.slice(0, 64), res.status);
  }
}

/**
 * Mailjet Send API v3.1 (free plan: 200 emails a day, 6,000 a month): POST
 * https://api.mailjet.com/v3.1/send with basic auth (API key : secret key)
 * (https://dev.mailjet.com/email/guides/send-api-v31/). The response lists each message with
 * Status "success" or "error" and its Errors (ErrorCode, StatusCode). The outbox id goes in
 * CustomID for tracing; Mailjet has no idempotency key either.
 */
export class MailjetTransport extends EmailTransport {
  static readonly URL = 'https://api.mailjet.com/v3.1/send';
  private readonly from: { address: string; name?: string };
  private readonly auth: string;

  constructor(
    apiKey: string,
    apiSecret: string,
    from: string,
    private readonly fetchFn: Fetch = (url, init) => fetch(url, init),
  ) {
    super();
    this.from = parseFrom(from);
    this.auth = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`;
  }

  async send(m: EmailMessage, options: SendOptions = {}): Promise<void> {
    let res: Response;
    try {
      res = await this.fetchFn(MailjetTransport.URL, {
        method: 'POST',
        headers: { authorization: this.auth, 'content-type': 'application/json' },
        body: JSON.stringify({
          Messages: [
            {
              From: { Email: this.from.address, ...(this.from.name ? { Name: this.from.name } : {}) },
              To: [{ Email: m.to }],
              Subject: m.subject,
              TextPart: m.text,
              HTMLPart: m.html,
              ...(m.headers ? { Headers: m.headers } : {}),
              ...(options.idempotencyKey ? { CustomID: options.idempotencyKey.slice(0, 64) } : {}),
            },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err) {
      throw new EmailSendError(`network_${(err as Error).name}`);
    }
    const body = await jsonBody<{
      Messages?: { Status?: string; Errors?: { ErrorCode?: string; StatusCode?: number }[] }[];
      ErrorMessage?: string;
      StatusCode?: number;
    }>(res);
    const msg = body?.Messages?.[0];
    if (res.ok && msg?.Status === 'success') return;
    const first = msg?.Errors?.[0];
    const status = first?.StatusCode ?? body?.StatusCode ?? res.status;
    const code = first?.ErrorCode ?? 'error';
    if (/quota|limit/i.test(`${code} ${body?.ErrorMessage ?? ''}`) && status !== 401 && status !== 403) {
      throw new EmailSendError('daily_quota_exceeded', 429);
    }
    throw new EmailSendError(`mailjet_${code}`.slice(0, 64), status >= 400 ? status : res.status);
  }
}

export interface EmailGuardOptions {
  /** Comma-separated addresses or "@domain" entries that receive their own mail. */
  allowlist: string;
  /** Where everyone else's mail goes; without it, their mail is dropped. */
  redirectTo?: string;
}

/**
 * Wraps the real transport outside production (staging) so it never emails arbitrary
 * people: allowlisted recipients get their mail, everyone else's is redirected to one
 * address with the original recipient in the subject, or dropped if there is no redirect.
 */
export class GuardedTransport extends EmailTransport {
  private readonly logger = new Logger('Email');
  private readonly addresses = new Set<string>();
  private readonly domains = new Set<string>();
  private readonly redirectTo?: string;

  constructor(
    private readonly inner: EmailTransport,
    opts: EmailGuardOptions,
  ) {
    super();
    for (const raw of opts.allowlist.split(',')) {
      const entry = raw.trim().toLowerCase();
      if (!entry) continue;
      if (entry.startsWith('@')) this.domains.add(entry.slice(1));
      else this.addresses.add(entry);
    }
    this.redirectTo = opts.redirectTo?.trim() || undefined;
    if (this.redirectTo) this.addresses.add(this.redirectTo.toLowerCase());
  }

  /** True when either option is set, i.e. the guard should be installed. */
  static enabled(opts: EmailGuardOptions): boolean {
    return Boolean(opts.allowlist.trim() || opts.redirectTo?.trim());
  }

  allows(to: string): boolean {
    const address = to.trim().toLowerCase();
    return this.addresses.has(address) || this.domains.has(address.slice(address.lastIndexOf('@') + 1));
  }

  async send(m: EmailMessage, options?: SendOptions): Promise<SendReceipt | void> {
    if (this.allows(m.to)) return this.inner.send(m, options);
    if (!this.redirectTo) {
      // Never log the address itself.
      this.logger.warn(`[email guard] dropped "${m.subject}": recipient not on EMAIL_ALLOWLIST`);
      return;
    }
    return this.inner.send({ ...m, to: this.redirectTo, subject: `[to ${m.to}] ${m.subject}` }, options);
  }
}

/** Development fallback: logs the subject only (never addresses or bodies). */
export class LogTransport extends EmailTransport {
  private readonly logger = new Logger('Email');

  async send(m: EmailMessage): Promise<void> {
    this.logger.log(`[log transport] would send "${m.subject}"`);
  }
}
