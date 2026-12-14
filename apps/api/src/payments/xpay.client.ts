import type { Locale } from '@academy/shared';
import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { CardPaymentType } from '@academy/shared';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';

/**
 * XPay's Checkout Session API (https://docs.xpay.app): the academy creates a hosted checkout
 * page, the student pays there (card with 3-D Secure, Fawry, Apple Pay), and XPay reports the
 * result by a signed webhook. Amounts are in minor units (piasters): 1,500 EGP is 150000.
 * Test and live differ only by the key (sk_test_ / sk_live_); the API address is the same.
 */

/** The fields of a Checkout Session the academy reads. */
export interface XpaySession {
  id: string;
  status: 'open' | 'complete' | 'expired';
  paymentStatus: 'paid' | 'unpaid' | 'no_payment_required';
  url: string | null;
  currency: string;
  /** Line items before fees, minor units. */
  amountSubtotal: number;
  /** What the customer pays, fees included, minor units. */
  amountTotal: number;
  expiresAt: string | null;
  livemode: boolean;
  paymentIntentId: string | null;
  metadata: Record<string, string> | null;
  fees?: { paymentMethodType?: string | null } | null;
  paymentIntent?: { id?: string; paymentMethodType?: string | null } | null;
}

export interface CreateSessionInput {
  /** Our CardCheckout-independent key: XPay returns the same session for a retried request. */
  idempotencyKey: string;
  amountMinor: number;
  currency: string;
  productName: string;
  returnUrl: string;
  cancelUrl: string;
  locale: Locale;
  externalCustomerId: string;
  paymentMethodTypes: CardPaymentType[];
  expiresAfterMinutes: number;
  metadata: Record<string, string>;
}

/** A webhook event's envelope; `data.object` is the full Checkout Session for checkout events. */
export interface XpayEvent {
  id: string;
  type: string;
  data: { object: { id?: string; object?: string } & Record<string, unknown> };
}

/** Oldest signature timestamp accepted, in seconds (XPay's own guidance). */
export const SIGNATURE_TOLERANCE_S = 300;

/**
 * Checks an `XPay-Signature: t=<unix>,v1=<hex>` header: HMAC-SHA256 of `${t}.${rawBody}` with
 * the endpoint's whsec_ secret, compared in constant time, and no older (or newer) than five
 * minutes so a captured request can't be replayed later.
 */
export function verifyXpaySignature(rawBody: Buffer, header: string | undefined, secret: string, nowMs = Date.now()): boolean {
  if (!header || !secret) return false;
  let t = '';
  const v1: string[] = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === 't') t = v;
    else if (k === 'v1') v1.push(v);
  }
  if (!/^\d{1,12}$/.test(t) || !v1.length) return false;
  if (Math.abs(nowMs / 1000 - Number(t)) > SIGNATURE_TOLERANCE_S) return false;
  const expected = createHmac('sha256', secret).update(`${t}.`).update(rawBody).digest();
  return v1.some((sig) => {
    if (!/^[0-9a-f]+$/i.test(sig) || sig.length !== expected.length * 2) return false;
    return timingSafeEqual(Buffer.from(sig, 'hex'), expected);
  });
}

const TIMEOUT_MS = 15_000;

@Injectable()
export class XpayClient {
  private readonly logger = new Logger(XpayClient.name);

  constructor(@Inject(ENV) private readonly env: Env) {}

  get enabled(): boolean {
    return Boolean(this.env.XPAY_SECRET_KEY);
  }

  get webhookSecret(): string | undefined {
    return this.env.XPAY_WEBHOOK_SECRET;
  }

  get paymentMethodTypes(): CardPaymentType[] {
    return this.env.XPAY_PAYMENT_METHODS.split(',').map((m) => m.trim() as CardPaymentType);
  }

  async createSession(input: CreateSessionInput): Promise<XpaySession> {
    return this.request<XpaySession>('POST', '/checkout/sessions', {
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: {
        mode: 'payment',
        uiMode: 'hosted',
        submitType: 'PAY',
        currency: input.currency,
        lineItems: [{ priceData: { currency: input.currency, unitAmount: input.amountMinor, productData: { name: input.productName } }, quantity: 1 }],
        afterCompletion: { type: 'redirect', redirect: { url: input.returnUrl } },
        cancelUrl: input.cancelUrl,
        locale: input.locale,
        externalCustomerId: input.externalCustomerId,
        paymentMethodTypes: input.paymentMethodTypes,
        expiresAfterMinutes: input.expiresAfterMinutes,
        metadata: input.metadata,
        // No feeConfig: whether the student pays XPay's fee is the account's fee setting
        // (fee pass-through, which XPay must approve), so it changes without a release.
      },
    });
  }

  async getSession(sessionId: string): Promise<XpaySession> {
    if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) throw new Error('Not an XPay checkout session id');
    return this.request<XpaySession>('GET', `/checkout/sessions/${sessionId}`);
  }

  private async request<T>(method: 'GET' | 'POST', path: string, opts: { headers?: Record<string, string>; body?: unknown } = {}): Promise<T> {
    if (!this.env.XPAY_SECRET_KEY) {
      throw new ServiceUnavailableException({ code: 'CARD_PAYMENTS_OFF', message: 'Online payment is not available' });
    }
    let res: Response;
    try {
      res = await fetch(`${this.env.XPAY_API_URL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.env.XPAY_SECRET_KEY}`,
          Accept: 'application/json',
          ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
          ...opts.headers,
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      this.logger.error(`XPay ${method} ${path.split('/').slice(0, 3).join('/')} failed: ${(err as Error).name}`);
      throw new ServiceUnavailableException({ code: 'CARD_PROVIDER_UNAVAILABLE', message: 'The payment provider is not responding. Try again in a minute.' });
    }
    if (!res.ok) {
      // XPay's error envelope: { error: { type, code, message, param }, request_id }. No secrets in it.
      const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; param?: string }; request_id?: string } | null;
      this.logger.error(
        `XPay ${method} ${path.split('/').slice(0, 3).join('/')} returned ${res.status}: ${body?.error?.code ?? ''} ${body?.error?.message ?? ''}` +
          `${body?.error?.param ? ` (${body.error.param})` : ''}${body?.request_id ? ` request ${body.request_id}` : ''}`,
      );
      throw new ServiceUnavailableException({ code: 'CARD_PROVIDER_ERROR', message: 'The payment provider refused the request. Try again, or pay by InstaPay or Vodafone Cash.' });
    }
    return (await res.json()) as T;
  }
}
