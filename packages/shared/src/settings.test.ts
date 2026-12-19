import { describe, expect, it } from 'vitest';
import { configuredPaymentMethods, paymentsConfigured } from './payment';
import { DEFAULT_SETTINGS, instapayLinkOf, isInstapayLink, publicContact, realValue, settingsSchema, whatsappUrl } from './settings';
import { courseInterestSchema, waitlistTokenSchema } from './waitlist';

describe('settings defaults', () => {
  it('ship no placeholders: everything that needs a real value starts empty', () => {
    expect(JSON.stringify(DEFAULT_SETTINGS)).not.toContain('PLACEHOLDER');
    expect(DEFAULT_SETTINGS.supportEmail).toBe('');
    expect(DEFAULT_SETTINGS.supportWhatsapp).toBe('');
    expect(paymentsConfigured(DEFAULT_SETTINGS)).toBe(false);
  });

  it('accepts an empty or a real support email, and validates WhatsApp numbers', () => {
    expect(settingsSchema.shape.supportEmail.parse('')).toBe('');
    expect(settingsSchema.shape.supportEmail.parse(' Hello@Example.com ')).toBe('hello@example.com');
    expect(settingsSchema.shape.supportEmail.safeParse('nope').success).toBe(false);
    expect(settingsSchema.shape.supportWhatsapp.parse('+20 100 123 4567')).toBe('+20 100 123 4567');
    expect(settingsSchema.shape.supportWhatsapp.safeParse('[PLACEHOLDER] +20 1xx').success).toBe(false);
  });
});

describe('public contact', () => {
  it('hides unset values, old placeholders and the academy addresses that have no inbox', () => {
    expect(realValue('[PLACEHOLDER] +20 1xx xxx xxxx')).toBe('');
    expect(publicContact({ supportEmail: 'academy@mlopsmena.com', supportWhatsapp: '' })).toEqual({ supportEmail: '', supportWhatsapp: '' });
    expect(publicContact({ supportEmail: 'help@example.com', supportWhatsapp: '+201001234567' })).toEqual({
      supportEmail: 'help@example.com',
      supportWhatsapp: '+201001234567',
    });
    expect(whatsappUrl('+20 100 123-4567')).toBe('https://wa.me/201001234567');
  });

  it('offers only payment methods with real details', () => {
    expect(configuredPaymentMethods({ instapayHandle: '[PLACEHOLDER]@instapay', vodafoneCashNumber: '01000000000' })).toEqual(['VODAFONE_CASH']);
    expect(configuredPaymentMethods({ instapayHandle: 'academy@instapay', vodafoneCashNumber: '' })).toEqual(['INSTAPAY']);
  });
});

describe('waiting list inputs', () => {
  it('takes no email from accounts (the account email is used), and needs a WhatsApp number', () => {
    // An email in the body is dropped, never stored.
    expect(courseInterestSchema.parse({ email: 'a@b.co', website: 'x', locale: 'ar', whatsapp: '+20 100 123 4567' })).toEqual({ locale: 'ar', whatsapp: '+201001234567' });
    expect(courseInterestSchema.safeParse({ locale: 'ar' }).success).toBe(false);
    expect(courseInterestSchema.safeParse({ locale: 'de', whatsapp: '+201001234567' }).success).toBe(false);
  });

  it('accepts an Egyptian mobile typed the local way', () => {
    expect(courseInterestSchema.parse({ whatsapp: '010 0123 4567' }).whatsapp).toBe('+201001234567');
    expect(courseInterestSchema.safeParse({ whatsapp: '123' }).success).toBe(false);
  });

  it('only accepts well-formed leave tokens', () => {
    expect(waitlistTokenSchema.safeParse({ token: 'cm1abcdefghij.' + 'a'.repeat(43) }).success).toBe(true);
    expect(waitlistTokenSchema.safeParse({ token: 'garbage' }).success).toBe(false);
  });
});

describe('InstaPay payment link', () => {
  it('accepts only https links on InstaPay domains', () => {
    expect(isInstapayLink('https://ipn.eg/S/academy/instapay/AbC123')).toBe(true);
    expect(isInstapayLink('https://www.instapay.eg/pay')).toBe(true);
    expect(isInstapayLink('http://ipn.eg/S/academy/instapay/AbC123')).toBe(false);
    expect(isInstapayLink('https://ipn.eg.evil.example/x')).toBe(false);
    expect(isInstapayLink('https://notipn.eg/x')).toBe(false);
    expect(isInstapayLink('https://user:pw@ipn.eg/x')).toBe(false);
    expect(isInstapayLink('javascript:alert(1)')).toBe(false);
  });
  it('is optional in Settings and validated when set', () => {
    expect(DEFAULT_SETTINGS.instapayLink).toBe('');
    expect(settingsSchema.shape.instapayLink.safeParse('').success).toBe(true);
    expect(settingsSchema.shape.instapayLink.safeParse(' https://ipn.eg/S/a/instapay/x ').data).toBe('https://ipn.eg/S/a/instapay/x');
    expect(settingsSchema.shape.instapayLink.safeParse('https://example.com').success).toBe(false);
  });
  it('shows only a valid link', () => {
    expect(instapayLinkOf({ instapayLink: 'https://ipn.eg/S/a/instapay/x' })).toBe('https://ipn.eg/S/a/instapay/x');
    expect(instapayLinkOf({ instapayLink: 'https://example.com' })).toBe('');
    expect(instapayLinkOf({})).toBe('');
    // A link pasted in the address field still becomes a button and a QR.
    expect(instapayLinkOf({ instapayLink: '', instapayHandle: 'https://ipn.eg/S/a/instapay/x' })).toBe('https://ipn.eg/S/a/instapay/x');
    expect(instapayLinkOf({ instapayLink: '', instapayHandle: 'a@instapay' })).toBe('');
  });
});
