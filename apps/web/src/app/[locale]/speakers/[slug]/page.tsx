import {
  courseAvailabilityText,
  eventSpeakerRoleLabels,
  type PublicSpeakerDto,
} from '@academy/shared';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { TopicList } from '@/components/archive/TopicList';
import { DateTile } from '@/components/sessions/SessionDate';
import { ProfileAvatar, ProfileHeader, ProfileSection, SkillChips, type ProfileNavItem, type ProfileStat } from '@/components/profile-page/ProfileParts';
import { buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { IconLinkedIn } from '@/components/ui/Icons';
import { isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { durationLabel, speakerPath } from '@/lib/archive';
import { formatDate } from '@/lib/format';
import { jsonLd } from '@/lib/jsonld';
import { alternates, DEFAULT_OG_IMAGE, notFoundMetadata } from '@/lib/seo';
import { serverGet, staticSlugs } from '@/lib/server-api';
import { excerpt, pick } from '@/lib/sessions';
import { absoluteUrl, community } from '@/lib/site';

type Props = { params: Promise<{ locale: string; slug: string }> };

export const revalidate = 60;

/** Static (ISR): see the course page. Known speakers are prerendered when the API is reachable at build time. */
export const dynamicParams = true;
export async function generateStaticParams() {
  return staticSlugs<{ slug: string }[]>('/speakers', (list) => list.map((s) => s.slug));
}

async function load(slug: string): Promise<PublicSpeakerDto | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  return serverGet<PublicSpeakerDto>(`/speakers/${slug}`);
}

/** Site paths (/speakers/x.webp) become absolute for crawlers and link previews. */
const absolutePhoto = (url: string) => (url.startsWith('/') ? absoluteUrl(url) : url);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const s = await load(slug);
  if (!s) return notFoundMetadata(locale);
  const t = createTranslator(locale);
  const name = pick(locale, s.name, s.nameAr);
  const bio = pick(locale, s.bioEn, s.bioAr);
  const description = excerpt(bio, 160) || t('speakers.metaDescription', { name });
  return {
    title: name,
    description,
    alternates: alternates(locale, `/speakers/${s.slug}`),
    openGraph: { title: name, description, type: 'profile', url: absoluteUrl(speakerPath(locale, s.slug)), images: s.photoUrl ? [absolutePhoto(s.photoUrl)] : [DEFAULT_OG_IMAGE] },
  };
}

export default async function SpeakerPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const s = await load(slug);
  if (!s) notFound();
  // A former address (the team changed the slug): send people and crawlers to the current one.
  if (s.slug !== slug) permanentRedirect(speakerPath(locale, s.slug));
  const t = createTranslator(locale);
  const name = pick(locale, s.name, s.nameAr);
  const title = pick(locale, s.titleEn, s.titleAr);
  const bio = pick(locale, s.bioEn, s.bioAr).trim();
  const url = absoluteUrl(speakerPath(locale, s.slug));
  const links = [
    ...(s.linkedinUrl ? [{ label: 'LinkedIn', href: s.linkedinUrl }] : []),
    ...(s.githubUrl ? [{ label: 'GitHub', href: s.githubUrl }] : []),
  ];

  const structured = [
    {
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: s.name,
      ...(s.nameAr ? { alternateName: s.nameAr } : {}),
      ...(s.titleEn ? { jobTitle: s.titleEn } : {}),
      ...(s.bioEn ? { description: excerpt(s.bioEn, 300) } : {}),
      ...(s.photoUrl ? { image: absolutePhoto(s.photoUrl) } : {}),
      url,
      ...(links.length ? { sameAs: links.map((l) => l.href) } : {}),
      affiliation: { '@type': 'Organization', name: 'MLOps MENA Community', url: community.mainSite },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: t('speakers.title'), item: absoluteUrl(`/${locale}/speakers`) },
        { '@type': 'ListItem', position: 2, name, item: url },
      ],
    },
  ];

  const past = s.events.filter((e) => e.past && e.status !== 'CANCELLED').length;
  const stats: ProfileStat[] = [
    ...(past ? [{ value: past, label: t('profilePage.stats.sessions') }] : []),
    ...(s.courses.length
      ? [{ value: s.courses.length, label: t('profilePage.stats.courses') }]
      : []),
  ];
  const nav: ProfileNavItem[] = [
    ...(bio ? [{ id: 'about', label: t('profilePage.about') }] : []),
    ...(s.skills.length ? [{ id: 'skills', label: t('profilePage.skills') }] : []),
    ...(s.events.length ? [{ id: 'sessions', label: t('speakers.sessions') }] : []),
    ...(s.courses.length ? [{ id: 'courses', label: t('speakers.courses') }] : []),
  ];
  const hasSide = s.skills.length > 0 || s.consultations;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structured)} />
      <ProfileHeader
        locale={locale}
        name={name}
        headline={title}
        top={
          <nav aria-label={t('course.breadcrumbLabel')} className="text-[0.9375rem]">
            <Link
              href={`/${locale}/speakers`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-card/80 px-3 font-medium text-fg/80 backdrop-blur hover:text-fg"
            >
              <span aria-hidden className="inline-block rtl:rotate-180">
                ←
              </span>
              {t('speakers.title')}
            </Link>
          </nav>
        }
        avatar={
          <ProfileAvatar
            name={name}
            photo={
              s.photoUrl ? (
                // unoptimized: photos are small already, and admins may paste them from any host.
                <Image src={s.photoUrl} alt="" width={144} height={144} unoptimized priority />
              ) : null
            }
          />
        }
        tags={[
          { label: t('profilePage.role.speaker'), tone: 'speaker' },
          ...(s.consultations
            ? [{ label: t('profilePage.role.expert'), tone: 'expert' as const }]
            : []),
        ]}
        actions={
          <>
            {links.map((l) => (
              <a
                key={l.label}
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass('secondary', 'md')}
              >
                {l.label === 'LinkedIn' && <IconLinkedIn size={18} />}
                {l.label} <span aria-hidden>↗</span>
              </a>
            ))}
            {s.consultations && (
              <Link
                href={`/${locale}/consultations/${s.slug}`}
                className={buttonClass('accent', 'md')}
              >
                {t('speakers.consultation.cta')}
              </Link>
            )}
          </>
        }
        stats={stats}
        nav={nav}
        navLabel={t('profilePage.nav')}
      />

      <Container className="py-8 sm:py-10">
        <div
          className={`grid gap-6 ${hasSide ? 'lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]' : 'max-w-3xl'}`}
        >
          <div className="flex min-w-0 flex-col gap-6">
            {bio && (
              <ProfileSection id="about" title={t('profilePage.about')}>
                <p className="text-[1.0625rem] leading-relaxed whitespace-pre-line text-body">
                  {bio}
                </p>
              </ProfileSection>
            )}
            {s.events.length > 0 && (
            <ProfileSection id="sessions" title={t('speakers.sessions')}>
              <ul>
                {s.events.map((e) => (
                  <li
                    key={e.slug}
                    className="relative flex items-start gap-5 border-t border-line py-5 last:border-b"
                  >
                    <DateTile iso={e.startsAt} />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-medium sm:text-lg">
                        <Link
                          href={`/${locale}/sessions/${e.slug}`}
                          className="after:absolute after:inset-0 hover:text-primary"
                        >
                          {pick(locale, e.titleEn, e.titleAr)}
                        </Link>
                      </h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
                        <time dateTime={e.startsAt}>{formatDate(e.startsAt, locale)}</time>
                        <span aria-hidden>·</span>
                        {durationLabel(e.durationMin, locale)}
                        {e.role && (
                          <>
                            <span aria-hidden>·</span>
                            {eventSpeakerRoleLabels[e.role][locale]}
                          </>
                        )}
                        {e.status === 'CANCELLED' ? (
                          <span className="font-medium text-warning">
                            · {t('speakers.cancelled')}
                          </span>
                        ) : !e.past ? (
                          <span className="font-medium text-primary">
                            · {t('speakers.upcoming')}
                          </span>
                        ) : e.recordingUrl ? (
                          <span className="font-medium text-success">
                            · {t('speakers.hasRecording')}
                          </span>
                        ) : null}
                      </p>
                      <TopicList
                        topics={e.topics}
                        locale={locale}
                        label={t('sessions.topics')}
                        className="mt-2"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </ProfileSection>
          )}

        {s.courses.length > 0 && (
          <ProfileSection id="courses" title={t('speakers.courses')}>
            <ul>
              {s.courses.map((c) => (
                <li key={c.slug} className="relative border-t border-line py-5 last:border-b">
                  <h3 className="text-base font-medium sm:text-lg">
                    <Link href={`/${locale}/courses/${c.slug}`} className="after:absolute after:inset-0 hover:text-primary">
                      {pick(locale, c.titleEn, c.titleAr)}
                    </Link>
                  </h3>
                  <p className="mt-0.5 text-sm text-muted">
                    {c.completed
                      ? c.cohortNumber
                        ? t('course.completedBadge', { n: c.cohortNumber })
                        : t('course.completed')
                      : courseAvailabilityText(c, locale)}
                    {c.startDate && !c.selfPaced && (
                      <>
                        {' · '}
                        {c.endDate
                          ? t('course.range', { start: formatDate(c.startDate, locale), end: formatDate(c.endDate, locale) })
                          : formatDate(c.startDate, locale)}
                      </>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </ProfileSection>
        )}
          </div>
          {hasSide && (
            <div className="flex min-w-0 flex-col gap-6">
              {s.skills.length > 0 && (
                <ProfileSection id="skills" title={t('profilePage.skills')}>
                  <SkillChips skills={s.skills} label={t('profilePage.skills')} />
                </ProfileSection>
              )}
              {/* They're on the consultations page, so people can book them from here. */}
              {s.consultations && (
                <aside
                  aria-labelledby="book-consultation"
                  className="reveal flex flex-col gap-4 rounded-card border border-primary/25 bg-primary-soft p-5 sm:p-6 lg:sticky lg:top-24"
                >
                  <div className="min-w-0">
                    <h2 id="book-consultation" className="text-lg font-semibold sm:text-xl">
                      {t('speakers.consultation.title')}
                    </h2>
                    <p className="mt-1 text-body">{t('speakers.consultation.body', { name })}</p>
                  </div>
                  <Link
                    href={`/${locale}/consultations/${s.slug}`}
                    className={buttonClass('primary', 'md', 'self-start')}
                  >
                    {t('speakers.consultation.cta')}
                  </Link>
                </aside>
              )}
            </div>
          )}
        </div>
      </Container>
    </>
  );
}
