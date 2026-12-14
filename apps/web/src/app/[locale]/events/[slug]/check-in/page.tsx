import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CheckInFlow } from '@/components/events/CheckInFlow';
import { Container } from '@/components/ui/Container';
import { isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  // A venue QR page: personal, and the code in its URL is a secret.
  return { title: createTranslator(locale)('events.checkIn.title'), robots: { index: false, follow: false } };
}

/** The venue QR lands here (?code=…). Everything else happens in the browser (the code is read on the client). */
export default async function CheckInPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale) || !/^[a-z0-9-]{1,80}$/.test(slug)) notFound();
  return (
    <Container className="max-w-xl py-8 sm:py-14">
      <CheckInFlow slug={slug} />
    </Container>
  );
}
