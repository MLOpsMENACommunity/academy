import { publicProfilePath, type PublicLinkKind } from '@academy/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeIcon, badgeName } from '@/components/points/BadgeIcon';
import { buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { intlLocale, isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { formatDate } from '@/lib/format';
import { absoluteUrl } from '@/lib/site';
import { lookupProfile } from './data';

type Props = { params: Promise<{ locale: string; handle: string }> };

/** A student's public page. Always fresh (turning it off works at once); kept out of search. */
export const dynamic = 'force-dynamic';

const LINK_ICONS: Record<PublicLinkKind, string> = {
  linkedin: 'in',
  github: '⌥',
  website: '🌐',
  kaggle: 'k',
  huggingface: '🤗',
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, handle } = await params;
  if (!isLocale(locale)) return {};
  const t = createTranslator(locale);
  const p = await lookupProfile(handle).catch(() => null);
  const robots = { index: false, follow: false };
  if (!p) return { title: t('publicPage.page.gone'), robots };
  const title = t('publicPage.page.metaTitle', { name: p.name });
  const description = p.headline || t('publicPage.page.metaDescription', { name: p.name });
  return {
    title,
    description,
    robots,
    openGraph: {
      title,
      description,
      type: 'profile',
      url: absoluteUrl(publicProfilePath(locale, p.handle)),
    },
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { locale, handle } = await params;
  if (!isLocale(locale)) notFound();
  const t = createTranslator(locale);
  const p = await lookupProfile(handle);
  if (!p) {
    return (
      <Container>
        <div className="mx-auto max-w-xl py-20 text-center">
          <h1 className="text-3xl">{t('publicPage.page.gone')}</h1>
          <p className="mt-3 text-muted">{t('publicPage.page.goneText')}</p>
          <Link href={`/${locale}/courses`} className={buttonClass('primary', 'lg', 'mt-8')}>
            {t('share.page.browse')}
          </Link>
        </div>
      </Container>
    );
  }
  const nf = new Intl.NumberFormat(intlLocale(locale));
  const initials = p.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join('')
    .toUpperCase();
  const stats = [
    p.points !== null ? { n: p.points, label: t('publicPage.page.points') } : null,
    p.certificates ? { n: p.certificates.length, label: t('publicPage.page.certificatesN') } : null,
    p.badges ? { n: p.badges.length, label: t('publicPage.page.badgesN') } : null,
  ].filter((s): s is { n: number; label: string } => s !== null);

  return (
    <Container>
      <div className="mx-auto flex max-w-3xl flex-col gap-6 py-8 sm:py-12">
        <article className="overflow-hidden rounded-card border border-line bg-card">
          <div
            aria-hidden
            className="h-28 bg-[linear-gradient(110deg,#0f8fa0_0%,#33b37a_40%,#f4b63f_75%,#ff9912_100%)] sm:h-36"
          />
          <div className="px-5 pb-6 sm:px-8">
            <div className="-mt-14">
              {p.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- served by the API, only while the page is public
                <img
                  src={`/api/u/${p.handle}/photo?v=${p.photo}`}
                  alt={t('publicPage.page.photoAlt', { name: p.name })}
                  width={112}
                  height={112}
                  className="size-28 rounded-full border-4 border-card bg-card object-cover"
                />
              ) : (
                <span
                  aria-hidden
                  className="grid size-28 place-items-center rounded-full border-4 border-card bg-primary-soft text-3xl font-semibold text-primary"
                >
                  {initials}
                </span>
              )}
              <div className="mt-3 min-w-0">
                <h1 className="text-2xl leading-tight sm:text-3xl" dir="auto">
                  {p.name}
                </h1>
                {p.headline && (
                  <p className="mt-1 text-body" dir="auto">
                    {p.headline}
                  </p>
                )}
              </div>
            </div>
            {p.links.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-2" aria-label={t('publicPage.page.links')}>
                {p.links.map((l) => (
                  <li key={l.kind}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line-button px-4 text-sm font-medium text-fg hover:bg-hover-bg"
                    >
                      <span aria-hidden className="text-xs font-bold text-primary">
                        {LINK_ICONS[l.kind]}
                      </span>
                      {t(`publicPage.links.${l.kind}`)}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {p.bio && (
              <p className="mt-5 whitespace-pre-line leading-relaxed text-body" dir="auto">
                {p.bio}
              </p>
            )}
            {stats.length > 0 && (
              <dl className="mt-6 grid grid-cols-3 gap-3">
                {stats.map((s) => (
                  <div key={s.label} className="rounded-xl bg-muted-bg px-3 py-3 text-center">
                    <dt className="text-xs text-muted">{s.label}</dt>
                    <dd className="text-2xl font-semibold tabular-nums text-fg">
                      {nf.format(s.n)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="mt-4 text-xs text-muted">
              {t('publicPage.page.memberSince', { date: formatDate(p.memberSince, locale) })}
            </p>
          </div>
        </article>

        {p.certificates && p.certificates.length > 0 && (
          <section
            aria-labelledby="pp-certs"
            className="rounded-card border border-line bg-card p-5 sm:p-8"
          >
            <h2 id="pp-certs" className="text-xl">
              {t('publicPage.page.certificates')}
            </h2>
            <ul className="mt-4 flex flex-col gap-3">
              {p.certificates.map((c) => (
                <li
                  key={c.serial}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-line-soft p-4"
                >
                  <span aria-hidden className="text-2xl">
                    🎓
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-fg" dir="auto">
                      {locale === 'ar' ? c.courseTitleAr || c.courseTitleEn : c.courseTitleEn}
                    </span>
                    <span className="text-xs text-muted">
                      {formatDate(c.issuedAt, locale)}
                      {c.grade ? ` · ${c.grade}` : ''}
                    </span>
                  </span>
                  <Link
                    href={`/${locale}/certificates/${c.serial}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    {t('publicPage.page.verify')}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {p.badges && p.badges.length > 0 && (
          <section
            aria-labelledby="pp-badges"
            className="rounded-card border border-line bg-card p-5 sm:p-8"
          >
            <h2 id="pp-badges" className="text-xl">
              {t('publicPage.page.badges')}
            </h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {p.badges.map((b, i) => (
                <li
                  key={i}
                  className="flex items-center gap-3 rounded-xl border border-line-soft p-3"
                >
                  <BadgeIcon icon={b.icon} imageUrl={b.imageUrl} name={badgeName(b, locale)} />
                  <span className="min-w-0 text-sm">
                    <span className="block truncate font-medium text-fg">
                      {badgeName(b, locale)}
                    </span>
                    <span className="text-xs text-muted">{formatDate(b.awardedAt, locale)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-4 rounded-card bg-muted-bg p-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- small decorative sticker */}
          <img src="/stickers/n7-i-love-mlops-mena.webp" alt="" width={64} height={64} />
          <p className="min-w-0 flex-1 text-sm text-body">{t('publicPage.page.cta')}</p>
          <Link href={`/${locale}/courses`} className={buttonClass('primary', 'md')}>
            {t('share.page.browse')}
          </Link>
        </div>
      </div>
    </Container>
  );
}
