import type { ConsultantCardDto } from '@academy/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ExpertGrid } from '@/components/consultations/ExpertGrid';
import { ExpertPortalCard } from '@/components/consultations/ExpertPortal';
import { MyBookingsLink } from '@/components/consultations/MyBookingsLink';
import { Container } from '@/components/ui/Container';
import { isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { alternates, openGraph } from '@/lib/seo';
import { absoluteUrl } from '@/lib/site';
import { serverGet } from '@/lib/server-api';

type Props = { params: Promise<{ locale: string }> };

export const revalidate = 60;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = createTranslator(locale);
  return {
    title: t('consultations.title'),
    description: t('consultations.intro'),
    alternates: alternates(locale, '/consultations'),
    openGraph: openGraph(locale, { title: t('consultations.title'), description: t('consultations.intro'), url: absoluteUrl(`/${locale}/consultations`) }),
  };
}

/** Consultations: the listed experts, how booking works, and the way to one's own bookings. */
export default async function ConsultationsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = createTranslator(locale);
  // serverGet: an API failure fails the render instead of caching "no experts".
  const experts = (await serverGet<ConsultantCardDto[]>('/consultations/experts')) ?? [];

  return (
    <>
      <section className="border-b border-line bg-muted-bg">
        <Container className="py-10 sm:py-14">
          <h1 className="text-[2rem] sm:text-[2.5rem]">{t('consultations.title')}</h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted">{t('consultations.intro')}</p>
          <ol className="mt-6 grid max-w-3xl gap-3 sm:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <li key={n} className="flex gap-3 rounded-xl border border-line bg-card p-4">
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                  {n}
                </span>
                <span className="text-[0.9375rem] leading-snug text-body">{t(`consultations.how${n}`)}</span>
              </li>
            ))}
          </ol>
          <MyBookingsLink className="mt-5 inline-flex" />
        </Container>
      </section>
      <Container className="py-10 sm:py-14">
        <div className="mb-8 empty:hidden">
          <ExpertPortalCard />
        </div>
        {experts.length === 0 ? <p className="text-muted">{t('consultations.empty')}</p> : <ExpertGrid experts={experts} />}
      </Container>
    </>
  );
}
