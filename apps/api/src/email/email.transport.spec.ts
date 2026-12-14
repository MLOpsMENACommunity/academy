import {
  BrevoTransport,
  classifySendError,
  CloudflareTransport,
  EmailSendError,
  EmailTransport,
  GuardedTransport,
  MailjetTransport,
  parseFrom,
  ResendTransport,
  type EmailMessage,
} from './email.transport';

class FakeTransport extends EmailTransport {
  sent: EmailMessage[] = [];
  async send(m: EmailMessage): Promise<void> {
    this.sent.push(m);
  }
}

const message = (to: string): EmailMessage => ({ to, subject: 'Welcome', html: '<p>hi</p>', text: 'hi' });

describe('GuardedTransport (staging email guard)', () => {
  it('is only installed when an allowlist or redirect is configured', () => {
    expect(GuardedTransport.enabled({ allowlist: '' })).toBe(false);
    expect(GuardedTransport.enabled({ allowlist: ' ', redirectTo: '' })).toBe(false);
    expect(GuardedTransport.enabled({ allowlist: '', redirectTo: 'admin@mlopsmena.com' })).toBe(true);
    expect(GuardedTransport.enabled({ allowlist: '@mlopsmena.com' })).toBe(true);
  });

  it('delivers allowlisted addresses and domains unchanged, case-insensitively', async () => {
    const inner = new FakeTransport();
    const guard = new GuardedTransport(inner, { allowlist: 'Tester@Example.com, @mlopsmena.com', redirectTo: 'admin@mlopsmena.com' });
    await guard.send(message('tester@example.com'));
    await guard.send(message('someone@MLOPSMENA.com'));
    expect(inner.sent.map((m) => [m.to, m.subject])).toEqual([
      ['tester@example.com', 'Welcome'],
      ['someone@MLOPSMENA.com', 'Welcome'],
    ]);
  });

  it('redirects everyone else to the redirect address, naming the original recipient in the subject', async () => {
    const inner = new FakeTransport();
    const guard = new GuardedTransport(inner, { allowlist: '', redirectTo: 'admin@mlopsmena.com' });
    await guard.send(message('student@gmail.com'));
    expect(inner.sent).toEqual([
      { to: 'admin@mlopsmena.com', subject: '[to student@gmail.com] Welcome', html: '<p>hi</p>', text: 'hi' },
    ]);
  });

  it('does not treat a lookalike domain as allowlisted', async () => {
    const inner = new FakeTransport();
    const guard = new GuardedTransport(inner, { allowlist: '@mlopsmena.com', redirectTo: 'admin@mlopsmena.com' });
    await guard.send(message('x@evil-mlopsmena.com'));
    await guard.send(message('x@mlopsmena.com.evil.io'));
    expect(inner.sent.map((m) => m.to)).toEqual(['admin@mlopsmena.com', 'admin@mlopsmena.com']);
  });

  it('always lets the redirect address itself through', async () => {
    const inner = new FakeTransport();
    const guard = new GuardedTransport(inner, { allowlist: '', redirectTo: 'admin@mlopsmena.com' });
    await guard.send(message('Admin@mlopsmena.com'));
    expect(inner.sent.map((m) => [m.to, m.subject])).toEqual([['Admin@mlopsmena.com', 'Welcome']]);
  });

  it('drops mail outside the allowlist when there is no redirect address', async () => {
    const inner = new FakeTransport();
    const guard = new GuardedTransport(inner, { allowlist: 'tester@example.com' });
    await guard.send(message('student@gmail.com'));
    expect(inner.sent).toEqual([]);
  });
});

describe('send error classes (what the outbox does next)', () => {
  it.each([
    [new EmailSendError('daily_quota_exceeded', 429), 'quota'],
    [new EmailSendError('monthly_quota_exceeded', 429), 'quota'],
    [new EmailSendError('rate_limit_exceeded', 429), 'retryable'],
    [new EmailSendError('concurrent_idempotent_requests', 409), 'retryable'],
    [new EmailSendError('validation_error', 422), 'permanent'],
    [new EmailSendError('invalid_from_address', 403), 'permanent'],
    [new EmailSendError('internal_server_error', 500), 'retryable'],
    [new EmailSendError('application_error'), 'retryable'],
    [Object.assign(new Error('mailbox unavailable'), { responseCode: 550 }), 'permanent'],
    [Object.assign(new Error('try later'), { responseCode: 421 }), 'retryable'],
    [new Error('ECONNRESET'), 'retryable'],
  ])('%s → %s', (err, kind) => {
    expect(classifySendError(err)).toBe(kind);
  });
});

describe('ResendTransport', () => {
  it('passes the idempotency key and headers to Resend', async () => {
    const t = new ResendTransport('re_test_key', 'Academy <a@x.test>');
    const send = jest.fn().mockResolvedValue({ data: { id: 'x' }, error: null });
    (t as unknown as { client: { emails: { send: typeof send } } }).client = { emails: { send } };
    await t.send({ ...message('s@x.test'), headers: { 'List-Unsubscribe': '<https://x/u>' } }, { idempotencyKey: 'outbox/abc' });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 's@x.test', headers: { 'List-Unsubscribe': '<https://x/u>' } }), { idempotencyKey: 'outbox/abc' });
    await t.send(message('s@x.test'));
    expect(send).toHaveBeenLastCalledWith(expect.not.objectContaining({ headers: expect.anything() }), undefined);
  });

  it('turns a Resend error into an EmailSendError with its status', async () => {
    const t = new ResendTransport('re_test_key', 'Academy <a@x.test>');
    (t as unknown as { client: unknown }).client = { emails: { send: async () => ({ data: null, error: { name: 'daily_quota_exceeded', statusCode: 429, message: 'x' } }) } };
    await expect(t.send(message('s@x.test'))).rejects.toMatchObject({ code: 'daily_quota_exceeded', statusCode: 429 });
  });
});

describe('GuardedTransport keeps send options', () => {
  it('passes the idempotency key through a redirect', async () => {
    const inner = new FakeTransport();
    const spy = jest.spyOn(inner, 'send');
    const guard = new GuardedTransport(inner, { allowlist: '', redirectTo: 'admin@mlopsmena.com' });
    await guard.send(message('student@gmail.com'), { idempotencyKey: 'outbox/1' });
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ to: 'admin@mlopsmena.com' }), { idempotencyKey: 'outbox/1' });
  });
});

describe('CloudflareTransport', () => {
  const ACCOUNT = 'a'.repeat(32);
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const ok = { success: true, errors: [], result: { delivered: ['x'], permanent_bounces: [], queued: [] } };
  const failure = (status: number, code: number, message = 'nope') => reply(status, { success: false, errors: [{ code, message }], result: null });
  const transport = (res: Response | Error) => {
    const fetchFn = jest.fn(async () => {
      if (res instanceof Error) throw res;
      return res;
    });
    return { fetchFn, t: new CloudflareTransport(ACCOUNT, 'token-123', 'MLOps MENA Academy <academy@mlopsmena.com>', fetchFn) };
  };

  it('posts one email to the account send endpoint, sender split into name and address', async () => {
    const { fetchFn, t } = transport(reply(200, ok));
    await t.send({ ...message('student@gmail.com'), headers: { 'List-Unsubscribe': '<https://x>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/email/sending/send`);
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer token-123');
    expect(JSON.parse(init.body as string)).toEqual({
      from: { address: 'academy@mlopsmena.com', name: 'MLOps MENA Academy' },
      to: ['student@gmail.com'],
      subject: 'Welcome',
      html: '<p>hi</p>',
      text: 'hi',
      headers: { 'List-Unsubscribe': '<https://x>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    });
  });

  it('sorts failures the way the outbox expects', async () => {
    const kind = async (res: Response | Error) => {
      try {
        await transport(res).t.send(message('s@x.com'));
        return 'sent';
      } catch (err) {
        return classifySendError(err);
      }
    };
    expect(await kind(failure(429, 10004, 'Too many requests'))).toBe('retryable');
    expect(await kind(failure(429, 10004, 'Daily sending limit exceeded'))).toBe('quota');
    expect(await kind(failure(403, 10203, 'Sending disabled'))).toBe('retryable');
    expect(await kind(failure(403, 10207, 'Account paused'))).toBe('retryable');
    expect(await kind(failure(400, 10001, 'Invalid recipient'))).toBe('permanent');
    expect(await kind(failure(500, 10000, 'Internal'))).toBe('retryable');
    expect(await kind(new TypeError('fetch failed'))).toBe('retryable');
    expect(await kind(reply(200, { ...ok, result: { delivered: [], permanent_bounces: ['s@x.com'], queued: [] } }))).toBe('permanent');
    expect(await kind(reply(200, { ...ok, result: { delivered: [], permanent_bounces: [], queued: [], suppressed_recipients: ['s@x.com'] } }))).toBe('permanent');
    expect(await kind(reply(200, ok))).toBe('sent');
  });

  it('never puts the recipient or the token in the error message', async () => {
    const err = await transport(failure(400, 10001, 'Invalid recipient s@x.com')).t.send(message('s@x.com')).catch((e: Error) => e);
    expect(String(err)).not.toContain('s@x.com');
    expect(String(err)).not.toContain('token-123');
  });
});

describe('parseFrom', () => {
  it('splits "Name <address>" and keeps a bare address', () => {
    expect(parseFrom('MLOps MENA Academy <academy@mlopsmena.com>')).toEqual({ name: 'MLOps MENA Academy', address: 'academy@mlopsmena.com' });
    expect(parseFrom('"Academy (staging)" <a@b.com>')).toEqual({ name: 'Academy (staging)', address: 'a@b.com' });
    expect(parseFrom('a@b.com')).toEqual({ address: 'a@b.com' });
  });
});

const jsonReply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const fakeFetch = (res: Response | Error) =>
  jest.fn(async () => {
    if (res instanceof Error) throw res;
    return res;
  });
const sortedAs = async (send: () => Promise<unknown>) => {
  try {
    await send();
    return 'ok';
  } catch (err) {
    return classifySendError(err);
  }
};

describe('BrevoTransport', () => {
  const FROM = 'MLOps MENA Academy <academy@mlopsmena.com>';

  it('posts one email with the api-key header, sender, html and text', async () => {
    const fetchFn = fakeFetch(jsonReply(201, { messageId: '<x@relay>' }));
    await new BrevoTransport('key-1', FROM, fetchFn).send({ ...message('student@gmail.com'), headers: { 'List-Unsubscribe': '<https://x>' } });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as Record<string, string>)['api-key']).toBe('key-1');
    expect(JSON.parse(init.body as string)).toEqual({
      sender: { email: 'academy@mlopsmena.com', name: 'MLOps MENA Academy' },
      to: [{ email: 'student@gmail.com' }],
      subject: 'Welcome',
      htmlContent: '<p>hi</p>',
      textContent: 'hi',
      headers: { 'List-Unsubscribe': '<https://x>' },
    });
  });

  it('sorts failures: rate limit retried, credits spent wait for tomorrow, bad request permanent, bad key a provider problem', async () => {
    const send = (res: Response | Error) => () => new BrevoTransport('k', FROM, fakeFetch(res)).send(message('a@b.co'));
    expect(await sortedAs(send(jsonReply(429, { code: 'too_many_requests', message: 'slow down' })))).toBe('retryable');
    expect(await sortedAs(send(jsonReply(400, { code: 'not_enough_credits', message: 'no credits' })))).toBe('quota');
    expect(await sortedAs(send(jsonReply(400, { code: 'invalid_parameter', message: 'email is not valid' })))).toBe('permanent');
    expect(await sortedAs(send(jsonReply(500, {})))).toBe('retryable');
    expect(await sortedAs(send(new Error('ECONNRESET')))).toBe('retryable');
    const auth = await new BrevoTransport('k', FROM, fakeFetch(jsonReply(401, { code: 'unauthorized', message: 'Key not found' })))
      .send(message('a@b.co'))
      .catch((e: unknown) => e);
    expect(auth).toMatchObject({ code: 'brevo_unauthorized', statusCode: 401 });
  });
});

describe('MailjetTransport', () => {
  const FROM = 'MLOps MENA Academy <academy@mlopsmena.com>';
  const ok = { Messages: [{ Status: 'success', To: [{ Email: 'student@gmail.com', MessageID: 1 }] }] };

  it('posts Messages[0] with basic auth and the outbox id as CustomID', async () => {
    const fetchFn = fakeFetch(jsonReply(200, ok));
    await new MailjetTransport('pub', 'priv', FROM, fetchFn).send(message('student@gmail.com'), { idempotencyKey: 'outbox/abc' });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.mailjet.com/v3.1/send');
    expect((init.headers as Record<string, string>).authorization).toBe(`Basic ${Buffer.from('pub:priv').toString('base64')}`);
    expect(JSON.parse(init.body as string)).toEqual({
      Messages: [
        {
          From: { Email: 'academy@mlopsmena.com', Name: 'MLOps MENA Academy' },
          To: [{ Email: 'student@gmail.com' }],
          Subject: 'Welcome',
          TextPart: 'hi',
          HTMLPart: '<p>hi</p>',
          CustomID: 'outbox/abc',
        },
      ],
    });
  });

  it('reads per-message errors and sorts them', async () => {
    const send = (res: Response | Error) => () => new MailjetTransport('p', 's', FROM, fakeFetch(res)).send(message('a@b.co'));
    const msgError = (status: number, code: string) => jsonReply(status, { Messages: [{ Status: 'error', Errors: [{ ErrorCode: code, StatusCode: status, ErrorMessage: 'x' }] }] });
    expect(await sortedAs(send(jsonReply(200, ok)))).toBe('ok');
    expect(await sortedAs(send(msgError(400, 'mj-0013')))).toBe('permanent');
    expect(await sortedAs(send(jsonReply(429, { ErrorMessage: 'Too many requests', StatusCode: 429 })))).toBe('retryable');
    expect(await sortedAs(send(jsonReply(403, { ErrorMessage: 'Daily sending limit reached', StatusCode: 403 })))).toBe('permanent');
    expect(await sortedAs(send(jsonReply(400, { Messages: [{ Status: 'error', Errors: [{ ErrorCode: 'quota-exceeded', StatusCode: 400 }] }] })))).toBe('quota');
    expect(await sortedAs(send(jsonReply(500, {})))).toBe('retryable');
  });

  it('never puts the recipient or the keys in the error message', async () => {
    const err = (await new MailjetTransport('pub-key', 'priv-key', FROM, fakeFetch(jsonReply(401, { ErrorMessage: 'API key authentication/authorization failure', StatusCode: 401 })))
      .send(message('secret@student.com'))
      .catch((e: unknown) => e)) as Error;
    expect(err.message).not.toMatch(/secret@student|pub-key|priv-key/);
  });
});

describe('classifySendError: router deferral', () => {
  it('sorts "no provider for critical mail" as deferred', () => {
    expect(classifySendError(new EmailSendError('all_providers_unavailable', 503))).toBe('deferred');
  });
});
