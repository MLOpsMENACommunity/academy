import {
  linkedInShareUrl,
  publicProfilePath,
  skillLabels,
  skillLevelShort,
  type PublicLinkKind,
} from '@academy/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CSSProperties } from 'react';
import { BadgeIcon, badgeName } from '@/components/points/BadgeIcon';
import {
  ProfileAvatar,
  ProfileHeader,
  ProfileSection,
  ProfileTimeline,
  SkillChips,
  SkillMeters,
  type ProfileNavItem,
  type ProfileStat,
  type TimelineItem,
} from '@/components/profile-page/ProfileParts';
import { buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { IconLinkedIn } from '@/components/ui/Icons';
import { isLocale } from '@/i18n/config';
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

  const name = locale === 'ar' && p.nameAr ? p.nameAr : p.name;
  const certificates = p.certificates ?? [];
  const badges = p.badges ?? [];
  const skills = p.skills ?? [];
  const tools = p.tools ?? [];
  const courseTitle = (c: { courseTitleEn: string; courseTitleAr: string }) =>
    locale === 'ar' ? c.courseTitleAr || c.courseTitleEn : c.courseTitleEn;

  const stats: ProfileStat[] = [
    ...(p.points !== null ? [{ value: p.points, label: t('publicPage.page.points') }] : []),
    ...(p.certificates
      ? [{ value: certificates.length, label: t('publicPage.page.certificatesN') }]
      : []),
    ...(p.badges ? [{ value: badges.length, label: t('publicPage.page.badgesN') }] : []),
  ];

  // The journey: certificates and badges, newest first, then the day they joined.
  const journey: TimelineItem[] = [
    ...certificates.map((c) => ({
      at: c.issuedAt,
      item: {
        key: `c-${c.serial}`,
        tone: 'green' as const,
        title: t('profilePage.journey.certificate', { course: courseTitle(c) }),
        meta: formatDate(c.issuedAt, locale),
      },
    })),
    ...badges.map((b, i) => ({
      at: b.awardedAt,
      item: {
        key: `b-${i}`,
        tone: 'orange' as const,
        title: t('profilePage.journey.badge', { name: badgeName(b, locale) }),
        meta: formatDate(b.awardedAt, locale),
      },
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8)
    .map((x) => x.item);
  journey.push({
    key: 'joined',
    tone: 'cyan',
    title: t('profilePage.journey.joined'),
    meta: formatDate(p.memberSince, locale),
  });

  const nav: ProfileNavItem[] = [
    ...(p.bio ? [{ id: 'about', label: t('profilePage.about') }] : []),
    ...(skills.length || tools.length ? [{ id: 'skills', label: t('profilePage.skills') }] : []),
    { id: 'journey', label: t('profilePage.journeyTitle') },
    ...(certificates.length
      ? [{ id: 'certificates', label: t('publicPage.page.certificates') }]
      : []),
    ...(badges.length ? [{ id: 'badges', label: t('publicPage.page.badges') }] : []),
  ];
  const pageUrl = absoluteUrl(publicProfilePath(locale, p.handle));

  return (
    <>
      <ProfileHeader
        locale={locale}
        name={name}
        headline={p.headline}
        avatar={
          <ProfileAvatar
            name={name}
            photo={
              p.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- served by the API, only while the page is public
                <img
                  src={`/api/u/${p.handle}/photo?v=${p.photo}`}
                  alt={t('publicPage.page.photoAlt', { name })}
                  width={144}
                  height={144}
                />
              ) : null
            }
          />
        }
        tags={[{ label: t('profilePage.role.student'), tone: 'student' }]}
        actions={
          <a
            href={linkedInShareUrl(pageUrl)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass('secondary', 'md')}
          >
            <IconLinkedIn size={18} />
            {t('profilePage.shareLinkedIn')}
          </a>
        }
        stats={stats}
        links={
          p.links.length > 0 ? (
            <ul className="flex flex-wrap gap-2" aria-label={t('publicPage.page.links')}>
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
          ) : null
        }
        nav={nav}
        navLabel={t('profilePage.nav')}
      />

      <Container className="py-8 sm:py-10">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-6">
            {p.bio && (
              <ProfileSection id="about" title={t('profilePage.about')}>
                <p
                  className="text-[1.0625rem] leading-relaxed whitespace-pre-line text-body"
                  dir="auto"
                >
                  {p.bio}
                </p>
              </ProfileSection>
            )}
            <ProfileSection id="journey" title={t('profilePage.journeyTitle')}>
              <ProfileTimeline items={journey} />
            </ProfileSection>
            {certificates.length > 0 && (
              <ProfileSection id="certificates" title={t('publicPage.page.certificates')}>
                <ul className="flex flex-col gap-3">
                  {certificates.map((c) => (
                    <li
                      key={c.serial}
                      className="card-lift flex flex-wrap items-center gap-3 rounded-xl border border-line-soft p-4"
                    >
                      <span
                        aria-hidden
                        className="grid size-11 place-items-center rounded-xl bg-logo-green-soft text-xl"
                      >
                        🎓
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-fg" dir="auto">
                          {courseTitle(c)}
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
              </ProfileSection>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            {(skills.length > 0 || tools.length > 0) && (
              <ProfileSection
                id="skills"
                title={t('profilePage.skills')}
                aside={
                  skills.length > 0 ? (
                    <span className="text-[0.8125rem] text-muted">
                      {t('profilePage.selfRated')}
                    </span>
                  ) : null
                }
              >
                {skills.length > 0 && (
                  <SkillMeters
                    skills={skills.map((s) => ({
                      key: s.skill,
                      name: skillLabels[s.skill][locale],
                      level: s.level,
                      levelLabel: skillLevelShort(s.level, locale),
                    }))}
                  />
                )}
                {tools.length > 0 && (
                  <div className={skills.length ? 'mt-6' : ''}>
                    <h3 className="mb-3 text-[0.9375rem] font-semibold">
                      {t('profilePage.tools')}
                    </h3>
                    <SkillChips skills={tools} label={t('profilePage.tools')} />
                  </div>
                )}
              </ProfileSection>
            )}
            {badges.length > 0 && (
              <ProfileSection id="badges" title={t('publicPage.page.badges')}>
                <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-3">
                  {badges.map((b, i) => (
                    <li
                      key={i}
                      style={{ '--i': i } as CSSProperties}
                      className="badge-pop flex flex-col items-center gap-2 rounded-xl p-2 text-center"
                    >
                      <BadgeIcon icon={b.icon} name={badgeName(b, locale)} size="lg" />
                      <span className="text-[0.8125rem] leading-snug text-fg">
                        {badgeName(b, locale)}
                      </span>
                    </li>
                  ))}
                </ul>
              </ProfileSection>
            )}
            <div className="reveal flex flex-wrap items-center gap-4 rounded-card bg-muted-bg p-5">
              {/* eslint-disable-next-line @next/next/no-img-element -- small decorative sticker */}
              <img src="/stickers/n7-i-love-mlops-mena.webp" alt="" width={64} height={64} />
              <p className="min-w-0 flex-1 text-sm text-body">{t('publicPage.page.cta')}</p>
              <Link href={`/${locale}/courses`} className={buttonClass('primary', 'md')}>
                {t('share.page.browse')}
              </Link>
            </div>
          </div>
        </div>
      </Container>
    </>
  );
}
