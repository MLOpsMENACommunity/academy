import type { Locale } from '@academy/shared';

/**
 * A badge in a round tile, named for screen readers and on hover.
 * With artwork (uploaded in Admin → Points & badges) the picture floats gently, a shine
 * sweeps across it now and then and it pops on hover; an animated WebP or GIF plays as is.
 * Reduced motion keeps it still. Without artwork the badge shows its emoji.
 */
export function BadgeIcon({
  icon,
  name,
  imageUrl,
  size = 'md',
}: {
  icon: string;
  name: string;
  imageUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const box =
    size === 'sm' ? 'size-7 text-base' : size === 'lg' ? 'size-12 text-2xl' : 'size-9 text-lg';
  if (imageUrl) {
    const big = size === 'sm' ? 'size-8' : size === 'lg' ? 'size-16' : 'size-12';
    return (
      <span
        role="img"
        aria-label={name}
        title={name}
        className={`badge-art inline-grid ${big} shrink-0 place-items-center`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- small uploaded art, often an animated WebP */}
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="badge-art-img size-full object-contain"
        />
      </span>
    );
  }
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className={`inline-grid ${box} shrink-0 place-items-center rounded-full border border-line bg-muted-bg leading-none`}
    >
      {icon}
    </span>
  );
}

export function badgeName(
  b: { nameEn: string; nameAr: string },
  locale: Locale,
  period?: number | null,
  weekLabel?: (n: number) => string,
): string {
  const name = locale === 'ar' ? b.nameAr || b.nameEn : b.nameEn;
  return period && weekLabel ? `${name} · ${weekLabel(period)}` : name;
}
