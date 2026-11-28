/**
 * Which email provider the API container uses (DEPLOY.md, "Email providers"):
 *
 * 1. The router across free tiers (Resend for critical mail, Brevo then Mailjet for the rest)
 *    once BREVO_API_KEY, or both MAILJET_API_KEY and MAILJET_API_SECRET, are set on the Worker.
 *    Cloudflare Email Service is passed along too when its secrets exist, but it is not in the
 *    default chains (it needs the paid Workers plan).
 * 2. Otherwise Cloudflare Email Service once both of its secrets are set
 *    (CLOUDFLARE_EMAIL_API_TOKEN, CLOUDFLARE_EMAIL_ACCOUNT_ID).
 * 3. Otherwise Resend alone.
 *
 * Switching back is deleting the newer secrets.
 */
export interface EmailSecrets {
  RESEND_API_KEY?: string;
  CLOUDFLARE_EMAIL_API_TOKEN?: string;
  CLOUDFLARE_EMAIL_ACCOUNT_ID?: string;
  BREVO_API_KEY?: string;
  MAILJET_API_KEY?: string;
  MAILJET_API_SECRET?: string;
}

function cloudflare(env: EmailSecrets): Record<string, string> | null {
  const token = env.CLOUDFLARE_EMAIL_API_TOKEN?.trim();
  const account = env.CLOUDFLARE_EMAIL_ACCOUNT_ID?.trim();
  return token && account && /^[0-9a-f]{32}$/.test(account) ? { CLOUDFLARE_EMAIL_API_TOKEN: token, CLOUDFLARE_EMAIL_ACCOUNT_ID: account } : null;
}

export function emailEnv(env: EmailSecrets): Record<string, string> {
  const resend = env.RESEND_API_KEY?.trim();
  const brevo = env.BREVO_API_KEY?.trim();
  const mjKey = env.MAILJET_API_KEY?.trim();
  const mjSecret = env.MAILJET_API_SECRET?.trim();
  const mailjet = mjKey && mjSecret ? { MAILJET_API_KEY: mjKey, MAILJET_API_SECRET: mjSecret } : null;
  const cf = cloudflare(env);
  if (brevo || mailjet) {
    return {
      EMAIL_PROVIDER: 'router',
      ...(resend ? { RESEND_API_KEY: resend } : {}),
      ...(brevo ? { BREVO_API_KEY: brevo } : {}),
      ...(mailjet ?? {}),
      ...(cf ?? {}),
    };
  }
  if (cf) return { EMAIL_PROVIDER: 'cloudflare', ...cf };
  return { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: env.RESEND_API_KEY ?? '' };
}
