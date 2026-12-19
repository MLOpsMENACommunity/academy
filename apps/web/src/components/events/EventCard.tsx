import { eventKindLabels, eventModeLabels, type CommunityEventDto, type Locale } from '@academy/shared';
import Image from 'next/image';
import Link from 'next/link';
import { LocalTime } from '@/components/course/LocalTime';
import { Badge } from '@/components/ui/Badge';
import { pick } from '@/lib/sessions';

/** Where it happens, in one line: venue · city (or "Online"). */
export function placeLine(e: Pick<CommunityEventDto, 'mode' | 'venueEn' | 'venueAr' | 'city'>, locale: Locale): string {
  const venue = pick(locale, e.venueEn, e.venueAr);
  const parts = [venue, e.city].filter(Boolean);
  if (e.mode === 'ONLINE' || !parts.length) return eventModeLabels[e.mode][locale];
  return parts.join(' · ');
}

/** One community event in the /events lists. The whole card is the link; photosLabel shows on the cover ("12 photos"). */
export function EventCard({ e, locale, photosLabel }: { e: CommunityEventDto; locale: Locale; photosLabel?: string }) {
  const title = pick(locale, e.titleEn, e.titleAr);
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-card transition-shadow hover:shadow-md">
      <div className="relative overflow-hidden">
        {e.coverImageUrl ? (
          <Image src={e.coverImageUrl} alt="" width={640} height={336} unoptimized className="event-card-img aspect-[40/21] w-full object-cover" />
        ) : (
          <div aria-hidden className="aspect-[40/21] w-full bg-muted-bg" />
        )}
        {photosLabel && (
          <span className="absolute end-3 bottom-3 rounded-full bg-black/75 px-2.5 py-1 text-xs font-semibold text-white">
            <span aria-hidden>📸 </span>
            {photosLabel}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <LocalTime iso={e.startsAt} style="date" />
          {e.eventKind && <Badge tone="primary">{eventKindLabels[e.eventKind][locale]}</Badge>}
          <Badge tone={e.mode === 'ONLINE' ? 'info' : 'accent'}>{eventModeLabels[e.mode][locale]}</Badge>
        </p>
        <h3 className="text-lg font-semibold">
          <Link href={`/${locale}/events/${e.slug}`} className="after:absolute after:inset-0 hover:text-primary">
            {title}
          </Link>
        </h3>
        <p className="text-sm text-muted">{placeLine(e, locale)}</p>
        {e.partnerName && <p className="mt-auto pt-2 text-sm font-medium text-body">{e.partnerName}</p>}
      </div>
    </article>
  );
}
