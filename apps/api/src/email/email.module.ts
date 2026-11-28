import { Global, Logger, Module } from '@nestjs/common';
import { parseEmailChain, parseEmailQuotas, type EmailProviderName } from '@academy/shared';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { PrismaEmailUsageStore, RouterTransport } from './email-router';
import { EmailService } from './email.service';
import {
  BrevoTransport,
  CloudflareTransport,
  EmailTransport,
  GuardedTransport,
  LogTransport,
  MailjetTransport,
  ResendTransport,
  SmtpTransport,
} from './email.transport';

/**
 * EMAIL_PROVIDER=router: one transport per provider that has credentials, and the chains from
 * EMAIL_CHAIN_CRITICAL / EMAIL_CHAIN_NORMAL. A provider without credentials is skipped with a
 * warning; Resend only joins the normal chain when EMAIL_RESEND_FOR_NORMAL=true.
 */
export function buildRouter(env: Env, prisma: PrismaService, logger = new Logger('Email')): RouterTransport {
  const transports: Partial<Record<EmailProviderName, EmailTransport>> = {};
  if (env.RESEND_API_KEY) transports.resend = new ResendTransport(env.RESEND_API_KEY, env.EMAIL_FROM);
  if (env.BREVO_API_KEY) transports.brevo = new BrevoTransport(env.BREVO_API_KEY, env.EMAIL_FROM);
  if (env.MAILJET_API_KEY && env.MAILJET_API_SECRET) {
    transports.mailjet = new MailjetTransport(env.MAILJET_API_KEY, env.MAILJET_API_SECRET, env.EMAIL_FROM);
  }
  if (env.CLOUDFLARE_EMAIL_API_TOKEN && env.CLOUDFLARE_EMAIL_ACCOUNT_ID) {
    transports.cloudflare = new CloudflareTransport(env.CLOUDFLARE_EMAIL_ACCOUNT_ID, env.CLOUDFLARE_EMAIL_API_TOKEN, env.EMAIL_FROM);
  }
  const critical = parseEmailChain(env.EMAIL_CHAIN_CRITICAL);
  let normal = parseEmailChain(env.EMAIL_CHAIN_NORMAL);
  if (!env.EMAIL_RESEND_FOR_NORMAL && normal.includes('resend')) {
    logger.warn('EMAIL_CHAIN_NORMAL lists resend: ignored (Resend is kept for critical mail; set EMAIL_RESEND_FOR_NORMAL=true to allow it)');
    normal = normal.filter((p) => p !== 'resend');
  }
  for (const name of new Set([...critical, ...normal])) {
    if (!transports[name]) logger.warn(`Email provider "${name}" is in a chain but has no credentials: skipped`);
  }
  if (!normal.some((p) => transports[p])) logger.error('No configured provider for normal email: it will wait until one is configured');
  if (!critical.some((p) => transports[p])) logger.error('No configured provider for critical email (verification, password reset)');
  return new RouterTransport({
    transports,
    chains: { critical, normal },
    quotas: parseEmailQuotas(env.EMAIL_QUOTAS),
    usage: new PrismaEmailUsageStore(prisma),
  });
}

function providerTransport(env: Env, prisma: PrismaService): EmailTransport {
  switch (env.EMAIL_PROVIDER) {
    case 'resend':
      if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is required when EMAIL_PROVIDER=resend');
      return new ResendTransport(env.RESEND_API_KEY, env.EMAIL_FROM);
    case 'cloudflare':
      if (!env.CLOUDFLARE_EMAIL_API_TOKEN || !env.CLOUDFLARE_EMAIL_ACCOUNT_ID) {
        throw new Error('CLOUDFLARE_EMAIL_API_TOKEN and CLOUDFLARE_EMAIL_ACCOUNT_ID are required when EMAIL_PROVIDER=cloudflare');
      }
      return new CloudflareTransport(env.CLOUDFLARE_EMAIL_ACCOUNT_ID, env.CLOUDFLARE_EMAIL_API_TOKEN, env.EMAIL_FROM);
    case 'router':
      return buildRouter(env, prisma);
    case 'smtp':
      return new SmtpTransport(env.SMTP_HOST, env.SMTP_PORT, env.EMAIL_FROM);
    case 'log':
      return new LogTransport();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: EmailTransport,
      inject: [ENV, PrismaService],
      useFactory: (env: Env, prisma: PrismaService): EmailTransport => {
        const transport = providerTransport(env, prisma);
        // Staging sets EMAIL_REDIRECT_TO / EMAIL_ALLOWLIST so it never emails real students.
        const guard = { allowlist: env.EMAIL_ALLOWLIST, redirectTo: env.EMAIL_REDIRECT_TO };
        return GuardedTransport.enabled(guard) ? new GuardedTransport(transport, guard) : transport;
      },
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
