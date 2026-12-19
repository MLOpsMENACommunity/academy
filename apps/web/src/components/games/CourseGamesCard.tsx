'use client';

import { GAME_MIN_QUESTIONS } from '@academy/shared';
import Link from 'next/link';
import { useI18n } from '@/i18n/client';

/** Learn page: the way into the course's quiz games. Shown once the course has enough game questions. */
export function CourseGamesCard({
  courseSlug,
  questions,
}: {
  courseSlug: string;
  questions: number;
}) {
  const { locale, t } = useI18n();
  if (questions < GAME_MIN_QUESTIONS) return null;
  return (
    <section
      aria-labelledby="course-games"
      className="rounded-card bg-gradient-to-br from-[#46178f] to-[#1368ce] p-5 text-white shadow-sm"
    >
      <h2 id="course-games" className="text-lg text-white">
        🎮 {t('games.title')}
      </h2>
      <p className="mt-1 text-sm text-white/90">{t('games.cardText')}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href={`/${locale}/learn/${courseSlug}/games`}
          className="inline-flex min-h-11 items-center rounded-lg bg-white px-4 text-sm font-semibold text-[#46178f] hover:bg-white/90"
        >
          {t('games.cardPlay')}
        </Link>
        <Link
          href={`/${locale}/play`}
          className="inline-flex min-h-11 items-center rounded-lg bg-white/15 px-4 text-sm font-semibold text-white hover:bg-white/25"
        >
          {t('games.cardJoin')}
        </Link>
      </div>
    </section>
  );
}
