import { DEFAULT_EMAIL_CHAINS, DEFAULT_EMAIL_QUOTAS, type EmailProviderName } from '@academy/shared';
import { PROVIDER_COOLDOWN_MS, RouterTransport, type EmailUsageStore } from './email-router';
import { ALL_PROVIDERS_UNAVAILABLE, classifySendError, EmailSendError, EmailTransport, type EmailMessage } from './email.transport';

class Fake extends EmailTransport {
  sent: EmailMessage[] = [];
  fail: Error | null = null;
  async send(m: EmailMessage): Promise<void> {
    if (this.fail) throw this.fail;
    this.sent.push(m);
  }
}

class MemoryUsage implements EmailUsageStore {
  counts = new Map<string, number>();
  async usage(p: EmailProviderName): Promise<{ daily: number; monthly: number }> {
    const n = this.counts.get(p) ?? 0;
    return { daily: n, monthly: n };
  }
  async record(p: EmailProviderName): Promise<void> {
    this.counts.set(p, (this.counts.get(p) ?? 0) + 1);
  }
}

const msg = (priority?: 'critical' | 'normal'): EmailMessage => ({ to: 'a@b.co', subject: 's', html: 'h', text: 't', ...(priority ? { priority } : {}) });

function setup(opts: { only?: EmailProviderName[] } = {}) {
  const fakes = { resend: new Fake(), brevo: new Fake(), mailjet: new Fake() };
  const transports = Object.fromEntries(Object.entries(fakes).filter(([k]) => !opts.only || opts.only.includes(k as EmailProviderName)));
  const usage = new MemoryUsage();
  let now = new Date('2026-11-29T10:00:00Z');
  const router = new RouterTransport({ transports, chains: DEFAULT_EMAIL_CHAINS, quotas: DEFAULT_EMAIL_QUOTAS, usage, clock: () => now });
  return { fakes, usage, router, advance: (ms: number) => (now = new Date(now.getTime() + ms)) };
}

describe('RouterTransport', () => {
  it('sends critical mail through Resend and normal mail through Brevo, and counts each send', async () => {
    const { fakes, usage, router } = setup();
    await expect(router.send(msg('critical'))).resolves.toEqual({ provider: 'resend' });
    await expect(router.send(msg('normal'))).resolves.toEqual({ provider: 'brevo' });
    await expect(router.send(msg())).resolves.toEqual({ provider: 'brevo' }); // no priority = normal
    expect(fakes.resend.sent).toHaveLength(1);
    expect(fakes.brevo.sent).toHaveLength(2);
    expect(usage.counts.get('resend')).toBe(1);
    expect(usage.counts.get('brevo')).toBe(2);
  });

  it('never uses Resend for normal mail with the default chains', async () => {
    const { fakes, router } = setup({ only: ['resend'] });
    await expect(router.send(msg('normal'))).rejects.toMatchObject({ code: 'daily_quota_exceeded' });
    expect(fakes.resend.sent).toHaveLength(0);
  });

  it('moves to the next provider once one reaches 95% of its daily quota', async () => {
    const { fakes, usage, router } = setup();
    usage.counts.set('brevo', 285); // 95% of 300
    await expect(router.send(msg('normal'))).resolves.toEqual({ provider: 'mailjet' });
    expect(fakes.brevo.sent).toHaveLength(0);
  });

  it('falls back on an outage and skips that provider for 15 minutes', async () => {
    const { fakes, router, advance } = setup();
    fakes.brevo.fail = new EmailSendError('internal_server_error', 500);
    await expect(router.send(msg('normal'))).resolves.toEqual({ provider: 'mailjet' });
    fakes.brevo.fail = null;
    await expect(router.send(msg('normal'))).resolves.toEqual({ provider: 'mailjet' }); // still cooling down
    advance(PROVIDER_COOLDOWN_MS + 1);
    await expect(router.send(msg('normal'))).resolves.toEqual({ provider: 'brevo' });
  });

  it('treats a rejected API key (401/403) as a provider problem and tries the next one', async () => {
    const { fakes, router } = setup();
    fakes.resend.fail = new EmailSendError('invalid_api_key', 401);
    await expect(router.send(msg('critical'))).resolves.toEqual({ provider: 'brevo' });
  });

  it('does not retry an email the provider rejected (bad address) with another provider', async () => {
    const { fakes, router } = setup();
    fakes.brevo.fail = new EmailSendError('invalid_parameter', 400);
    await expect(router.send(msg('normal'))).rejects.toMatchObject({ code: 'invalid_parameter' });
    expect(fakes.mailjet.sent).toHaveLength(0);
  });

  it('skips a provider that reported its quota until the next UTC day', async () => {
    const { fakes, router, advance } = setup();
    fakes.brevo.fail = new EmailSendError('daily_quota_exceeded', 429);
    await router.send(msg('normal'));
    fakes.brevo.fail = null;
    advance(2 * 60 * 60_000);
    await expect(router.send(msg('normal'))).resolves.toEqual({ provider: 'mailjet' });
    advance(13 * 60 * 60_000); // past midnight UTC
    await expect(router.send(msg('normal'))).resolves.toEqual({ provider: 'brevo' });
  });

  it('when every provider is out: normal mail waits for tomorrow, critical mail is deferred (never dropped)', async () => {
    const { usage, router } = setup();
    for (const p of ['resend', 'brevo', 'mailjet']) usage.counts.set(p, 10_000);
    const normal = await router.send(msg('normal')).catch((e: unknown) => e);
    expect(classifySendError(normal)).toBe('quota');
    const critical = await router.send(msg('critical')).catch((e: unknown) => e);
    expect(critical).toMatchObject({ code: ALL_PROVIDERS_UNAVAILABLE });
    expect(classifySendError(critical)).toBe('deferred');
  });

  it('normal mail behind providers that are down is retried, not pushed to tomorrow', async () => {
    const { fakes, router } = setup();
    fakes.brevo.fail = new EmailSendError('internal_server_error', 500);
    fakes.mailjet.fail = new Error('ECONNRESET');
    const err = await router.send(msg('normal')).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'all_providers_down' });
    expect(classifySendError(err)).toBe('retryable');
  });

  it('keeps sending when the usage counter is unavailable', async () => {
    const { router, usage } = setup();
    usage.usage = async () => {
      throw new Error('db down');
    };
    usage.record = async () => {
      throw new Error('db down');
    };
    await expect(router.send(msg('critical'))).resolves.toEqual({ provider: 'resend' });
  });

  it('summarises usage for every provider, marking which ones are configured', async () => {
    const { router } = setup({ only: ['brevo'] });
    await router.send(msg('normal'));
    const summary = await router.summary();
    expect(summary.find((s) => s.provider === 'brevo')).toMatchObject({ configured: true, today: 1, month: 1, quota: DEFAULT_EMAIL_QUOTAS.brevo });
    expect(summary.find((s) => s.provider === 'resend')).toMatchObject({ configured: false });
  });
});
