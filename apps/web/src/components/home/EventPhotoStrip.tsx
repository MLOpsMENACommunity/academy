import type { HomeEventPhotoDto, Locale } from '@academy/shared';
import Image from 'next/image';
import Link from 'next/link';
import { pick } from '@/lib/sessions';

/**
 * Home page: photos from our events moving slowly across the page (picked with "Show on home
 * page" in Admin → event → Photos). Each photo opens its event. Pauses on hover and focus; for
 * reduced motion it is a still, wrapped row (globals.css .marquee, .photo-strip).
 */
export function EventPhotoStrip({
  photos,
  locale,
  label,
}: {
  photos: HomeEventPhotoDto[];
  locale: Locale;
  label: string;
}) {
  // Enough tiles to fill a wide screen before the loop repeats.
  const row =
    photos.length >= 8
      ? photos
      : Array.from({ length: Math.ceil(8 / photos.length) }, () => photos).flat();
  const tile = (p: HomeEventPhotoDto, i: number, hidden: boolean) => {
    const title = pick(locale, p.eventTitleEn, p.eventTitleAr);
    const caption = pick(locale, p.captionEn, p.captionAr).trim();
    return (
      <li
        key={`${p.id}-${i}`}
        className="photo-strip-tile group relative h-44 shrink-0 overflow-hidden rounded-2xl bg-muted-bg sm:h-56"
        style={{ ['--r' as string]: `${(i % 5) - 2}deg` }}
      >
        <Link
          href={`/${locale}/events/${p.eventSlug}`}
          tabIndex={hidden ? -1 : undefined}
          className="block h-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
        >
          <Image
            src={p.url}
            alt={hidden ? '' : caption || title}
            width={420}
            height={280}
            unoptimized
            loading="lazy"
            className="photo-strip-img h-full w-auto max-w-none object-cover"
          />
          <span
            dir={locale === 'ar' ? 'rtl' : 'ltr'}
            className="photo-strip-caption absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-10 text-start text-sm font-medium text-white"
          >
            {caption || title}
          </span>
        </Link>
      </li>
    );
  };
  return (
    <div className="marquee photo-strip" dir="ltr">
      <div className="marquee-track">
        <ul aria-label={label} className="flex gap-4 py-3">
          {row.map((p, i) => tile(p, i, i >= photos.length))}
        </ul>
        <ul aria-hidden className="marquee-repeat flex gap-4 py-3">
          {row.map((p, i) => tile(p, i, true))}
        </ul>
      </div>
    </div>
  );
}
