import { describe, expect, it } from 'vitest';
import { analyticsSearchTerm, clarityConsentPayload, isAnalyticsRoute, parseAnalyticsConsent } from './analytics';

describe('analytics routes', () => {
  it('measures public pages in both locales', () => {
    for (const path of ['/', '/en', '/ar', '/en/courses', '/ar/courses/mlops-practitioner', '/en/learn/mlops', '/en/sessions/x', '/en/roadmaps', '/en/privacy', '/en/verify-certificate']) {
      expect(isAnalyticsRoute(path), path).toBe(true);
    }
  });

  it('never measures staff, sign-in, personal, payment or quiz pages', () => {
    for (const path of [
      '/en/admin',
      '/ar/admin/payments/123',
      '/en/teach/courses/1',
      '/en/speaker/apply',
      '/en/login',
      '/ar/register',
      '/en/forgot-password',
      '/en/reset-password?token=x',
      '/en/verify-email',
      '/en/profile',
      '/en/onboarding',
      '/en/dashboard',
      '/en/dashboard/applications/42',
      '/en/courses/mlops/apply',
      '/ar/courses/llmops/notify',
      '/en/consultations/bookings/7',
      '/en/consultations/expert',
      '/en/consultations/mentoring',
      '/en/events/meetup/check-in?code=x',
      '/ar/events/share/abc',
      '/en/certificates/MLM-2026-0001',
      '/en/contact',
      '/en/unsubscribe',
      '/en/waitlist/leave',
      '/en/learn/mlops/assessments/3',
      '/EN/Admin',
    ]) {
      expect(isAnalyticsRoute(path), path).toBe(false);
    }
  });

  it('does not exclude look-alike public paths', () => {
    expect(isAnalyticsRoute('/en/courses/apply-ml')).toBe(true);
    expect(isAnalyticsRoute('/en/consultations')).toBe(true);
    expect(isAnalyticsRoute('/en/events/meetup')).toBe(true);
    expect(isAnalyticsRoute('/en/events')).toBe(true);
    expect(isAnalyticsRoute('/en/learn/mlops')).toBe(true);
  });
});

describe('analytics consent', () => {
  it('accepts only the two stored values', () => {
    expect(parseAnalyticsConsent('granted')).toBe('granted');
    expect(parseAnalyticsConsent('denied')).toBe('denied');
    expect(parseAnalyticsConsent('yes')).toBeNull();
    expect(parseAnalyticsConsent(null)).toBeNull();
  });

  it('never grants advertising storage to Clarity', () => {
    expect(clarityConsentPayload('granted')).toEqual({ ad_Storage: 'denied', analytics_Storage: 'granted' });
    expect(clarityConsentPayload('denied')).toEqual({ ad_Storage: 'denied', analytics_Storage: 'denied' });
  });
});

describe('analytics search terms', () => {
  it('keeps the words people search for', () => {
    expect(analyticsSearchTerm('  MLOps   Kubernetes ')).toBe('mlops kubernetes');
    expect(analyticsSearchTerm('تعلم الآلة')).toBe('تعلم الآلة');
  });

  it('drops emails, long numbers and empty input', () => {
    expect(analyticsSearchTerm('aya@example.com mlops')).toBe('mlops');
    expect(analyticsSearchTerm('01288149179')).toBeNull();
    expect(analyticsSearchTerm('call 0128 814 9179 now')).toBe('call now');
    expect(analyticsSearchTerm(' ')).toBeNull();
    expect(analyticsSearchTerm('x'.repeat(200))?.length).toBe(60);
  });
});
