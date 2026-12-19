'use client';

import { computeCompleteness, CORE_FIELD_SECTION, isRequiredSection, missingCommunityHandles, PROFILE_SECTIONS, safeReturnTo, type MeResponse, type ProfileDto } from '@academy/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { PointsHistory } from '@/components/points/PointsHistory';
import { ProfileAvatar, ProfileCover } from '@/components/profile-page/ProfileParts';
import { PublicPageSettings } from '@/components/public-profile/PublicPageSettings';
import { ReviewCards } from '@/components/review/ReviewCards';
import { AccountPanel } from '@/components/profile/AccountPanel';
import { ProfileNudge } from '@/components/profile/ProfileNudge';
import { SectionForm } from '@/components/profile/SectionForm';
import { TelegramConnect } from '@/components/profile/TelegramConnect';
import { Alert } from '@/components/ui/Alert';
import { buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Progress } from '@/components/ui/Progress';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';

const TABS = [...PROFILE_SECTIONS, 'public', 'points', 'review', 'account'] as const;
type Tab = (typeof TABS)[number];

export function ProfilePage() {
  return <RequireAuth>{(user) => <Tabs user={user} />}</RequireAuth>;
}

function Tabs({ user }: { user: MeResponse }) {
  const { locale, t } = useI18n();
  const { reload } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const initial = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'core';
  const [tab, setTab] = useState<Tab>(initial);
  // Sent here from the Apply page (or an event) to fill in missing items: the way back is kept.
  const returnTo = safeReturnTo(params.get('returnTo'), '') || null;
  const [profile, setProfile] = useState<ProfileDto | null>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    api<ProfileDto>('/me/profile').then(setProfile).catch(() => setLoadError(true));
  }, []);

  // A deep link to a later tab (e.g. ?tab=review): bring it into view on phones, where the tab row scrolls.
  useEffect(() => {
    if (profile) refs.current[initial]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [profile, initial]);

  const select = (next: Tab, focus = false) => {
    setTab(next);
    router.replace(`/${locale}/profile?tab=${next}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ''}`, { scroll: false });
    if (focus) refs.current[next]?.focus();
  };

  // Arrow-key navigation per the WAI-ARIA tabs pattern (mirrored in RTL).
  const onKey = (e: KeyboardEvent) => {
    const i = TABS.indexOf(tab);
    const forward = locale === 'ar' ? 'ArrowLeft' : 'ArrowRight';
    const backward = locale === 'ar' ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === forward) select(TABS[(i + 1) % TABS.length]!, true);
    else if (e.key === backward) select(TABS[(i - 1 + TABS.length) % TABS.length]!, true);
    else return;
    e.preventDefault();
  };

  if (loadError) {
    return (
      <Container className="py-12">
        <Alert tone="danger">{t('errors.generic')}</Alert>
      </Container>
    );
  }
  if (!profile) return <PageSpinner />;
  const completeness = computeCompleteness(profile);
  // Mark every required tab that still has a gap, not just Basics.
  const missingSections = new Set<string>(completeness.missingCore.map((f) => CORE_FIELD_SECTION[f]));
  // Learners from before the Telegram and Discord usernames were asked: needed for their next application.
  const needsHandles = user.learning && missingCommunityHandles(profile);
  if (needsHandles) missingSections.add('community');

  const displayName = (locale === 'ar' ? profile.fullNameAr || profile.fullNameEn : profile.fullNameEn || profile.fullNameAr) ?? '';
  const headline = [profile.jobTitle, profile.company].filter(Boolean).join(' · ');

  return (
    <Container className="max-w-4xl py-10">
      <div className="overflow-hidden rounded-card border border-line bg-card">
        <ProfileCover />
        <div className="relative -mt-12 flex flex-col gap-4 px-5 pb-5 sm:-mt-14 sm:flex-row sm:items-end sm:gap-6 sm:px-7">
          <ProfileAvatar name={displayName || user.email} photo={null} size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-[0.8125rem] font-semibold tracking-wide text-primary">{t('profile.title')}</p>
            <h1 className="truncate text-[1.75rem] leading-tight" dir="auto">
              {displayName || user.email}
            </h1>
            {headline && (
              <p className="truncate text-muted" dir="auto">
                {headline}
              </p>
            )}
          </div>
        </div>
        <div className="grid gap-3 border-t border-line px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-end sm:px-7">
          <Progress value={profile.completeness} label={t('profile.completeness', { percent: profile.completeness })} />
          {profile.updatedAt && <p className="text-sm text-muted">{t('profile.lastUpdated', { date: formatDate(profile.updatedAt, locale) })}</p>}
        </div>
      </div>
      {returnTo && (
        <Alert tone="info" className="mt-4" title={t('profile.returnBanner.title')}>
          <Link href={returnTo} className={buttonClass('accent', 'md', 'mt-2')}>
            {t('profile.returnBanner.cta')}
          </Link>
        </Alert>
      )}
      {/* A nudge, never a gate: applying asks only for what the course needs. */}
      {!completeness.coreComplete && !returnTo && <ProfileNudge completeness={profile.completeness} className="mt-4" />}
      {needsHandles && (
        <Alert tone="warning" className="mt-4" title={t('profile.handlesBanner.title')}>
          {t('profile.handlesBanner.body')}{' '}
          {tab !== 'community' && (
            <button type="button" className="font-semibold underline" onClick={() => select('community', true)}>
              {t('profile.handlesBanner.cta')}
            </button>
          )}
        </Alert>
      )}

      <div
        role="tablist"
        aria-label={t('profile.title')}
        className="-mx-4 mt-8 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0"
        onKeyDown={onKey}
      >
        {TABS.map((s) => (
          <button
            key={s}
            ref={(el) => {
              refs.current[s] = el;
            }}
            role="tab"
            id={`tab-${s}`}
            aria-selected={tab === s}
            aria-controls={`panel-${s}`}
            tabIndex={tab === s ? 0 : -1}
            onClick={() => select(s)}
            className={`min-h-11 shrink-0 border-b-2 px-3 text-sm font-semibold whitespace-nowrap ${
              tab === s ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-fg'
            }`}
          >
            {s === 'points' ? t('points.tab') : s === 'review' ? t('review.tab') : s === 'public' ? t('publicPage.tab') : t(`profile.sections.${s}`)}
            {s !== 'account' && s !== 'points' && s !== 'review' && s !== 'public' && completeness.incompleteSections.includes(s) && (
              <span className="ms-1.5 inline-block size-1.5 rounded-full bg-accent align-middle" aria-hidden />
            )}
            {missingSections.has(s) && (
              <span className="ms-1.5 inline-block size-1.5 rounded-full bg-danger align-middle" aria-hidden />
            )}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="pt-6" tabIndex={0}>
        {tab === 'account' ? (
          <AccountPanel user={user} />
        ) : tab === 'points' ? (
          <PointsHistory />
        ) : tab === 'review' ? (
          <ReviewCards />
        ) : tab === 'public' ? (
          <PublicPageSettings />
        ) : (
          <>
            <div className="rounded-card border border-line bg-card p-5 sm:p-8">
              <h2 className="text-xl">
                {t(`profile.sections.${tab}`)}
                {!isRequiredSection(tab) && (
                  <>
                    {' '}
                    <span className="text-base font-normal text-muted">({t('common.optional')})</span>
                  </>
                )}
              </h2>
              <p className="mt-1 text-sm text-muted">{t(`profile.sectionHints.${tab}`)}</p>
              {/* Every step saves with gaps; free courses need the required steps when applying. */}
              {isRequiredSection(tab) && <p className="mt-1 text-xs text-muted">{t('profile.neededForFree')}</p>}
              <div className="mb-6" />
              <SectionForm
                key={tab}
                section={tab}
                profile={profile}
                onSaved={(p) => {
                  setProfile(p);
                  if (p.coreComplete !== profile.coreComplete || missingCommunityHandles(p) !== missingCommunityHandles(profile)) void reload();
                }}
              />
            </div>
            {tab === 'community' && <TelegramConnect />}
          </>
        )}
      </div>
    </Container>
  );
}
