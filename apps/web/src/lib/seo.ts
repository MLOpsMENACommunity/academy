import type { Locale } from '@academy/shared';
import type { Metadata } from 'next';
import { isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { absoluteUrl } from './site';

/** Canonical + hreflang alternates for a path that exists in every locale (path without locale). */
export function alternates(locale: Locale, path: string): Metadata['alternates'] {
  return {
    canonical: absoluteUrl(`/${locale}${path}`),
    languages: {
      en: absoluteUrl(`/en${path}`),
      ar: absoluteUrl(`/ar${path}`),
      fr: absoluteUrl(`/fr${path}`),
      'x-default': absoluteUrl(`/en${path}`),
    },
  };
}

/**
 * A page's own <title> from a translation key; the locale layout's template adds
 * " | MLOps MENA Academy" (e.g. "Log in | MLOps MENA Academy").
 */
export function pageTitle(locale: string, key: string): Metadata {
  return isLocale(locale) ? { title: createTranslator(locale)(key) } : {};
}

/**
 * Metadata for a missing page (an unknown slug or path): "Page not found | MLOps MENA Academy"
 * instead of the homepage title, and never indexed. The locale not-found.tsx can't set it (Next
 * gives it no params), so each page's generateMetadata returns this when its record is missing.
 */
export function notFoundMetadata(locale: string): Metadata {
  return { ...pageTitle(locale, 'errors.notFoundTitle'), robots: { index: false, follow: false } };
}

/**
 * The site-wide social card (app/og-default.png/route.tsx), for pages without their own image.
 * Pages that set `openGraph` replace the layout's whole openGraph object, images included,
 * so they add this themselves when they have no image of their own.
 */
export const DEFAULT_OG_IMAGE = { url: '/og-default.png', width: 1200, height: 630, alt: 'MLOps MENA Academy' } as const;

/** Open Graph locale tag (og:locale). */
export function ogLocale(locale: Locale): string {
  return locale === 'ar' ? 'ar_EG' : locale === 'fr' ? 'fr_FR' : 'en_US';
}

/**
 * A page's openGraph block. Setting `openGraph` on a page replaces the layout's whole object, so
 * this puts back what every page shares (site name, locale, type, and the default image unless
 * the page has its own), and link previews never lose their image.
 */
export function openGraph(locale: Locale, og: NonNullable<Metadata['openGraph']>): Metadata['openGraph'] {
  return {
    siteName: createTranslator(locale)('meta.siteName'),
    locale: ogLocale(locale),
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
    ...og,
  } as Metadata['openGraph'];
}
