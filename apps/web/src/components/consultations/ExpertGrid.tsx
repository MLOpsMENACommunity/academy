'use client';

import { profileLines, type ConsultantCardDto } from '@academy/shared';
import Link from 'next/link';
import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { IconBriefcase, IconClock, IconGraduation, IconSearch } from '@/components/ui/Icons';
import { useI18n } from '@/i18n/client';
import { pick } from '@/lib/sessions';
import { ExpertAvatar, expertName } from './shared';

/** Experts shown before "See more": two rows of three. */
const FIRST = 6;
/** "Can help with" chips on a card; the rest are on the expert's page. */
const HELPS_ON_CARD = 4;

/** Each card's band, in the logo's soft colours. */
const BANDS = [
  'bg-linear-to-br from-logo-cyan-soft via-primary-soft to-logo-green-soft',
  'bg-linear-to-br from-logo-orange-soft via-logo-amber-soft to-logo-cyan-soft',
  'bg-linear-to-br from-logo-green-soft via-logo-cyan-soft to-primary-soft',
] as const;

type Filter = 'all' | 'calls' | 'companies';

const takesCalls = (e: ConsultantCardDto) => e.offerings.some((o) => o.mode === 'BOOK') || e.price30Egp !== null || e.price60Egp !== null;
const takesCompanies = (e: ConsultantCardDto) => e.offerings.some((o) => o.mode === 'REQUEST');

/**
 * The consultations page's experts, in the admins' order: a search, a filter by kind of session,
 * and one card each with who they are, where they work, what they studied and what they can help
 * with (no prices: those come once a day is picked).
 */
export function ExpertGrid({ experts }: { experts: ConsultantCardDto[] }) {
  const { locale, t } = useI18n();
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const searchId = useId();

  const matches = useMemo(() => {
    const q = query.trim().toLocaleLowerCase(locale);
    return experts.filter((e) => {
      if (filter === 'calls' && !takesCalls(e)) return false;
      if (filter === 'companies' && !takesCompanies(e)) return false;
      if (!q) return true;
      return [e.name, e.nameAr, e.titleEn, e.titleAr, e.helpsWithEn, e.helpsWithAr, e.experienceEn, e.experienceAr, e.educationEn, e.educationAr]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase(locale)
        .includes(q);
    });
  }, [experts, filter, query, locale]);
  // Searching or filtering shows every match; otherwise the first rows, then "See more".
  const narrowed = query.trim() !== '' || filter !== 'all';
  const shown = narrowed || all ? matches : matches.slice(0, FIRST);

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: t('consultations.filterAll') },
    { key: 'calls', label: t('consultations.filterCalls') },
    ...(experts.some(takesCompanies) ? [{ key: 'companies' as const, label: t('consultations.filterCompanies') }] : []),
  ];

  return (
    <>
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <label htmlFor={searchId} className="sr-only">
            {t('consultations.searchLabel')}
          </label>
          <span className="pointer-events-none absolute inset-y-0 start-3.5 grid place-items-center text-muted">
            <IconSearch size={18} />
          </span>
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
            placeholder={t('consultations.searchPlaceholder')}
            className="min-h-11 w-full rounded-full border border-line bg-card ps-10 pe-4 text-[0.9375rem] text-fg placeholder:text-muted focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          />
        </div>
        <div role="group" aria-label={t('consultations.filterLabel')} className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`min-h-10 rounded-full border px-4 text-[0.875rem] font-medium transition-colors ${
                filter === f.key ? 'border-primary bg-primary text-white' : 'border-line bg-card text-body hover:border-primary hover:text-primary'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {t('consultations.count', { count: matches.length })}
      </p>

      {matches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-card p-10 text-center">
          <p className="text-body">{t('consultations.noMatch')}</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
            className={buttonClass('secondary', 'md', 'mt-4')}
          >
            {t('consultations.clearSearch')}
          </button>
        </div>
      ) : (
        <ul key={filter} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((e, i) => (
            <ExpertCard key={e.slug} expert={e} index={i} />
          ))}
        </ul>
      )}

      {!narrowed && matches.length > FIRST && (
        <div className="mt-10 flex justify-center">
          <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className={buttonClass('secondary', 'md', 'rounded-full px-6')}>
            {all ? t('consultations.seeLess') : t('consultations.seeMore', { count: matches.length - FIRST })}
          </button>
        </div>
      )}
    </>
  );
}

function ExpertCard({ expert: e, index }: { expert: ConsultantCardDto; index: number }) {
  const { locale, t } = useI18n();
  const name = expertName(e, locale);
  const helps = profileLines(pick(locale, e.helpsWithEn, e.helpsWithAr));
  const [now] = profileLines(pick(locale, e.experienceEn, e.experienceAr));
  const [degree] = profileLines(pick(locale, e.educationEn, e.educationAr));
  const bio = pick(locale, e.bioEn, e.bioAr);
  const href = `/${locale}/consultations/${e.slug}`;
  const sessions = e.offerings.map((o) => pick(locale, o.nameEn, o.nameAr));

  return (
    <li
      style={{ '--i': index % FIRST } as CSSProperties}
      className="group card-lift card-shine cons-card-in relative flex flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-sm hover:border-primary/40"
    >
      <div aria-hidden className={`h-24 ${BANDS[index % BANDS.length]}`} />
      <div className="-mt-14 flex flex-1 flex-col px-5 pb-5 sm:px-6 sm:pb-6">
        <div className="flex flex-col items-center text-center">
          <span className="cons-avatar relative z-10 rounded-full">
            <ExpertAvatar name={name} photoUrl={e.photoUrl} index={index} size="xl" />
          </span>
          <h2 className="mt-3 text-[1.1875rem] leading-snug font-semibold text-fg">
            <Link href={href} className="hover:text-primary">
              {name}
            </Link>
          </h2>
          <p className="mt-1 line-clamp-2 min-h-[2.6em] text-[0.875rem] leading-snug text-muted">{pick(locale, e.titleEn, e.titleAr)}</p>
        </div>

        {(now || degree) && (
          <dl className="mt-5 flex flex-col gap-2.5 text-[0.9rem] text-body">
            {now && (
              <Fact icon={<IconBriefcase size={17} />} label={t('consultations.experience')}>
                {now}
              </Fact>
            )}
            {degree && (
              <Fact icon={<IconGraduation size={17} />} label={t('consultations.education')}>
                {degree}
              </Fact>
            )}
          </dl>
        )}
        {!now && !degree && bio && <p className="mt-5 line-clamp-3 text-[0.9rem] leading-relaxed text-body">{bio}</p>}

        {helps.length > 0 && (
          <div className="mt-5">
            <p className="text-[0.75rem] font-semibold tracking-wider text-muted uppercase">{t('consultations.helpsWith')}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {helps.slice(0, HELPS_ON_CARD).map((h) => (
                <li key={h} className="rounded-lg bg-primary-soft px-2.5 py-1 text-[0.8125rem] leading-snug text-primary">
                  {h}
                </li>
              ))}
              {helps.length > HELPS_ON_CARD && (
                <li className="rounded-lg border border-line px-2.5 py-1 text-[0.8125rem] leading-snug text-muted">
                  {t('consultations.moreHelps', { count: helps.length - HELPS_ON_CARD })}
                </li>
              )}
            </ul>
          </div>
        )}

        <div className="mt-auto pt-5">
          <div className="border-t border-line pt-4">
            {sessions.length > 0 && (
              <p className="mb-4 flex items-start gap-2 text-[0.8125rem] leading-snug text-muted">
                <span className="mt-px shrink-0">
                  <IconClock size={16} />
                </span>
                <span>
                  <span className="sr-only">{t('consultations.sessions')}: </span>
                  {sessions.join(' · ')}
                </span>
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Link href={href} className={buttonClass('secondary', 'md', 'w-full px-3')} aria-label={`${t('consultations.viewProfile')}: ${name}`}>
                {t('consultations.viewProfile')}
              </Link>
              <Link href={`${href}#book`} className={buttonClass('accent', 'md', 'group/cta w-full px-3')} aria-label={t('consultations.bookWith', { name })}>
                {t('consultations.bookCta')}
                <span aria-hidden className="cons-arrow inline-block rtl:-scale-x-100">
                  →
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <dt className="mt-0.5 shrink-0 text-primary">
        {icon}
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="leading-snug">{children}</dd>
    </div>
  );
}
