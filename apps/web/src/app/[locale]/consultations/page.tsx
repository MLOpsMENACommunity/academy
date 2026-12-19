import type { ConsultantCardDto } from '@academy/shared';
import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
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
      <section className="relative overflow-hidden border-b border-line bg-muted-bg">
        <div aria-hidden className="hero-blob -top-24 -end-24 size-80 bg-logo-cyan" />
        <div aria-hidden className="hero-blob -bottom-32 start-1/3 size-72 bg-logo-orange [animation-delay:-6s]" />
        <Container className="relative grid gap-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-center">
          <div>
            <h1 className="text-[2rem] sm:text-[2.75rem]">
              {t('consultations.title')
                .split(' ')
                .map((w, i) => (
                  <span key={i} className="anim-word" style={{ '--i': i } as CSSProperties}>
                    {i > 0 && '\u00a0'}
                    {w}
                  </span>
                ))}
            </h1>
            <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted">{t('consultations.intro')}</p>
            <MyBookingsLink className="mt-5 inline-flex" />
          </div>
          <div className="rounded-2xl border border-line bg-card p-5 shadow-sm sm:p-6">
            <h2 className="text-[0.8125rem] font-semibold tracking-wider text-muted uppercase">{t('consultations.howTitle')}</h2>
            <ol className="mt-4 flex flex-col gap-4">
              {[1, 2, 3].map((n) => (
                <li key={n} className="flex gap-3">
                  <span aria-hidden style={{ '--i': n + 2 } as CSSProperties} className="cons-card-in grid size-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-white">
                    {n}
                  </span>
                  <span className="pt-1 text-[0.9375rem] leading-snug text-body">{t(`consultations.how${n}`)}</span>
                </li>
              ))}
            </ol>
          </div>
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
