import { describe, expect, it } from 'vitest';
import {
  courseSlugOfSitePath,
  isIdSegment,
  normalizeSitePath,
  resolveSourceLink,
  SOURCE_LINKS,
  siteClickInputSchema,
  siteClickLabelsAllowed,
  siteCollectSchema,
  siteDeviceOf,
  siteViewInputSchema,
} from './site-analytics';

describe('normalizeSitePath', () => {
  it('splits the locale and drops the query string and fragment', () => {
    expect(normalizeSitePath('/en/courses/mlops-zoomcamp?ref=abc#top')).toEqual({ locale: 'en', path: '/courses/mlops-zoomcamp' });
    expect(normalizeSitePath('/ar')).toEqual({ locale: 'ar', path: '/' });
    expect(normalizeSitePath('/ar/')).toEqual({ locale: 'ar', path: '/' });
  });

  it('replaces ids with :id', () => {
    expect(normalizeSitePath('/en/dashboard/applications/clx1a2b3c4d5e6f7g8h9i0j1')?.path).toBe('/dashboard/applications/:id');
    expect(normalizeSitePath('/en/learn/abc/lessons/123')?.path).toBe('/learn/abc/lessons/:id');
    expect(normalizeSitePath('/en/x/3f2b8c1e-1d2c-4f5a-9b8c-7d6e5f4a3b2c')?.path).toBe('/x/:id');
  });

  it('never tracks staff screens or secret paths', () => {
    expect(normalizeSitePath('/en/admin')).toBeNull();
    expect(normalizeSitePath('/ar/admin/analytics')).toBeNull();
    expect(normalizeSitePath('/en/teach/x')).toBeNull();
    expect(normalizeSitePath('/en/speaker')).toBeNull();
    expect(normalizeSitePath('/en/events/meetup/check-in')).toBeNull();
    expect(normalizeSitePath('/en/reset-password')).toBeNull();
    // The public speakers page is tracked.
    expect(normalizeSitePath('/en/speakers')?.path).toBe('/speakers');
  });

  it('rejects anything without a locale or not a path', () => {
    expect(normalizeSitePath('/courses')).toBeNull();
    expect(normalizeSitePath('https://evil.example/en')).toBeNull();
    expect(normalizeSitePath('/de/courses')).toBeNull();
  });
});

describe('ids, devices and labels', () => {
  it('tells ids from slugs', () => {
    expect(isIdSegment('mlops-zoomcamp-2026')).toBe(false);
    expect(isIdSegment('courses')).toBe(false);
    expect(isIdSegment('cm3x9k2l10000abcdefghijk')).toBe(true);
    expect(isIdSegment('42')).toBe(true);
  });

  it('uses the site breakpoints', () => {
    expect(siteDeviceOf(390)).toBe('MOBILE');
    expect(siteDeviceOf(800)).toBe('TABLET');
    expect(siteDeviceOf(1440)).toBe('DESKTOP');
  });

  it('keeps click text off personal pages', () => {
    expect(siteClickLabelsAllowed('/courses/mlops')).toBe(true);
    expect(siteClickLabelsAllowed('/profile')).toBe(false);
    expect(siteClickLabelsAllowed('/dashboard/applications/:id')).toBe(false);
  });

  it('finds the course of a course page only', () => {
    expect(courseSlugOfSitePath('/courses/mlops')).toBe('mlops');
    expect(courseSlugOfSitePath('/courses/mlops/apply')).toBeNull();
    expect(courseSlugOfSitePath('/courses')).toBeNull();
  });
});

describe('collection schemas', () => {
  it('cleans utm values and referrer hosts', () => {
    const v = siteViewInputSchema.parse({ id: 'abcdefgh-1', path: '/en', viewportWidth: 1280, referrerHost: 'WWW.Google.com', utmSource: 'linked<in>' });
    expect(v.referrerHost).toBe('www.google.com');
    expect(v.utmSource).toBe('linkedin');
    expect(siteViewInputSchema.safeParse({ id: 'abcdefgh-1', path: '/en', viewportWidth: 1280, referrerHost: 'a b' }).success).toBe(false);
  });

  it('trims click labels and rejects odd tags', () => {
    const c = siteClickInputSchema.parse({ viewId: 'abcdefgh-1', x: 500, y: 10, pageHeight: 900, label: '  Enrol \n now  ', tag: 'button' });
    expect(c.label).toBe('Enrol now');
    expect(siteClickInputSchema.safeParse({ viewId: 'abcdefgh-1', x: 1001, y: 10, pageHeight: 900, tag: 'a' }).success).toBe(false);
    expect(siteClickInputSchema.safeParse({ viewId: 'abcdefgh-1', x: 1, y: 10, pageHeight: 900, tag: '<script>' }).success).toBe(false);
  });

  it('caps a batch', () => {
    const click = { viewId: 'abcdefgh-1', x: 1, y: 1, pageHeight: 1, tag: 'a' };
    expect(siteCollectSchema.safeParse({ visitorId: 'visitor-123', sessionId: 'session-123', clicks: Array(201).fill(click) }).success).toBe(false);
    expect(siteCollectSchema.parse({ visitorId: 'visitor-123', sessionId: 'session-123' }).views).toEqual([]);
  });
});

describe('short source links', () => {
  it('sends /ig to the home page tagged as Instagram', () => {
    expect(resolveSourceLink('/ig')).toEqual({ path: '', query: '?utm_source=instagram&utm_medium=social' });
    expect(resolveSourceLink('/IG/')).toEqual({ path: '', query: '?utm_source=instagram&utm_medium=social' });
  });

  it('keeps the rest of the path and an existing campaign', () => {
    expect(resolveSourceLink('/li/courses/kubernetes', '?utm_campaign=launch')).toEqual({
      path: '/courses/kubernetes',
      query: '?utm_campaign=launch&utm_source=linkedin&utm_medium=social',
    });
  });

  it('ignores other paths', () => {
    expect(resolveSourceLink('/courses')).toBeNull();
    expect(resolveSourceLink('/')).toBeNull();
    expect(resolveSourceLink('/constructor')).toBeNull();
    expect(resolveSourceLink('/toString')).toBeNull();
  });

  it('every code is short, lower case and has a source and medium', () => {
    for (const [code, link] of Object.entries(SOURCE_LINKS)) {
      expect(code).toMatch(/^[a-z]{1,4}$/);
      expect(link.source).toBeTruthy();
      expect(link.medium).toBeTruthy();
    }
  });
});

describe('the Cloudflare Worker knows the short links', () => {
  it('lists the same codes (deploy/cloudflare/src/early-answers.ts)', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const src = readFileSync(join(__dirname, '../../../deploy/cloudflare/src/early-answers.ts'), 'utf8');
    const list = /SOURCE_LINK_CODES: readonly string\[\] = \[([^\]]*)\]/.exec(src)?.[1] ?? '';
    const codes = [...list.matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
    expect(codes.sort()).toEqual(Object.keys(SOURCE_LINKS).sort());
  });
});
