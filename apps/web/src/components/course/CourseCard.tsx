import {
  ANALYTICS_EVENTS,
  courseAvailabilityLabels,
  courseAvailabilityText,
  courseLanguageLabels,
  courseLevelsText,
  type CardInstructorDto,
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

/** Who teaches a course, for its banner and instructor row (older API responses have names only). */
function cardPeople(c: CourseSummaryDto): CardInstructorDto[] {
  return c.cardInstructors ?? c.instructorNames.map((name) => ({ name, nameAr: null, photoUrl: null, slug: null }));
}

/**
 * The course's thumbnail: the status and the price on top. It shows the course's cover image
 * when Admin sets one (Course → Cover image), otherwise the instructors' speaker photos blended
 * into the course colour, otherwise the course colour and its icon.
 * - card (catalog, home): the student count at the bottom; who teaches it goes under the thumbnail.
 * - hero (course page header): larger, with "With <instructors>" on the start side and the
 *   photos kept to the end side, so the words never sit on anyone's face.
 */
export function CourseBanner({ course: c, locale, size = 'card' }: { course: CourseSummaryDto; locale: Locale; size?: 'card' | 'hero' }) {
  const t = createTranslator(locale);
  const look = courseLook(c, locale);
  const { art, from, to } = courseArt(c);
  const ar = locale === 'ar';
  const hero = size === 'hero';
  const people = cardPeople(c);
  const names = people.map((p) => (ar && p.nameAr ? p.nameAr : p.name)).join(ar ? '، ' : ', ');
  const photos = people.map((p) => p.photoUrl).filter((u): u is string => !!u).slice(0, 4);
  const free = c.type === 'FREE';
  const { enrolled } = enrolmentFacts(c, locale);
  const many = photos.length > 1;
  // Card: one photo on the end side, several share the whole thumbnail. Hero: always the end side.
  const photoBox = hero
    ? `w-[56%] pt-5 ${many ? 'gap-3 pe-4' : 'justify-end'}`
    : many
      ? 'start-0 gap-3 px-3'
      : 'w-[62%] justify-end';
  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden text-white ${hero ? 'aspect-[16/10] rounded-[1.25rem] p-5 shadow-[0_12px_40px_-14px_rgba(22,29,41,0.4)] sm:aspect-[2/1] sm:p-7' : 'h-[10.5rem] p-4'} ${c.availability === 'CLOSED' && !c.completed ? 'saturate-[.55]' : ''}`}
      style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      {c.coverImageUrl ? (
        <>
          <Image src={c.coverImageUrl} alt="" fill unoptimized priority={hero} sizes={hero ? '(min-width: 1024px) 45vw, 100vw' : '(min-width: 768px) 33vw, 100vw'} className="object-cover" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/25" />
        </>
      ) : (
        <>
          {photos.length > 0 ? (
            <>
              <div aria-hidden className={`absolute inset-y-0 end-0 flex items-end ${photoBox}`}>
                {photos.map((src) => (
                  // eslint-disable-next-line @next/next/no-img-element -- speaker photos may be any https URL
                  <img
                    key={src}
                    src={src}
                    alt=""
                    loading={hero ? 'eager' : 'lazy'}
                    className={`object-cover object-top opacity-55 mix-blend-luminosity ${many ? 'course-banner-photos h-full min-w-0 flex-1 rounded-t-xl' : 'course-banner-photo h-full max-w-full'}`}
                  />
                ))}
              </div>
              <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top,rgb(0_0_0/0.45),transparent_60%),linear-gradient(to_bottom,rgb(0_0_0/0.2),transparent_35%)]" />
            </>
          ) : (
            <CourseArtIcon art={art} size={hero ? 260 : 150} strokeWidth={1.2} className={`absolute opacity-25 ${hero ? '-end-6 -bottom-10' : '-end-4 -bottom-6'}`} />
          )}
        </>
      )}
      <div className="relative flex items-center justify-between gap-2">
        <span className={`inline-flex items-center rounded-full bg-white/95 font-semibold text-ink ${hero ? 'gap-2 px-3.5 py-1.5 text-[0.9375rem] sm:px-4 sm:py-2 sm:text-base' : 'gap-1.5 px-2.5 py-1 text-[0.8125rem]'}`}>
          <span aria-hidden className={`rounded-full ${hero ? 'size-2.5' : 'size-2'} ${look.dot}`} />
          {look.badge}
        </span>
        <span className={`rounded-full font-bold whitespace-nowrap ${hero ? 'px-4 py-1.5 text-[0.9375rem] sm:py-2 sm:text-base' : 'px-3 py-1 text-[0.875rem]'} ${free ? 'bg-white text-success' : 'bg-cta text-cta-text'}`}>
          {priceLabel(c, locale)}
        </span>
      </div>
      {hero
        ? names && (
            <p className="relative max-w-[44%] min-w-0 text-[0.9375rem] leading-snug [text-shadow:0_1px_6px_rgba(0,0,0,.35)] sm:text-lg">
              {t('catalog.with')}
              <span className="line-clamp-3 block text-lg font-semibold sm:text-[1.625rem] sm:leading-tight">{names}</span>
            </p>
          )
        : enrolled && (
            <div className="relative flex justify-end">
              <span data-testid="card-enrolled" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[0.8125rem] font-semibold whitespace-nowrap text-ink">
                <IconUsers size={15} />
                <span aria-hidden>{t('catalog.students', { count: c.enrolledCount ?? 0 })}</span>
                <span className="sr-only">{enrolled}</span>
              </span>
            </div>
          )}
    </div>
  );
}

/**
 * Who teaches a course: each instructor's round photo (or initial) and name. Instructors with
 * a public speaker profile are links to it (who they are and their courses); the links sit
 * above a card's whole-card link.
 */
export function CourseInstructors({ people, locale, className = '' }: { people: CardInstructorDto[]; locale: Locale; className?: string }) {
  const ar = locale === 'ar';
  return (
    <p className={`relative z-10 flex flex-wrap items-center gap-x-4 gap-y-0 ${className}`}>
      {people.map((p) => {
        const name = ar && p.nameAr ? p.nameAr : p.name;
        const face = p.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- speaker photos may be any https URL
          <img src={p.photoUrl} alt="" loading="lazy" className="size-8 shrink-0 rounded-full object-cover ring-2 ring-card" />
        ) : (
          <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-logo-cyan-soft text-sm font-semibold text-primary">
            {name.replace(/\[.*?\]\s*/, '').charAt(0)}
          </span>
        );
        const body = (
          <>
            {face}
            <span className="min-w-0 truncate">{name}</span>
          </>
        );
        return p.slug ? (
          <Link key={p.name} href={`/${locale}/speakers/${p.slug}`} className="inline-flex min-h-11 max-w-full items-center gap-2 text-[0.875rem] font-medium text-fg hover:text-primary hover:underline">
            {body}
          </Link>
        ) : (
          <span key={p.name} className="inline-flex min-h-11 max-w-full items-center gap-2 text-[0.875rem] font-medium text-fg">
            {body}
          </span>
        );
      })}
    </p>
  );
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
  const ar = locale === 'ar';
  const people = cardPeople(c);
  const names = people.map((p) => (ar && p.nameAr ? p.nameAr : p.name)).join(ar ? '، ' : ', ');
  const start =
    c.startDate && !c.selfPaced && c.availability !== 'UPCOMING'
      ? c.completed && c.endDate
        ? t('course.range', { start: formatDate(c.startDate, locale), end: formatDate(c.endDate, locale) })
        : formatDate(c.startDate, locale)
      : null;
  const { seats } = enrolmentFacts(c, locale);
  const rating = ratingFacts(c.rating, locale);
  const chips: { icon: ReactNode; text: ReactNode; key: string }[] = [];
  const add = (key: string, icon: ReactNode, text: ReactNode | null) => text && chips.push({ key, icon, text });
  add('level', <IconLevel size={15} />, courseLevelsText(c, locale));
  add('time', <IconClock size={15} />, c.selfPaced ? t('catalog.selfPaced') : c.durationWeeks ? t('catalog.weeks', { count: c.durationWeeks }) : null);
  // The language isn't decided while the course is coming soon.
  add('lang', <IconLanguage size={15} />, c.comingSoon ? null : courseLanguageLabels[c.language][locale]);
  add('start', <IconCalendar size={15} />, start);
  // The student count sits on the banner; the facts row keeps seats left (or "Course full").
  add('people', <IconUsers size={15} />, seats);
  const track = { 'data-analytics-event': ANALYTICS_EVENTS.courseCardClick, 'data-analytics-item': c.slug };

  return (
    <article className="card-lift group relative flex w-full min-w-0 flex-col overflow-hidden rounded-[1.125rem] border border-line bg-card shadow-[0_1px_2px_rgba(22,29,41,0.04)]">
      <CourseBanner course={c} locale={locale} />

      <div className="flex flex-1 flex-col gap-3 px-5 pt-4 pb-5">
        {people.length > 0 && <CourseInstructors people={people} locale={locale} />}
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
          // Plain text, not a list: the catalog counts its cards as `main ul > li`.
          <p className="flex flex-wrap gap-x-4 gap-y-1.5 text-[0.8125rem] text-muted">
            {chips.map((x) => (
              <span key={x.key} className="inline-flex items-center gap-1.5">
                {x.icon}
                {x.text}
              </span>
            ))}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line-soft pt-3.5">
          <span className="min-w-0 text-[0.8125rem] text-muted">
            {!names ? t('catalog.instructorsSoon') : rating ? (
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
