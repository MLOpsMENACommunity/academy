'use client';

import { WATCH_REQUIRED_RATIO, type LearnSessionDto } from '@academy/shared';
import { IconCheck } from '@/components/ui/Icons';
import { useI18n } from '@/i18n/client';

/**
 * A self-paced lesson's status. It completes by itself once 95% of the video has really been
 * played (skipping ahead doesn't count) and its video questions are answered; there is no "Mark as
 * complete" any more. Lessons marked
 * before keep their tick.
 */
export function LessonCompletion({
  completion,
  watch,
  checkpoints = [],
}: {
  completion: LearnSessionDto['lessonCompletion'];
  watch: LearnSessionDto['watch'];
  checkpoints?: LearnSessionDto['checkpoints'];
}) {
  const { t } = useI18n();
  const answered = checkpoints.filter((c) => c.answered).length;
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
          {checkpoints.length > 0 && (
            <p className="text-[0.9375rem] font-medium text-fg">{t('learn.checkpoint.answered', { answered, total: checkpoints.length })}</p>
          )}
          <p className="text-sm text-muted">
            {t(checkpoints.length ? 'learn.lessonHintQuestions' : 'learn.lessonHint', { percent: Math.round(WATCH_REQUIRED_RATIO * 100) })}
          </p>
        </>
      )}
    </section>
  );
}
