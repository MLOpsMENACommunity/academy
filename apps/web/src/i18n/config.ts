import { LOCALES, type Locale } from '@academy/shared';

export const locales = LOCALES;
export const defaultLocale: Locale = 'en';
export const LOCALE_COOKIE = 'NEXT_LOCALE';

export function isLocale(value: string | null | undefined): value is Locale {
  return (LOCALES as readonly string[]).includes(value ?? '');
}

export function dirOf(locale: Locale): 'ltr' | 'rtl' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

/** Intl locale tags. Arabic uses Latin digits (ar-EG with nu-latn) to keep times and prices readable. */
export function intlLocale(locale: Locale): string {
  return locale === 'ar' ? 'ar-EG-u-nu-latn' : locale === 'fr' ? 'fr-FR' : 'en-GB';
}

/** Short labels for the language menu button. */
export const localeCodes: Record<Locale, string> = { en: 'EN', ar: 'ع', fr: 'FR' };

/** Each language's name in that language, for the language menu. */
export const localeNames: Record<Locale, string> = { en: 'English', ar: 'العربية', fr: 'Français' };
