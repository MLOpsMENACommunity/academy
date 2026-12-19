'use client';

import { profileLines, type ConsultantCardDto } from '@academy/shared';
import Link from 'next/link';
import { useState } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { pick } from '@/lib/sessions';
import { ExpertAvatar, expertName } from './shared';

/** Experts shown before "See more": two rows of three. */
const FIRST = 6;

/**
 * The consultations page's experts, in the admins' order: one card each with who they are, what
 * they can help with and the sessions they offer (no prices: those come once a day is picked).
 */
export function ExpertGrid({ experts }: { experts: ConsultantCardDto[] }) {
  const { locale, t } = useI18n();
  const [all, setAll] = useState(false);
  const shown = all ? experts : experts.slice(0, FIRST);

  return (
    <>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((e, i) => {
          const name = expertName(e, locale);
          const helps = profileLines(pick(locale, e.helpsWithEn, e.helpsWithAr)).slice(0, 4);
          const experience = profileLines(pick(locale, e.experienceEn, e.experienceAr)).slice(0, 3);
          const education = profileLines(pick(locale, e.educationEn, e.educationAr)).slice(0, 2);
          const bio = pick(locale, e.bioEn, e.bioAr);
          const href = `/${locale}/consultations/${e.slug}`;
          return (
            <li key={e.slug} className="flex flex-col gap-4 rounded-card border border-line bg-card p-5 transition-colors hover:border-primary sm:min-h-[30rem]">
              <div className="flex items-center gap-4">
                <ExpertAvatar name={name} photoUrl={e.photoUrl} index={i} />
                <div className="min-w-0">
                  <h2 className="text-[1.125rem] leading-snug font-semibold text-fg">
                    <Link href={href} className="hover:text-primary hover:underline">
                      {name}
                    </Link>
                  </h2>
                  <p className="line-clamp-2 text-[0.875rem] leading-snug text-muted">{pick(locale, e.titleEn, e.titleAr)}</p>
                </div>
              </div>
              {experience.length > 0 || education.length > 0 ? (
                <div className="flex flex-col gap-3">
                  <ProfileList title={t('consultations.experience')} icon="💼" items={experience} />
                  <ProfileList title={t('consultations.education')} icon="🎓" items={education} />
                </div>
              ) : (
                bio && <p className="line-clamp-4 text-[0.9375rem] leading-relaxed text-body">{bio}</p>
              )}
              <ProfileList title={t('consultations.helpsWith')} icon="✓" items={helps} accent />
              {e.offerings.length > 0 && (
                <ul aria-label={t('consultations.sessions')} className="flex flex-wrap gap-2">
                  {e.offerings.map((o) => (
                    <li key={o.id} className="rounded-full bg-primary-soft px-3 py-1 text-[0.8125rem] font-medium text-primary">
                      {pick(locale, o.nameEn, o.nameAr)}
                    </li>
                  ))}
                </ul>
              )}
              <Link href={href} className={buttonClass('accent', 'md', 'mt-auto w-full')} aria-label={t('consultations.bookWith', { name })}>
                {t('consultations.bookCta')}
              </Link>
            </li>
          );
        })}
      </ul>
      {experts.length > FIRST && (
        <div className="mt-8 flex justify-center">
          <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className={buttonClass('secondary', 'md')}>
            {all ? t('consultations.seeLess') : t('consultations.seeMore', { count: experts.length - FIRST })}
          </button>
        </div>
      )}
    </>
  );
}

/** A titled list from an expert's profile (experience, education, what they help with). */
export function ProfileList({ title, icon, items, accent = false }: { title: string; icon: string; items: string[]; accent?: boolean }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="text-[0.8125rem] font-semibold tracking-wide text-muted uppercase">{title}</p>
      <ul className="mt-1.5 flex flex-col gap-1 text-[0.9375rem] text-body">
        {items.map((h) => (
          <li key={h} className="flex gap-2">
            <span aria-hidden className={`w-4 shrink-0 text-center text-[0.8125rem] leading-6 ${accent ? 'font-bold text-primary' : ''}`}>
              {icon}
            </span>
            <span className="leading-snug">{h}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
