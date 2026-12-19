import { sharePath, shareCourseUrl, type Locale, type ShareCardDto } from '@academy/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonClass } from '@/components/ui/Button';
import { intlLocale, isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { formatDate } from '@/lib/format';
import { absoluteUrl, siteUrl } from '@/lib/site';
import { lookupShare } from './data';

type Props = { params: Promise<{ locale: string; id: string }> };

/** A result a student shared (LinkedIn, a link). Always fresh, so "Stop sharing" works at once; kept out of search. */
export const dynamic = 'force-dynamic';

function headline(t: ReturnType<typeof createTranslator>, locale: Locale, c: ShareCardDto): string {
  const quiz = locale === 'ar' ? c.titleAr || c.titleEn : c.titleEn;
  if (c.kind === 'QUIZ') return t('share.page.quiz', { name: c.name, quiz, score: c.score });
  const score = new Intl.NumberFormat(intlLocale(locale)).format(c.score);
  if (c.kind === 'LIVE')
    return t('share.page.live', { name: c.name, rank: c.rank ?? 0, players: c.players ?? 0 });
  return t(
    c.kind === 'DAILY'
      ? 'share.page.daily'
      : c.kind === 'CUP'
        ? 'share.page.cup'
        : 'share.page.speed',
    { name: c.name, score },
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const t = createTranslator(locale);
  const c = await lookupShare(id).catch(() => null);
  const robots = { index: false, follow: false };
  if (!c) return { title: t('share.page.gone'), robots };
  const title = headline(t, locale, c);
  const course = locale === 'ar' ? c.course.titleAr || c.course.titleEn : c.course.titleEn;
  const description = t('share.page.description', { course });
  return {
    title,
    description,
    robots,
    openGraph: { title, description, type: 'website', url: absoluteUrl(sharePath(locale, id)) },
  };
}

export default async function SharePage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const t = createTranslator(locale);
  const c = await lookupShare(id);
  if (!c) {
    return (
      <div className="game-stage min-h-[calc(100dvh-4rem)]">
        <div className="mx-auto max-w-xl px-5 py-20 text-center">
          <h1 className="text-3xl g-fg">{t('share.page.gone')}</h1>
          <p className="text-soft mt-3">{t('share.page.goneText')}</p>
          <Link href={`/${locale}/courses`} className={buttonClass('primary', 'lg', 'mt-8')}>
            {t('share.page.browse')}
          </Link>
        </div>
      </div>
    );
  }
  const course = locale === 'ar' ? c.course.titleAr || c.course.titleEn : c.course.titleEn;
  const big =
    c.kind === 'QUIZ'
      ? `${c.score}%`
      : c.kind === 'LIVE'
        ? `#${c.rank}`
        : new Intl.NumberFormat(intlLocale(locale)).format(c.score);
  return (
    <div className="game-stage min-h-[calc(100dvh-4rem)]">
      <span className="game-blob" aria-hidden />
      <div className="mx-auto max-w-2xl px-5 py-12 sm:py-20">
        <article className="glass glass-sheen g-pop relative rounded-[2rem] p-7 sm:p-10">
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm font-semibold g-accent">MLOps MENA Academy</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                c.kind === 'QUIZ'
                  ? '/stickers/c3-coffee-bean-rocket-deploy.webp'
                  : '/stickers/n7-i-love-mlops-mena.webp'
              }
              alt=""
              width={96}
              height={96}
              className="g-float-idle -mt-2 shrink-0 drop-shadow-[0_12px_24px_rgb(0_0_0/0.45)]"
            />
          </div>
          <h1 className="g-rise mt-4 text-2xl leading-snug g-fg sm:text-3xl" dir="auto">
            {headline(t, locale, c)}
          </h1>
          <p className="mt-6 text-6xl font-black g-gold tabular-nums sm:text-7xl" dir="ltr">
            {big}
          </p>
          {c.right !== null && c.total !== null && (
            <p className="text-soft mt-2">
              {t('share.page.right', { right: c.right, total: c.total })}
            </p>
          )}
          <p className="mt-6 text-lg g-fg" dir="auto">
            📚 {course}
          </p>
          <p className="text-soft mt-1 text-sm">{formatDate(c.createdAt, locale)}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {c.course.slug && (
              <a
                href={shareCourseUrl(siteUrl, locale, c.course.slug)}
                className={buttonClass('primary', 'lg')}
              >
                {t('share.page.explore')}
              </a>
            )}
            <Link href={`/${locale}`} className={buttonClass('secondary', 'lg')}>
              {t('share.page.join')}
            </Link>
          </div>
        </article>
      </div>
    </div>
  );
}
