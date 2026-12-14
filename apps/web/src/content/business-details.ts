import type { Locale } from '@academy/shared';

/**
 * The business details shown on the Contact and About pages (payment providers such as Paymob
 * require an email address, a phone number, the business location and the tax registration number
 * on the site). One place to edit them.
 */
export const BUSINESS_DETAILS = {
  email: 'hello@mlopsmena.com',
  phone: '+20 128 814 9179',
  phoneIsPlaceholder: false,
  location: {
    en: 'Nasr City, Administrative Office F, 7th Floor, 1 Mostafa El Nahas St., intersection with Main Abbas El Akkad St., Cairo, Egypt',
    ar: 'مدينة نصر، مكتب إداري F، الدور السابع، 1 شارع مصطفى النحاس، تقاطع شارع عباس العقاد الرئيسي، القاهرة، مصر', fr: 'Nasr City, bureau administratif F, 7e étage, 1 rue Mostafa El Nahas, à l\'angle de la rue principale Abbas El Akkad, Le Caire, Égypte',
  } satisfies Record<Locale, string>,
  legalName: 'MLOps MENA Community',
  /** The company on the tax card, and its tax registration number. */
  company: 'Opsedia',
  taxRegistrationNumber: '774-206-292',
} as const;

/** The phone number as a tel: link target (digits and a leading +). */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}
