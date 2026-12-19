import { youtubeId, type LessonPreviewDto, type Locale } from '@academy/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RecordingPlayer } from '@/components/archive/RecordingPlayer';
import { Markdown } from '@/components/course/Markdown';
import { buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Arrow } from '@/components/ui/Icons';
import { isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { alternates, notFoundMetadata } from '@/lib/seo';
import { serverGet } from '@/lib/server-api';

type Props = { params: Promise<{ locale: string; slug: string; order: string }> };

export const revalidate = 60;
export const dynamicParams = true;

/** A free sample lesson (FEATURES.md 2.1): the same for everyone, so static (ISR) like the course page. */
async function load(slug: string, order: string): Promise<LessonPreviewDto | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || !/^[0-9]{1,4}$/.test(order)) return null;
  return serverGet<LessonPreviewDto>(`/courses/${slug}/lessons/${order}/preview`);
}

const pick = (locale: Locale, en: string, ar: string | null | undefined) => (locale === 'ar' && ar ? ar : en);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug, order } = await params;
  if (!isLocale(locale)) return {};
  const l = await load(slug, order);
  if (!l) return notFoundMetadata(locale);
  const t = createTranslator(locale);
  const title = `${pick(locale, l.titleEn, l.titleAr)} · ${pick(locale, l.courseTitleEn, l.courseTitleAr)}`;
  return {
    title,
    description: t('freeLessons.freeLesson', { course: pick(locale, l.courseTitleEn, l.courseTitleAr) }),
    alternates: alternates(locale, `/courses/${slug}/lessons/${order}`),
  };
}

export default async function FreeLessonPage({ params }: Props) {
  const { locale, slug, order } = await params;
  if (!isLocale(locale)) notFound();
  const l = await load(slug, order);
  if (!l) notFound();
  const t = createTranslator(locale);
  const title = pick(locale, l.titleEn, l.titleAr);
  const course = pick(locale, l.courseTitleEn, l.courseTitleAr);
  const description = pick(locale, l.descriptionEn ?? '', l.descriptionAr).trim();
  const reading = pick(locale, l.readingEn ?? '', l.readingAr).trim();
  const courseHref = `/${locale}/courses/${l.courseSlug}`;
  return (
    <Container className="flex max-w-3xl flex-col gap-6 py-8 sm:py-12">
      <Link href={courseHref} className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-primary hover:underline">
        <span aria-hidden className="inline-block rtl:rotate-180">←</span> {t('freeLessons.back')}
      </Link>
      <header className="flex flex-col gap-1">
        <p className="text-sm font-medium text-primary">{t('freeLessons.freeLesson', { course })}</p>
        <h1 className="text-[1.75rem] sm:text-[2rem]">{title}</h1>
        {description && <p className="leading-relaxed text-muted">{description}</p>}
      </header>

      {l.videoUrl ? (
        <RecordingPlayer url={l.videoUrl} youtubeId={youtubeId(l.videoUrl)} clip={l.clip} title={title} locale={locale} sizes="(min-width: 768px) 720px, calc(100vw - 40px)" />
      ) : (
        <article className="rounded-card border border-line bg-card p-5 sm:p-8" dir={locale === 'ar' && l.readingAr ? 'rtl' : 'ltr'}>
          <Markdown gfm>{reading}</Markdown>
        </article>
      )}

      <section aria-labelledby="free-cta" className="flex flex-col gap-3 rounded-card border border-line bg-muted-bg p-5 sm:p-6" data-testid="free-lesson-cta">
        <h2 id="free-cta" className="text-xl">
          {t('freeLessons.ctaTitle')}
        </h2>
        <Link href={courseHref} className={`${buttonClass('primary', 'md')} self-start`}>
          {l.free ? t('freeLessons.ctaFree') : t('freeLessons.ctaPaid')}
        </Link>
      </section>

      {l.others.length > 0 && (
        <section aria-labelledby="free-more" className="flex flex-col gap-2">
          <h2 id="free-more" className="text-lg">
            {t('freeLessons.more')}
          </h2>
          <ul className="flex flex-col">
            {l.others.map((o) => (
              <li key={o.order}>
                <Link href={`/${locale}/courses/${l.courseSlug}/lessons/${o.order}`} className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-fg hover:text-primary">
                  <span className="min-w-0">{pick(locale, o.titleEn, o.titleAr)}</span>
                  <Arrow className="shrink-0 text-primary" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Container>
  );
}
