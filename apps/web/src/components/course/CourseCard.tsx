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
import { CatalogCard, type CardBar, type CardTone } from '../catalog/CatalogCard';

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

/** Bar colour, chip and call to action for a course's state: green = open, amber = soon, cyan = recordings of a finished cohort. */
function courseLook(c: CourseSummaryDto, locale: Locale): { bar: CardBar; tone: CardTone; badge: string; cta: string } {
  const t = createTranslator(locale);
  if (c.completed) {
    return { bar: 'cyan', tone: 'neutral', badge: c.cohortNumber ? t('course.completedBadge', { n: c.cohortNumber }) : t('course.completed'), cta: t('catalog.detailsOnly') };
  }
  if (c.availability === 'OPEN') {
    return {
      bar: 'green',
      tone: 'success',
      badge: courseAvailabilityText(c, locale),
      cta: c.applicationDeadline && !c.selfPaced ? t('catalog.applyBy', { date: formatDate(c.applicationDeadline, locale) }) : t('catalog.details'),
    };
  }
  if (c.availability === 'UPCOMING') return { bar: 'amber', tone: 'accent', badge: courseAvailabilityLabels.UPCOMING[locale], cta: t('catalog.notifyCta') };
  return { bar: 'none', tone: 'neutral', badge: courseAvailabilityLabels.CLOSED[locale], cta: t('catalog.detailsOnly') };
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

export function CourseCard({
  course: c,
  locale,
  headingLevel = 'h2',
  priceTag = false,
}: {
  course: CourseSummaryDto;
  locale: Locale;
  headingLevel?: 'h2' | 'h3';
  /** Show the price as a large tag at the top of the card (instead of in the details line). */
  priceTag?: boolean;
}) {
  const t = createTranslator(locale);
  const look = courseLook(c, locale);
  const when = c.startDate && !c.selfPaced
    ? c.completed
      ? c.endDate
        ? t('course.range', { start: formatDate(c.startDate, locale), end: formatDate(c.endDate, locale) })
        : formatDate(c.startDate, locale)
      : t('catalog.starts', { date: formatDate(c.startDate, locale) })
    : null;
  const { enrolled, seats } = enrolmentFacts(c, locale);
  const rating = ratingFacts(c.rating, locale);
  const meta = [
    // A self-paced course has no weeks: "Self-paced" instead.
    [courseLevelsText(c, locale), c.selfPaced ? t('catalog.selfPaced') : c.durationWeeks ? t('catalog.weeks', { count: c.durationWeeks }) : null].filter(Boolean).join(' · '),
    // The language isn't decided while the course is coming soon.
    [c.comingSoon ? null : courseLanguageLabels[c.language][locale], priceTag ? null : priceLabel(c, locale)].filter(Boolean).join(' · '),
    c.instructorNames.length ? t('catalog.taughtBy', { names: c.instructorNames.join(locale === 'ar' ? '، ' : ', ') }) : null,
    when,
    [enrolled, seats].filter(Boolean).join(' · '),
    rating && (
      <>
        <span aria-hidden>{rating.text}</span>
        <span className="sr-only">{rating.label}</span>
      </>
    ),
  ].filter(Boolean);

  return (
    <CatalogCard
      href={`/${locale}/courses/${c.slug}`}
      analytics={{ event: ANALYTICS_EVENTS.courseCardClick, item: c.slug }}
      title={locale === 'ar' ? c.titleAr : c.titleEn}
      headingLevel={headingLevel}
      bar={look.bar}
      badge={{ tone: look.tone, label: look.badge }}
      description={locale === 'ar' ? c.shortDescriptionAr : c.shortDescriptionEn}
      meta={meta}
      cta={look.cta}
      tag={
        priceTag ? (
          <span className="inline-block rounded-full bg-cta px-3.5 py-1 text-[0.9375rem] font-bold whitespace-nowrap text-cta-text shadow-sm">{priceLabel(c, locale)}</span>
        ) : undefined
      }
    />
  );
}
