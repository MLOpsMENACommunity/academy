import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PlacementHome } from '@/components/placement/PlacementHome';
import { Container } from '@/components/ui/Container';
import { isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { alternates } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = createTranslator(locale);
  return { title: t('placement.title'), description: t('placement.intro'), alternates: alternates(locale, '/placement') };
}

/** The placement test: how it works and one card per topic. Sign-in needed (the list is personal). */
export default async function PlacementPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = createTranslator(locale);
  return (
    <>
      <section className="border-b border-line bg-muted-bg">
        <Container className="py-10 sm:py-14">
          <h1 className="text-[2rem] sm:text-[2.5rem]">{t('placement.title')}</h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted">{t('placement.intro')}</p>
        </Container>
      </section>
      <Container className="py-10 sm:py-14">
        <PlacementHome />
      </Container>
    </>
  );
}
