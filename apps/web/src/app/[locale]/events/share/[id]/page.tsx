import { EVENT_SHARE_LANDSCAPE, eventShareImagePath, eventSharePath } from '@academy/shared';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/Alert';
import { buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { isLocale } from '@/i18n/config';
import { formatDate } from '@/lib/format';
import { absoluteUrl } from '@/lib/site';
import { lookupShareCard } from './data';

type Props = { params: Promise<{ locale: string; id: string }> };

/**
 * Public page of an attendee's "I attended …" image: what LinkedIn shows as the link preview
 * (og:image is the card's PNG). Rendered on every request and never cached (Next sends
 * `private, no-store`), so it stops existing the moment the attendee deletes it. Kept out of
 * search results: it carries a person's name.
 */
export const dynamic = 'force-dynamic';

const COPY = {
  en: {
    attended: (name: string, event: string) => `${name} attended ${event} with MLOps MENA`,
    attendedWord: 'attended',
    withWord: 'with',
    description: (event: string) => `${event}, a community event by MLOps MENA.`,
    event: 'See the event',
    academy: 'Explore MLOps MENA Academy',
    imageAlt: (line: string, name: string) => `${line}: ${name}`,
    limited: 'Too many requests. Please wait a minute and try again.',
  },
  ar: {
    // "من حضور" (among the attendees of): the same for women and men.
    attended: (name: string, event: string) => `${name} من حضور ${event} مع MLOps MENA`,
    attendedWord: 'من حضور',
    withWord: 'مع',
    description: (event: string) => `${event}، فعالية مجتمعية من MLOps MENA.`,
    event: 'صفحة الفعالية',
    academy: 'اكتشف أكاديمية MLOps MENA',
    imageAlt: (line: string, name: string) => `${line}: ${name}`,
    limited: 'طلبات كثيرة. انتظر دقيقة وحاول مرة أخرى.',
  },
  fr: {
    attended: (name: string, event: string) => `${name} a participé à ${event} avec MLOps MENA`,
    attendedWord: 'a participé à',
    withWord: 'avec',
    description: (event: string) => `${event}, un événement communautaire de MLOps MENA.`,
    event: "Voir l'événement",
    academy: "Découvrir l'académie MLOps MENA",
    imageAlt: (line: string, name: string) => `${line} : ${name}`,
    limited: 'Trop de requêtes. Patientez une minute puis réessayez.',
  },
} as const;

const robots = { index: false, follow: false };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const r = await lookupShareCard(id);
  if (r.kind !== 'found') return { robots };
  const { card } = r;
  const c = COPY[locale];
  // The preview is English like the image (people share the English page); the Arabic page follows its locale.
  const event = locale === 'ar' && card.event.titleAr ? card.event.titleAr : card.event.titleEn;
  const title = c.attended(card.name, event);
  const description = c.description(event);
  const image = { url: absoluteUrl(`${eventShareImagePath(card.id)}?v=${card.version}`), ...EVENT_SHARE_LANDSCAPE, alt: card.line, type: 'image/png' };
  const url = absoluteUrl(eventSharePath(locale, card.id));
  return {
    title,
    description,
    robots,
    alternates: { canonical: url },
    openGraph: { title, description, type: 'website', url, siteName: 'MLOps MENA Academy', images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  };
}

export default async function EventSharePage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const r = await lookupShareCard(id);
  const c = COPY[locale];
  if (r.kind === 'limited') {
    return (
      <Container className="py-14">
        <Alert tone="warning">{c.limited}</Alert>
      </Container>
    );
  }
  if (r.kind === 'missing') notFound();
  const { card } = r;
  const event = locale === 'ar' && card.event.titleAr ? card.event.titleAr : card.event.titleEn;

  return (
    <div className="bg-muted-bg">
      <Container className="flex justify-center py-8 sm:py-14">
        <article className="flex w-full max-w-3xl flex-col gap-6 rounded-card border border-line bg-card p-5 shadow-sm sm:p-8">
          {/* The PNG straight from the API (no image optimiser): the same file LinkedIn shows. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${eventShareImagePath(card.id)}?v=${card.version}`}
            alt={c.imageAlt(card.line, card.name)}
            width={EVENT_SHARE_LANDSCAPE.width}
            height={EVENT_SHARE_LANDSCAPE.height}
            className="h-auto w-full rounded-xl border border-line"
          />
          <div className="flex flex-col gap-2">
            <h1 className="text-[1.5rem] leading-tight font-semibold text-fg sm:text-[1.875rem]">
              <bdi>{card.name}</bdi> {c.attendedWord} <bdi>{event}</bdi> {c.withWord} <bdi>MLOps MENA</bdi>
            </h1>
            {card.headline && (
              <p className="text-body">
                <bdi>{card.headline}</bdi>
              </p>
            )}
            <p className="text-sm text-muted">
              {formatDate(card.event.startsAt, locale)}
              {card.event.city && <> · {card.event.city}</>}
              {card.event.partnerName && (
                <>
                  {' · '}
                  <bdi>{card.event.partnerName}</bdi>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/${locale}/events/${card.event.slug}`} className={buttonClass('primary', 'md')}>
              {c.event}
            </Link>
            <Link href={`/${locale}`} className={buttonClass('secondary', 'md')}>
              <Image src="/logo.svg" alt="" width={32} height={18} className="h-[18px] w-8" />
              {c.academy}
            </Link>
          </div>
        </article>
      </Container>
    </div>
  );
}
