import { Inject, Injectable } from '@nestjs/common';
import type { Locale } from '@academy/shared';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { EmailService } from '../email/email.service';

/**
 * Signed "leave the waiting list" links: `<entry id>.<HMAC>`. No account or expiry
 * needed, so the link in an old email keeps working. The key is derived from the
 * server secret for this purpose only, so these can never be used as session tokens.
 */
@Injectable()
export class WaitlistLinks {
  private readonly key: Buffer;
  /** A separate key, so a leave link can't be used to confirm (or the other way round). */
  private readonly confirmKey: Buffer;

  constructor(
    private readonly email: EmailService,
    @Inject(ENV) env: Env,
  ) {
    this.key = createHmac('sha256', env.JWT_ACCESS_SECRET).update('waitlist-leave-v1').digest();
    this.confirmKey = createHmac('sha256', env.JWT_ACCESS_SECRET).update('waitlist-confirm-v1').digest();
  }

  private sign(id: string, key = this.key): string {
    return createHmac('sha256', key).update(id).digest('base64url');
  }

  token(id: string): string {
    return `${id}.${this.sign(id)}`;
  }

  /** The entry id from a valid token, or null. */
  verify(token: string): string | null {
    return this.check(token, this.key);
  }

  /** The entry id from a valid "confirm your email" token, or null. */
  verifyConfirm(token: string): string | null {
    return this.check(token, this.confirmKey);
  }

  private check(token: string, key: Buffer): string | null {
    const [id, sig, extra] = token.split('.');
    if (!id || !sig || extra !== undefined) return null;
    const expected = Buffer.from(this.sign(id, key));
    const given = Buffer.from(sig);
    return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
  }

  /** The link a visitor opens to confirm their email (and so their place on the list). */
  confirmUrl(locale: Locale, id: string): string {
    return this.email.url(locale, `/waitlist/confirm?token=${encodeURIComponent(`${id}.${this.sign(id, this.confirmKey)}`)}`);
  }

  leaveUrl(locale: Locale, id: string): string {
    return this.email.url(locale, `/waitlist/leave?token=${encodeURIComponent(this.token(id))}`);
  }
}
