import type { MeResponse } from '@academy/shared';
import { describe, expect, it } from 'vitest';
import { postLoginPath } from './post-login';

const me = (role: MeResponse['role'], coreComplete = false): MeResponse => ({
  id: 'u',
  email: 'a@b.co',
  role,
  adminPermissions: role === 'ADMIN' ? ['SUPER'] : [],
  locale: 'en',
  emailVerified: true,
  hasPassword: true,
  hasGoogle: false,
  name: null,
  learning: role === 'STUDENT',
  profile: { completeness: 0, coreComplete, needsCommunityHandles: false, updatedAt: null },
});

describe('where people land after signing in', () => {
  it('lands speakers on their portal when they asked for nothing, and keeps the page they asked for', () => {
    expect(postLoginPath(me('SPEAKER'), 'en', '/en/dashboard')).toBe('/en/speaker');
    // Speakers study too: applying is honoured, and the Apply page lists what is missing.
    expect(postLoginPath(me('SPEAKER'), 'ar', '/ar/courses/mlops/apply')).toBe('/ar/courses/mlops/apply');
    expect(postLoginPath(me('SPEAKER', true), 'ar', '/ar/courses/mlops/apply')).toBe('/ar/courses/mlops/apply');
    expect(postLoginPath(me('SPEAKER'), 'en', '/en/learn/mlops')).toBe('/en/learn/mlops');
    expect(postLoginPath(me('SPEAKER'), 'en', '/en/dashboard/applications/x')).toBe('/en/dashboard/applications/x');
    expect(postLoginPath(me('SPEAKER'), 'en', '/en/onboarding')).toBe('/en/onboarding');
    // Anywhere else they were going is kept.
    expect(postLoginPath(me('SPEAKER'), 'en', '/en/sessions/ama')).toBe('/en/sessions/ama');
    expect(postLoginPath(me('SPEAKER'), 'en', '/en/speaker/apply')).toBe('/en/speaker/apply');
  });

  it('never forces onboarding: an incomplete profile goes where it was heading, else the dashboard', () => {
    expect(postLoginPath(me('STUDENT'), 'en', '/en/dashboard')).toBe('/en/dashboard');
    expect(postLoginPath(me('STUDENT'), 'en', '/en/courses/mlops/apply')).toBe('/en/courses/mlops/apply');
    // An event check-in link (QR at the venue) is kept as it is.
    expect(postLoginPath(me('STUDENT'), 'en', '/en/events/gdg-assiut/check-in?code=abc')).toBe('/en/events/gdg-assiut/check-in?code=abc');
    expect(postLoginPath(me('STUDENT', true), 'en', '/en/dashboard')).toBe('/en/dashboard');
    expect(postLoginPath(me('ADMIN'), 'en', '/en/admin')).toBe('/en/admin');
  });
});

describe('event check-in (venue QR)', () => {
  const back = '/en/events/gdg-assiut/check-in?code=ABC';
  it('goes straight back to the check-in after sign-up or sign-in, never onboarding first', () => {
    expect(postLoginPath(me('STUDENT'), 'en', back)).toBe(back);
    expect(postLoginPath(me('SPEAKER'), 'en', back)).toBe(back);
  });
});
