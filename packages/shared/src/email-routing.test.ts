import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EMAIL_CHAINS,
  DEFAULT_EMAIL_QUOTAS,
  EMAIL_TEMPLATE_PRIORITY,
  emailPriority,
  hasQuotaLeft,
  parseEmailChain,
  parseEmailQuotas,
  quotaCeiling,
} from './email-routing';

describe('emailPriority', () => {
  it('marks account-access and security mail critical', () => {
    for (const name of ['verifyEmail', 'resetPassword', 'securityNotice', 'accountCreated', 'accountDeleted', 'speakerInvited']) {
      expect(emailPriority(name)).toBe('critical');
    }
  });

  it('keeps reminders, announcements and certificates normal', () => {
    for (const name of ['announcement', 'sessionReminder', 'certificateIssued', 'assessmentDue', 'qaAnswer']) {
      expect(emailPriority(name)).toBe('normal');
    }
  });

  it('treats unknown names (and prototype keys) as normal', () => {
    expect(emailPriority('somethingNew')).toBe('normal');
    expect(emailPriority('toString')).toBe('normal');
  });

  it('only uses the two priorities', () => {
    expect(new Set(Object.values(EMAIL_TEMPLATE_PRIORITY))).toEqual(new Set(['critical', 'normal']));
  });
});

describe('default chains', () => {
  it('sends critical mail through Resend first and keeps Resend out of the normal chain', () => {
    expect(DEFAULT_EMAIL_CHAINS.critical).toEqual(['resend', 'brevo', 'mailjet']);
    expect(DEFAULT_EMAIL_CHAINS.normal).toEqual(['brevo', 'mailjet']);
    expect(DEFAULT_EMAIL_CHAINS.normal).not.toContain('cloudflare');
  });
});

describe('quotas', () => {
  it('stops at 95% of a limit', () => {
    expect(quotaCeiling(100)).toBe(95);
    expect(quotaCeiling(null)).toBe(Number.POSITIVE_INFINITY);
    expect(hasQuotaLeft({ daily: 94, monthly: 0 }, DEFAULT_EMAIL_QUOTAS.resend)).toBe(true);
    expect(hasQuotaLeft({ daily: 95, monthly: 0 }, DEFAULT_EMAIL_QUOTAS.resend)).toBe(false);
    expect(hasQuotaLeft({ daily: 0, monthly: 2850 }, DEFAULT_EMAIL_QUOTAS.resend)).toBe(false);
    expect(hasQuotaLeft({ daily: 10_000, monthly: 0 }, { daily: null, monthly: null })).toBe(true);
  });

  it('parses overrides and keeps the defaults for the rest', () => {
    const q = parseEmailQuotas('resend=50/1000, brevo=300/-');
    expect(q.resend).toEqual({ daily: 50, monthly: 1000 });
    expect(q.brevo).toEqual({ daily: 300, monthly: null });
    expect(q.mailjet).toEqual(DEFAULT_EMAIL_QUOTAS.mailjet);
    expect(parseEmailQuotas('')).toEqual(DEFAULT_EMAIL_QUOTAS);
  });

  it('rejects malformed overrides', () => {
    expect(() => parseEmailQuotas('resend=100')).toThrow(/Invalid email quota/);
    expect(() => parseEmailQuotas('sendgrid=1/2')).toThrow(/Unknown email provider/);
  });
});

describe('parseEmailChain', () => {
  it('keeps order, lowercases and drops duplicates', () => {
    expect(parseEmailChain(' Brevo, mailjet ,brevo')).toEqual(['brevo', 'mailjet']);
    expect(parseEmailChain('')).toEqual([]);
  });

  it('fails on a typo', () => {
    expect(() => parseEmailChain('brevo,mailjett')).toThrow(/Unknown email provider "mailjett"/);
  });
});
