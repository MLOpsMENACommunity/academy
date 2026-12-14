import type { CourseSummaryDto } from '@academy/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MyRoadmapView, type RoadmapCourseCard } from '@/components/placement/MyRoadmapView';
import { Container } from '@/components/ui/Container';
import { isLocale } from '@/i18n/config';
import { createTranslator } from '@/i18n/translator';
import { phaseLinks } from '@/lib/my-roadmap-links';
import { serverGetOr } from '@/lib/server-api';

export const metadata: Metadata = { robots: { index: false } };
export const revalidate = 300;

/**
 * My roadmap. The shell carries only public data (roadmap phases and course facts, the same for
 * everyone); the student's own placement results load in the browser.
 */
export default async function MyRoadmapPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = createTranslator(locale);
  const courses = await serverGetOr<CourseSummaryDto[]>('/courses', [], 300);
  // Past cohorts (kept public for their recordings) can't be joined: never recommended.
  const cards: RoadmapCourseCard[] = courses.filter((c) => !c.completed).map((c) => ({
    slug: c.slug,
    title: locale === 'ar' ? c.titleAr || c.titleEn : c.titleEn,
    levels: c.levels ?? [],
    topics: c.topics ?? [],
    availability: c.availability,
    selfPaced: c.selfPaced,
  }));
  return (
    <>
      <section className="border-b border-line bg-muted-bg">
        <Container className="py-10 sm:py-14">
          <h1 className="text-[2rem] sm:text-[2.5rem]">{t('myRoadmap.title')}</h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted">{t('myRoadmap.intro')}</p>
        </Container>
      </section>
      <Container className="py-10 sm:py-14">
        <MyRoadmapView courses={cards} phases={phaseLinks(locale, t)} />
      </Container>
    </>
  );
}
