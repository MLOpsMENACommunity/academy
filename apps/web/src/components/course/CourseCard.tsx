import {
  ANALYTICS_EVENTS,
  courseAvailabilityLabels,
  courseAvailabilityText,
  courseLanguageLabels,
  courseLevelsText,
  type CourseSummaryDto,
  type Locale,
} from '@academy/shared';
import { intlLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { formatDate, formatMoney } from '@/lib/format';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Arrow, IconCalendar, IconClock, IconLanguage, IconLevel, IconUsers } from '../ui/Icons';
import { CourseArtIcon, courseArt } from './CourseArt';

/** Status line colour (AA text) and its small logo-colour marker. */
export const availabilityStyle: Record<CourseSummaryDto['availability'], { text: string; dot: string }> = {
  OPEN: { text: 'text-success', dot: 'bg-logo-green' },
  UPCOMING: { text: 'text-accent', dot: 'bg-logo-amber' },
  CLOSED: { text: 'text-muted', dot: 'bg-line-strong/50' },
};

export function priceLabel(c: Pick<CourseSummaryDto, 'type' | 'price' | 'currency'>, locale: Locale): string {
  const t = createTranslator(locale);
  if (c.type === 'FREE') return t('course.free');
  // A paid course announced before its price is set (e.g. "coming soon").
  return c.price > 0 ? formatMoney(c.price, c.currency, locale) : t('course.priceTba');
}

/** The status chip's words and the call to action for a course's state. */
function courseLook(c: CourseSummaryDto, locale: Locale): { badge: string; cta: string; dot: string } {
  const t = createTranslator(locale);
  if (c.completed) {
    return { badge: c.cohortNumber ? t('course.completedBadge', { n: c.cohortNumber }) : t('course.completed'), cta: t('catalog.detailsOnly'), dot: 'bg-logo-cyan' };
  }
  const dot = availabilityStyle[c.availability].dot;
  if (c.availability === 'OPEN') {
    return {
      badge: courseAvailabilityText(c, locale),
      cta: c.applicationDeadline && !c.selfPaced ? t('catalog.applyBy', { date: formatDate(c.applicationDeadline, locale) }) : t('catalog.details'),
      dot,
    };
  }
  if (c.availability === 'UPCOMING') return { badge: courseAvailabilityLabels.UPCOMING[locale], cta: t('catalog.notifyCta'), dot };
  return { badge: courseAvailabilityLabels.CLOSED[locale], cta: t('catalog.detailsOnly'), dot };
}

/**
 * "12 students enrolled" and "8 seats left" (or "Course full"), for the course page and cards.
 * The count only when at least one student is enrolled: an empty count ("No students enrolled
 * yet") reads as a warning to visitors, so it is never shown. Seats left only while
 * applications are open (seatsLeft is null otherwise).
 */
export function enrolmentFacts(
  c: Pick<CourseSummaryDto, 'enrolledCount' | 'seatsLeft' | 'availability' | 'completed'>,
  locale: Locale,
): { enrolled: string | null; seats: string | null } {
  const t = createTranslator(locale);
  const count = c.enrolledCount ?? null;
  const showCount = count !== null && count > 0;
  const seatsLeft = c.seatsLeft ?? null;
  return {
    enrolled: showCount ? t('catalog.enrolled', { count }) : null,
    seats: seatsLeft === null ? null : seatsLeft === 0 ? t('catalog.courseFull') : t('catalog.seatsLeft', { count: seatsLeft }),
  };
}

/**
 * "4.7 ★ (38 ratings)" and its spoken form, from the approved ratings (null until there are
 * RATING_MIN_TO_SHOW of them, so nothing to show).
 */
export function ratingFacts(rating: CourseSummaryDto['rating'] | undefined, locale: Locale): { text: string; label: string } | null {
  if (!rating) return null;
  const t = createTranslator(locale);
  const average = new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(rating.average);
  return { text: t('catalog.rating', { average, count: rating.count }), label: t('catalog.ratingLabel', { average, count: rating.count }) };
}

/**
 * A course in a list (catalog, home, "courses for you"): a coloured banner with the status,
 * the price and who teaches it, then the title, a two-line description, small fact chips and
 * the call to action. The banner shows the course's card image when Admin sets one (Course →
 * Cover image), otherwise the instructors' speaker photos blended into the course colour,
 * otherwise the course colour and its icon. The title link covers the whole card.
 */
export function CourseCard({
  course: c,
  locale,
  headingLevel = 'h2',
}: {
  course: CourseSummaryDto;
  locale: Locale;
  headingLevel?: 'h2' | 'h3';
}) {
  const t = createTranslator(locale);
  const H = headingLevel;
  const look = courseLook(c, locale);
  const { art, from, to } = courseArt(c);
  const ar = locale === 'ar';
  const people = c.cardInstructors ?? c.instructorNames.map((name) => ({ name, nameAr: null, photoUrl: null }));
  const names = people.map((p) => (ar && p.nameAr ? p.nameAr : p.name)).join(ar ? '، ' : ', ');
  const photos = people.map((p) => p.photoUrl).filter((u): u is string => !!u).slice(0, 2);
  const free = c.type === 'FREE';
  const start =
    c.startDate && !c.selfPaced && c.availability !== 'UPCOMING'
      ? c.completed && c.endDate
        ? t('course.range', { start: formatDate(c.startDate, locale), end: formatDate(c.endDate, locale) })
        : formatDate(c.startDate, locale)
      : null;
  const { enrolled, seats } = enrolmentFacts(c, locale);
  const rating = ratingFacts(c.rating, locale);
  const chips: { icon: ReactNode; text: ReactNode; key: string }[] = [];
  const add = (key: string, icon: ReactNode, text: ReactNode | null) => text && chips.push({ key, icon, text });
  add('level', <IconLevel size={15} />, courseLevelsText(c, locale));
  add('time', <IconClock size={15} />, c.selfPaced ? t('catalog.selfPaced') : c.durationWeeks ? t('catalog.weeks', { count: c.durationWeeks }) : null);
  // The language isn't decided while the course is coming soon.
  add('lang', <IconLanguage size={15} />, c.comingSoon ? null : courseLanguageLabels[c.language][locale]);
  add('start', <IconCalendar size={15} />, start);
  add('people', <IconUsers size={15} />, enrolled);
  const track = { 'data-analytics-event': ANALYTICS_EVENTS.courseCardClick, 'data-analytics-item': c.slug };

  return (
    <article className="card-lift group relative flex w-full min-w-0 flex-col overflow-hidden rounded-[1.125rem] border border-line bg-card shadow-[0_1px_2px_rgba(22,29,41,0.04)]">
      <div className={`relative flex h-[10.5rem] flex-col justify-between overflow-hidden p-4 text-white ${c.availability === 'CLOSED' && !c.completed ? 'saturate-[.55]' : ''}`} style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}>
        {c.coverImageUrl ? (
          <>
            <Image src={c.coverImageUrl} alt="" fill unoptimized sizes="(min-width: 768px) 33vw, 100vw" className="object-cover" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/25" />
          </>
        ) : (
          <>
            <div aria-hidden className="course-banner-dots absolute inset-0" />
            {photos.length > 0 ? (
              <>
                <div aria-hidden className="absolute inset-y-0 end-0 flex w-[62%] items-end justify-end">
                  {photos.map((src, i) => (
                    // eslint-disable-next-line @next/next/no-img-element -- speaker photos may be any https URL
                    <img
                      key={src}
                      src={src}
                      alt=""
                      loading="lazy"
                      className={`course-banner-photo object-cover object-top opacity-55 mix-blend-luminosity ${photos.length > 1 ? `h-[92%] max-w-[56%] ${i ? '-ms-[14%]' : ''}` : 'h-full max-w-full'}`}
                    />
                  ))}
                </div>
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent to-55%" />
              </>
            ) : (
              <CourseArtIcon art={art} size={150} strokeWidth={1.2} className="absolute -end-4 -bottom-6 opacity-25" />
            )}
          </>
        )}
        <div className="relative flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[0.8125rem] font-semibold text-ink">
            <span aria-hidden className={`size-2 rounded-full ${look.dot}`} />
            {look.badge}
          </span>
          <span className={`rounded-full px-3 py-1 text-[0.875rem] font-bold whitespace-nowrap ${free ? 'bg-white text-success' : 'bg-cta text-cta-text'}`}>{priceLabel(c, locale)}</span>
        </div>
        <div className="relative flex items-end gap-3">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl border border-white/35 bg-white/20 backdrop-blur-sm">
            <CourseArtIcon art={art} size={26} />
          </span>
          {names && (
            <span className="min-w-0 pb-0.5 text-[0.8125rem] leading-snug [text-shadow:0_1px_6px_rgba(0,0,0,.35)]">
              {t('catalog.with')}
              <span className="block truncate text-[0.9375rem] font-semibold">{names}</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 px-5 pt-4 pb-5">
        <H className="text-[1.1875rem] leading-snug">
          <Link
            href={`/${locale}/courses/${c.slug}`}
            className="after:absolute after:inset-0 after:rounded-[1.125rem] hover:text-primary focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary"
            {...track}
          >
            {ar ? c.titleAr : c.titleEn}
          </Link>
        </H>
        {(ar ? c.shortDescriptionAr : c.shortDescriptionEn) && <p className="line-clamp-2 text-[0.9375rem] leading-relaxed text-muted">{ar ? c.shortDescriptionAr : c.shortDescriptionEn}</p>}
        {chips.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {chips.map((x) => (
              <li key={x.key} className="inline-flex items-center gap-1.5 rounded-lg bg-muted-bg px-2.5 py-1 text-[0.8125rem] text-body">
                <span className="text-primary">{x.icon}</span>
                {x.text}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line-soft pt-3.5">
          <span className="min-w-0 text-[0.8125rem] text-muted">
            {!names ? t('catalog.instructorsSoon') : seats ? seats : rating ? (
              <>
                <span aria-hidden>{rating.text}</span>
                <span className="sr-only">{rating.label}</span>
              </>
            ) : null}
          </span>
          <span aria-hidden className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-primary group-hover:text-primary-hover group-hover:underline">
            {look.cta} <Arrow />
          </span>
        </div>
      </div>
    </article>
  );
}
