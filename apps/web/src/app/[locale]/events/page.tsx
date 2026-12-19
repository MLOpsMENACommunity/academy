import type { CommunityEventDto } from '@academy/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { segmentItem, segmentTrack } from '@/components/catalog/segment';
import { EventCard } from '@/components/events/EventCard';
import { Container } from '@/components/ui/Container';
import { isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { alternates, DEFAULT_OG_IMAGE } from '@/lib/seo';
import { serverGet } from '@/lib/server-api';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ mode?: string | string[] }> };
type Tab = 'online' | 'offline';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = createTranslator(locale);
  return {
    title: t('events.title'),
    description: t('events.metaDescription'),
    alternates: alternates(locale, '/events'),
    openGraph: { title: t('events.title'), description: t('events.metaDescription'), images: [DEFAULT_OG_IMAGE] },
  };
}

const inTab = (tab: Tab) => (e: CommunityEventDto) => e.mode === 'HYBRID' || e.mode === (tab === 'online' ? 'ONLINE' : 'OFFLINE');

/** The Events section: community events the team runs or joins, in Online and Offline tabs (?mode=online|offline). */
export default async function EventsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = createTranslator(locale);
  const raw = (await searchParams).mode;
  const mode = (Array.isArray(raw) ? raw[0] : raw)?.toLowerCase();
  // serverGet: an API failure fails the render instead of caching "no events".
  const all = (await serverGet<{ upcoming: CommunityEventDto[]; past: CommunityEventDto[] }>('/community-events')) ?? { upcoming: [], past: [] };
  // No tab asked for: the one with something coming up (offline first, where events happen today).
  const tab: Tab = mode === 'online' || mode === 'offline' ? mode : all.upcoming.some(inTab('offline')) || !all.upcoming.some(inTab('online')) ? 'offline' : 'online';
  const upcoming = all.upcoming.filter(inTab(tab));
  const past = all.past.filter(inTab(tab));

  return (
    <>
      <section className="border-b border-line bg-muted-bg">
        <Container className="flex flex-col gap-4 pt-12 pb-8 sm:pt-16 sm:pb-10 lg:pt-20">
          <h1 className="text-[2rem] leading-tight sm:text-[2.75rem] sm:leading-[1.15]">{t('events.title')}</h1>
          <p className="max-w-2xl text-lg leading-relaxed text-muted sm:text-[1.1875rem]">{t('events.intro')}</p>
          <nav aria-label={t('events.tabs')} className="mt-2">
            <ul className={`${segmentTrack} w-fit`}>
              {(['offline', 'online'] as const).map((x) => (
                <li key={x}>
                  <Link href={`/${locale}/events?mode=${x}`} aria-current={tab === x ? 'page' : undefined} className={segmentItem}>
                    {t(x === 'online' ? 'events.tabOnline' : 'events.tabOffline')}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </Container>
      </section>

      <Container className="py-12 sm:py-16">
        <section aria-labelledby="upcoming">
          <h2 id="upcoming" className="text-2xl sm:text-[1.75rem]">
            {t('events.upcoming')}
          </h2>
          {upcoming.length === 0 ? (
            <div className="mt-6 rounded-card border border-dashed border-line-strong/50 px-6 py-10 text-center">
              <p className="text-lg font-medium">{t(tab === 'online' ? 'events.emptyOnline' : 'events.emptyOffline')}</p>
              <p className="mx-auto mt-2 max-w-md text-muted">{t('events.emptyBody')}</p>
            </div>
          ) : (
            <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((e) => (
                <li key={e.slug}>
                  <EventCard e={e} locale={locale} photosLabel={e.photoCount ? t('events.gallery.count', { count: e.photoCount }) : undefined} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {past.length > 0 && (
          <section aria-labelledby="past" className="mt-14 sm:mt-16">
            <h2 id="past" className="text-2xl sm:text-[1.75rem]">
              {t('events.past')}
            </h2>
            <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {past.map((e) => (
                <li key={e.slug}>
                  <EventCard e={e} locale={locale} photosLabel={e.photoCount ? t('events.gallery.count', { count: e.photoCount }) : undefined} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </Container>
    </>
  );
}
