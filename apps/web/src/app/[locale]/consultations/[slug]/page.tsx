import { profileLines, type ConsultantDetailDto } from '@academy/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { BookingPanel } from '@/components/consultations/BookingPanel';
import { ExpertAvatar, expertName } from '@/components/consultations/shared';
import { ProfileCover, SkillChips } from '@/components/profile-page/ProfileParts';
import { buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { IconBriefcase, IconCheck, IconClock, IconGraduation, IconLinkedIn } from '@/components/ui/Icons';
import { isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { alternates, notFoundMetadata } from '@/lib/seo';
import { pick } from '@/lib/sessions';
import { serverGet } from '@/lib/server-api';

type Props = { params: Promise<{ locale: string; slug: string }> };

export const revalidate = 60;
export const dynamicParams = true;

async function load(slug: string): Promise<ConsultantDetailDto | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  return serverGet<ConsultantDetailDto>(`/consultations/experts/${slug}`);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const e = await load(slug);
  if (!e) return notFoundMetadata(locale);
  const t = createTranslator(locale);
  const name = expertName(e, locale);
  return { title: t('consultations.expert.metaTitle', { name }), description: pick(locale, e.titleEn, e.titleAr), alternates: alternates(locale, `/consultations/${e.slug}`) };
}

/** One expert: who they are, what they can help with, and the booking journey (session, time, price, pay). */
export default async function ExpertPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const e = await load(slug);
  if (!e) notFound();
  // A former address (the speaker's slug changed): go to the current one.
  if (e.slug !== slug) permanentRedirect(`/${locale}/consultations/${e.slug}`);
  const t = createTranslator(locale);
  const name = expertName(e, locale);
  const bio = pick(locale, e.bioEn, e.bioAr);
  const helps = profileLines(pick(locale, e.helpsWithEn, e.helpsWithAr));
  const experience = profileLines(pick(locale, e.experienceEn, e.experienceAr));
  const education = profileLines(pick(locale, e.educationEn, e.educationAr));

  const sessions = e.offerings.map((o) => ({ id: o.id, name: pick(locale, o.nameEn, o.nameAr), min: o.durationMin }));

  return (
    <>
      <section className="relative border-b border-line bg-muted-bg">
        <ProfileCover>
          <Container className="relative pt-4">
            <Link href={`/${locale}/consultations`} className="text-[0.9375rem] font-medium text-fg/80 hover:text-fg">
              {t('consultations.expert.back')}
            </Link>
          </Container>
        </ProfileCover>
        <Container className="relative pb-8">
          <div className="-mt-14 flex flex-col items-center gap-5 text-center sm:-mt-16 sm:flex-row sm:items-end sm:text-start">
            <span className="badge-pop rounded-full">
              <ExpertAvatar name={name} photoUrl={e.photoUrl} size="hero" />
            </span>
            <div className="min-w-0 flex-1 sm:pb-1">
              <h1 className="text-[1.75rem] sm:text-[2.25rem]">
                {name.split(' ').map((w, i) => (
                  <span key={i} className="anim-word" style={{ '--i': i } as CSSProperties}>
                    {i > 0 && '\u00a0'}
                    {w}
                  </span>
                ))}
              </h1>
              <p className="mt-1 text-[1.0625rem] text-muted">{pick(locale, e.titleEn, e.titleAr)}</p>
              {sessions.length > 0 && (
                <ul aria-label={t('consultations.sessions')} className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                  {sessions.map((o) => (
                    <li key={o.id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1 text-[0.8125rem] text-body">
                      <IconClock size={14} />
                      {o.name} · {t('consultations.minutes', { min: o.min })}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex gap-2 sm:pb-1">
              {e.linkedinUrl && (
                <a href={e.linkedinUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'md')}>
                  <IconLinkedIn size={18} />
                  {t('consultations.expert.linkedin')}
                </a>
              )}
              <a href="#book" className={buttonClass('accent', 'md', 'cta-pulse lg:hidden')}>
                {t('consultations.bookCta')}
              </a>
            </div>
          </div>
        </Container>
      </section>

      <Container className="py-8 sm:py-12">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
          <div className="flex min-w-0 flex-col gap-8">
            {helps.length > 0 && (
              <section aria-labelledby="helps" style={{ '--i': 0 } as CSSProperties} className="cons-card-in rounded-2xl border border-primary/25 bg-primary-soft/50 p-5 sm:p-6">
                <h2 id="helps" className="text-[1.25rem]">
                  {t('consultations.helpsWith')}
                </h2>
                <ul className="mt-4 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                  {helps.map((h) => (
                    <li key={h} className="flex gap-2.5 text-[0.9375rem] text-body">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary text-white">
                        <IconCheck size={13} strokeWidth={2.6} />
                      </span>
                      <span className="leading-snug">{h}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {e.skills.length > 0 && (
              <section aria-labelledby="skills" style={{ '--i': 1 } as CSSProperties} className="cons-card-in">
                <h2 id="skills" className="text-[1.25rem]">
                  {t('profilePage.skills')}
                </h2>
                <div className="mt-4">
                  <SkillChips skills={e.skills} label={t('profilePage.skills')} />
                </div>
              </section>
            )}

            {experience.length > 0 && (
              <section aria-labelledby="experience" style={{ '--i': 2 } as CSSProperties} className="cons-card-in">
                <h2 id="experience" className="flex items-center gap-2 text-[1.25rem]">
                  <span className="text-primary">
                    <IconBriefcase size={20} />
                  </span>
                  {t('consultations.experience')}
                </h2>
                <ol className="mt-4 flex flex-col border-s-2 border-line ps-5">
                  {experience.map((x, i) => (
                    <li key={x} className="relative pb-4 last:pb-0">
                      <span aria-hidden className={`absolute -start-[1.6rem] top-1.5 size-3 rounded-full ring-4 ring-page ${i === 0 ? 'bg-primary' : 'bg-line-strong'}`} />
                      <p className={`leading-snug ${i === 0 ? 'font-medium text-fg' : 'text-body'}`}>{x}</p>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {education.length > 0 && (
              <section aria-labelledby="education" style={{ '--i': 3 } as CSSProperties} className="cons-card-in">
                <h2 id="education" className="flex items-center gap-2 text-[1.25rem]">
                  <span className="text-primary">
                    <IconGraduation size={20} />
                  </span>
                  {t('consultations.education')}
                </h2>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {education.map((x) => (
                    <li key={x} className="rounded-xl border border-line bg-card p-4 text-[0.9375rem] leading-snug text-body">
                      {x}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {bio && (
              <section aria-labelledby="about">
                <h2 id="about" className="text-[1.25rem]">
                  {t('consultations.expert.about')}
                </h2>
                <p className="mt-3 leading-relaxed whitespace-pre-line text-body">{bio}</p>
              </section>
            )}
            <p className="text-[0.9375rem] leading-relaxed text-muted">{t('consultations.expert.policy')}</p>
          </div>
          <BookingPanel expert={e} />
        </div>
      </Container>
    </>
  );
}
