import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emailEnv } from './email.ts';

const ACCOUNT = '0123456789abcdef0123456789abcdef';

test('Cloudflare Email Service once both of its secrets are set, otherwise Resend', () => {
  assert.deepEqual(emailEnv({ RESEND_API_KEY: 're_1', CLOUDFLARE_EMAIL_API_TOKEN: 'cf', CLOUDFLARE_EMAIL_ACCOUNT_ID: ACCOUNT }), {
    EMAIL_PROVIDER: 'cloudflare',
    CLOUDFLARE_EMAIL_API_TOKEN: 'cf',
    CLOUDFLARE_EMAIL_ACCOUNT_ID: ACCOUNT,
  });
  assert.deepEqual(emailEnv({ RESEND_API_KEY: 're_1' }), { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_1' });
  // Half-configured or malformed: stay on Resend rather than start a container that can't send.
  assert.equal(emailEnv({ RESEND_API_KEY: 're_1', CLOUDFLARE_EMAIL_API_TOKEN: 'cf' }).EMAIL_PROVIDER, 'resend');
  assert.equal(emailEnv({ RESEND_API_KEY: 're_1', CLOUDFLARE_EMAIL_API_TOKEN: ' ', CLOUDFLARE_EMAIL_ACCOUNT_ID: ACCOUNT }).EMAIL_PROVIDER, 'resend');
  assert.equal(emailEnv({ RESEND_API_KEY: 're_1', CLOUDFLARE_EMAIL_API_TOKEN: 'cf', CLOUDFLARE_EMAIL_ACCOUNT_ID: 'not-an-id' }).EMAIL_PROVIDER, 'resend');
});

test('the free-tier router once Brevo or Mailjet is configured, passing every key it has', () => {
  assert.deepEqual(emailEnv({ RESEND_API_KEY: 're_1', BREVO_API_KEY: 'xkeysib-1' }), {
    EMAIL_PROVIDER: 'router',
    RESEND_API_KEY: 're_1',
    BREVO_API_KEY: 'xkeysib-1',
  });
  assert.deepEqual(emailEnv({ RESEND_API_KEY: 're_1', MAILJET_API_KEY: 'pub', MAILJET_API_SECRET: 'priv', CLOUDFLARE_EMAIL_API_TOKEN: 'cf', CLOUDFLARE_EMAIL_ACCOUNT_ID: ACCOUNT }), {
    EMAIL_PROVIDER: 'router',
    RESEND_API_KEY: 're_1',
    MAILJET_API_KEY: 'pub',
    MAILJET_API_SECRET: 'priv',
    CLOUDFLARE_EMAIL_API_TOKEN: 'cf',
    CLOUDFLARE_EMAIL_ACCOUNT_ID: ACCOUNT,
  });
  // Mailjet needs both halves; a blank Brevo key doesn't count.
  assert.equal(emailEnv({ RESEND_API_KEY: 're_1', MAILJET_API_KEY: 'pub' }).EMAIL_PROVIDER, 'resend');
  assert.equal(emailEnv({ RESEND_API_KEY: 're_1', BREVO_API_KEY: ' ' }).EMAIL_PROVIDER, 'resend');
});
