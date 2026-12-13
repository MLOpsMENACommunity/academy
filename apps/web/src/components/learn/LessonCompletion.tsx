'use client';

import { WATCH_REQUIRED_RATIO, type LearnSessionDto } from '@academy/shared';
import { IconCheck } from '@/components/ui/Icons';
import { useI18n } from '@/i18n/client';

/**
 * A self-paced lesson's status. It completes by itself once 95% of the video has really been
 * played (skipping ahead doesn't count); there is no "Mark as complete" any more. Lessons marked
 * before keep their tick.
 */
export function LessonCompletion({ completion, watch }: { completion: LearnSessionDto['lessonCompletion']; watch: LearnSessionDto['watch'] }) {
  const { t } = useI18n();
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-line p-4 sm:p-5">
      {completion ? (
        <p role="status" className="flex items-center gap-2.5 font-medium text-success">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-logo-green text-white">
            <IconCheck size={12} strokeWidth={3.2} />
          </span>
          {t(completion === 'WATCHED' ? 'learn.lessonWatched' : 'learn.lessonMarked')}
        </p>
      ) : (
        <>
          <p className="text-[0.9375rem] font-medium text-fg">{t('learn.watchedPercent', { percent: watch?.percent ?? 0 })}</p>
          <div className="h-2 overflow-hidden rounded-full bg-muted-bg" aria-hidden>
            <div className="h-full rounded-full bg-primary" style={{ width: `${watch?.percent ?? 0}%` }} />
          </div>
          <p className="text-sm text-muted">{t('learn.lessonHint', { percent: Math.round(WATCH_REQUIRED_RATIO * 100) })}</p>
        </>
      )}
    </section>
  );
}
