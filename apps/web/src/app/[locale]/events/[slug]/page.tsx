import { eventKindLabels, eventModeLabels, type CommunityEventDto } from '@academy/shared';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { LocalTime, ViewerTimezone } from '@/components/course/LocalTime';
import { Markdown } from '@/components/course/Markdown';
import { AttendedPanel } from '@/components/events/AttendedPanel';
import { placeLine } from '@/components/events/EventCard';
import { EventGallery } from '@/components/events/EventGallery';
import EventProjectPanel from '@/components/events/EventProjectPanel';
import EventSharePanel from '@/components/events/EventSharePanel';
import { Badge } from '@/components/ui/Badge';
import { Container } from '@/components/ui/Container';
import { isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { alternates, DEFAULT_OG_IMAGE, notFoundMetadata } from '@/lib/seo';
import { serverGet, staticSlugs } from '@/lib/server-api';
import { excerpt, pick } from '@/lib/sessions';
import { absoluteUrl } from '@/lib/site';

type Props = { params: Promise<{ locale: string; slug: string }> };

export const revalidate = 60;
export const dynamicParams = true;
export async function generateStaticParams() {
  return staticSlugs<{ upcoming: { slug: string }[]; past: { slug: string }[] }>('/community-events', (e) => [...e.upcoming, ...e.past].map((x) => x.slug));
}

async function load(slug: string): Promise<CommunityEventDto | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  return serverGet<CommunityEventDto>(`/community-events/${slug}`);
}

const absoluteImage = (url: string) => (url.startsWith('/') ? absoluteUrl(url) : url);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const e = await load(slug);
  if (!e) return notFoundMetadata(locale);
  const t = createTranslator(locale);
  const title = pick(locale, e.titleEn, e.titleAr);
  const description = excerpt(pick(locale, e.descriptionEn, e.descriptionAr), 160) || t('events.metaDescription');
  return {
    title,
    description,
    alternates: alternates(locale, `/events/${slug}`),
    openGraph: { title, description, type: 'website', url: absoluteUrl(`/${locale}/events/${slug}`), images: e.coverImageUrl ? [absoluteImage(e.coverImageUrl)] : [DEFAULT_OG_IMAGE] },
  };
}

export default async function EventPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const e = await load(slug);
  if (!e) notFound();
  const t = createTranslator(locale);
  const title = pick(locale, e.titleEn, e.titleAr);
  const description = pick(locale, e.descriptionEn, e.descriptionAr).trim();
  const speakers = [
    ...(e.speakerName ? [{ name: pick(locale, e.speakerName, e.speakerNameAr), title: pick(locale, e.speakerTitleEn, e.speakerTitleAr), photo: e.speakerPhotoUrl }] : []),
    ...(e.coSpeakers ?? []).map((c) => ({ name: pick(locale, c.name, c.nameAr), title: pick(locale, c.titleEn ?? '', c.titleAr), photo: c.photoUrl })),
  ];
  const facts: [string, ReactNode][] = [
    [
      t('events.when'),
      <>
        <LocalTime iso={e.startsAt} style="weekday-datetime" />{' '}
        <span className="text-sm text-muted">
          (<ViewerTimezone />)
        </span>
      </>,
    ],
    [
      t('events.where'),
      <>
        {placeLine(e, locale)}
        {e.venueMapUrl && (
          <>
            {' · '}
            <a href={e.venueMapUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-4">
              {t('events.map')}
            </a>
          </>
        )}
      </>,
    ],
    ...(e.partnerName ? ([[t('events.partner'), e.partnerName]] as [string, ReactNode][]) : []),
  ];

  return (
    <>
      <section className="border-b border-line bg-muted-bg">
        <Container className="flex flex-col gap-4 pt-10 pb-8 sm:pt-14">
          <Link href={`/${locale}/events`} className="inline-flex min-h-11 w-fit items-center text-sm text-muted hover:underline">
            <span aria-hidden className="inline-block rtl:rotate-180">
              ←
            </span>{' '}
            {t('events.title')}
          </Link>
          <p className="flex flex-wrap items-center gap-2">
            {e.eventKind && <Badge tone="primary">{eventKindLabels[e.eventKind][locale]}</Badge>}
            <Badge tone={e.mode === 'ONLINE' ? 'info' : 'accent'}>{eventModeLabels[e.mode][locale]}</Badge>
            {e.status === 'CANCELLED' && <Badge tone="danger">{t('events.cancelled')}</Badge>}
            {e.past && e.status !== 'CANCELLED' && <Badge>{t('events.ended')}</Badge>}
          </p>
          <h1 className="text-[2rem] leading-tight sm:text-[2.5rem]">{title}</h1>
          <dl className="grid gap-3 text-[0.9375rem] sm:grid-cols-[auto_1fr] sm:gap-x-6">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-semibold text-fg">{k}</dt>
                <dd className="text-body">{v}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      <Container className="grid gap-10 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-10">
          <EventGallery cover={e.coverImageUrl} photos={e.photos ?? []} title={title} />
          {description && (
            <section aria-label={t('events.about')}>
              <Markdown>{description}</Markdown>
            </section>
          )}
          <AttendedPanel slug={e.slug} tracks={e.tracks} />
          <EventProjectPanel slug={e.slug} locale={locale} />
          <EventSharePanel slug={e.slug} locale={locale} />
        </div>
        {speakers.length > 0 && (
          <aside aria-labelledby="speakers">
            <h2 id="speakers" className="text-xl">
              {t('events.speakers')}
            </h2>
            <ul className="mt-4 space-y-4">
              {speakers.map((s, i) => (
                <li key={i} className="flex items-center gap-3">
                  {s.photo ? (
                    <Image src={s.photo} alt="" width={48} height={48} unoptimized className="size-12 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span aria-hidden className="size-12 shrink-0 rounded-full bg-muted-bg" />
                  )}
                  <span className="min-w-0">
                    <span className="block font-medium text-fg">{s.name}</span>
                    {s.title && <span className="block text-sm text-muted">{s.title}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </Container>
    </>
  );
}
