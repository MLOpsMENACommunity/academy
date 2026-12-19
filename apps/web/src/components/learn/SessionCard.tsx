'use client';

import { googleCalendarLink, resumeStart, stoppedAtFromResume, type AssessmentSummaryDto, type CheckpointAnswerDto, type IntegrityKind, type LearnCourseDto, type LessonPositionInput, type LearnSessionDto } from '@academy/shared';
import { useCallback, useRef, useState } from 'react';
import { LocalTime } from '@/components/course/LocalTime';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api, apiKeepalive } from '@/lib/api';
import { downloadViaApi } from '@/lib/download';
import { errorMessage } from '@/lib/errors';
import { formatBytes } from '@/lib/format';
import { AssessmentList } from './AssessmentList';
import { DriveNote } from './DriveNote';
import { FeedbackForm } from './FeedbackForm';
import { LessonCompletion } from './LessonCompletion';
import { LessonPlayer } from './LessonPlayer';
import { ReadingLesson } from './ReadingLesson';
import type { SavePosition } from './position-tracker';
import { TextWithTime } from './VideoTime';
import { YouTubeFacade } from './YouTubeFacade';

const rowLink = 'flex min-h-14 items-center justify-between gap-4 px-5 py-3.5 hover:bg-hover-bg';

/**
 * One session in the course player: the recording (or the live link), then the
 * title, "Mark as done", materials, the session's assessments, what it covers and the feedback form.
 */
export function SessionCard({
  course,
  session: s,
  total,
  assessments = [],
  onLessonChange,
  savedPositions,
}: {
  course: LearnCourseDto;
  session: LearnSessionDto;
  /** Number of sessions in the course ("Session 2 of 6"). */
  total?: number;
  /** Published assessments attached to this session. */
  assessments?: AssessmentSummaryDto[];
  /** Self-paced courses: a lesson was completed or undone, so progress and the certificate may have changed. */
  onLessonChange?: () => void;
  /**
   * Positions saved since the learn page opened, by session id: coming back to a lesson without
   * reloading resumes where they just were, not where the page load said.
   */
  savedPositions?: Map<string, LessonPositionInput>;
}) {
  const { locale, t } = useI18n();
  const [actionError, setActionError] = useState<string | null>(null);
  const title = locale === 'ar' ? s.titleAr : s.titleEn;
  const desc = locale === 'ar' ? s.descriptionAr : s.descriptionEn;
  const courseTitle = locale === 'ar' ? course.titleAr : course.titleEn;
  const pageUrl = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';

  const hasMaterials = s.materials.length > 0 || s.files.length > 0 || Boolean(s.assignmentUrl);
  // A self-paced lesson's video: hosted by the academy (paid courses) or on YouTube.
  const hostedVideoUrl = course.selfPaced ? s.hostedVideoUrl : null;
  const lessonVideoId = course.selfPaced ? (hostedVideoUrl ? `hosted-${s.id}` : (s.recording?.youtubeId ?? null)) : null;

  // Where the video starts: read once per opening of the lesson, so a refresh of the course
  // while it plays never moves the player.
  const [start] = useState(() => {
    const local = savedPositions?.get(s.id);
    return local ? resumeStart(local.positionSec, local.durationSec, course.selfPaced && Boolean(s.lessonCompletion)) : (s.resumeAt ?? 0);
  });
  const stoppedAt = start > 0 ? (savedPositions?.get(s.id)?.positionSec ?? stoppedAtFromResume(start)) : 0;
  const positionPath = `/learn/${course.slug}/sessions/${s.id}/position`;
  // Admins previewing a course aren't enrolled: nothing to save. A failed save is silent (the next one retries).
  // When the video reaches its end the server may have just completed the lesson (95% watched):
  // reload the course once the save that carried the last stretch is in.
  const reloadAfterSave = useRef(false);
  const savePosition = useCallback<SavePosition>(
    (body, { keepalive }) => {
      savedPositions?.set(s.id, body);
      if (keepalive) apiKeepalive(positionPath, 'PUT', body);
      else
        api(positionPath, { method: 'PUT', json: body })
          .then(() => {
            if (!reloadAfterSave.current) return;
            reloadAfterSave.current = false;
            onLessonChange?.();
          })
          .catch(() => undefined);
    },
    [s.id, positionPath, savedPositions, onLessonChange],
  );
  const onPosition = course.canTrackProgress ? savePosition : undefined;
  // A right answer can complete the lesson, and the counts under the video change: reload the course.
  const answerCheckpoint = useCallback(
    async (id: string, option: number) => {
      const r = await api<CheckpointAnswerDto>(`/learn/${course.slug}/checkpoints/${id}/answer`, { method: 'POST', json: { option } });
      if (r.correct) onLessonChange?.();
      return r;
    },
    [course.slug, onLessonChange],
  );
  // A possible-cheating signal for the course team; keepalive, since it is often sent as the page hides.
  const reportIntegrity = useCallback(
    (kind: IntegrityKind) => apiKeepalive(`/learn/${course.slug}/integrity`, 'POST', { kind, sessionId: s.id }),
    [course.slug, s.id],
  );
  const resumeNote = stoppedAt > 0 && (
    <p className="text-sm text-muted">
      <TextWithTime k="learn.stoppedAt" sec={stoppedAt} />
    </p>
  );

  const onVideoEnded = () => {
    if (!course.canTrackProgress || s.lessonCompletion) return;
    reloadAfterSave.current = true;
  };
  return (
    <article id={`session-${s.order}`} className="flex scroll-mt-6 flex-col gap-6" aria-labelledby={`session-${s.id}-title`}>
      {lessonVideoId && (
        <div className="flex flex-col gap-2">
          <LessonPlayer
            id={lessonVideoId}
            videoUrl={hostedVideoUrl}
            title={title}
            start={start}
            onEnded={onVideoEnded}
            onPosition={onPosition}
            guard={course.canTrackProgress && !s.lessonCompletion ? { maxReachedSec: s.watch?.maxReachedSec ?? 0 } : null}
            checkpoints={s.checkpoints}
            answerCheckpoint={course.canTrackProgress ? answerCheckpoint : undefined}
            reportIntegrity={course.canTrackProgress && course.selfPaced ? reportIntegrity : undefined}
            clip={s.clip}
          />
          {resumeNote}
        </div>
      )}
      {!lessonVideoId && !s.reading && s.phase === 'ended' &&
        (!s.recording ? (
          <div className="grid aspect-video place-items-center rounded-xl bg-muted-bg p-6 text-center text-muted">{t('learn.noRecording')}</div>
        ) : s.recording.kind === 'youtube' && s.recording.youtubeId ? (
          <div className="flex flex-col gap-2">
            <YouTubeFacade id={s.recording.youtubeId} title={title} start={start} onPosition={onPosition} />
            {resumeNote}
            <a href={s.recording.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center self-start text-sm text-primary underline">
              {t('learn.watchOnYoutube')}
            </a>
          </div>
        ) : s.recording.kind === 'drive' ? (
          <div className="flex flex-col items-start gap-3 rounded-xl bg-muted-bg p-6">
            <a href={s.recording.url} target="_blank" rel="noopener noreferrer" className={buttonClass('primary', 'md')}>
              {t('learn.openDrive')}
            </a>
            <DriveNote course={course} />
          </div>
        ) : (
          <div className="rounded-xl bg-muted-bg p-6">
            <a href={s.recording.url} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'md')}>
              {t('learn.recording')}
            </a>
          </div>
        ))}

      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            {course.selfPaced && total ? t(s.reading ? 'learn.readingOf' : 'learn.lessonOf', { n: s.order, total }) : total ? t('learn.sessionOf', { n: s.order, total }) : t('learn.session', { n: s.order })}
            {course.selfPaced ? (
              <>
                {s.reading && <Badge tone="info">{t('learn.readingLesson')}</Badge>}
                {s.optional && <Badge tone="neutral">{t('learn.optionalLesson')}</Badge>}
              </>
            ) : (
              <Badge tone={s.phase === 'live' ? 'danger' : s.phase === 'upcoming' ? 'info' : 'neutral'}>{t(`learn.${s.phase}`)}</Badge>
            )}
            {s.attendance && (
              <Badge tone={s.attendance.status === 'PRESENT' ? 'success' : s.attendance.status === 'PARTIAL' ? 'warning' : 'neutral'}>
                {t(`attendance.mine.${s.attendance.status}`, { minutes: s.attendance.minutes })}
              </Badge>
            )}
          </p>
          <h2 id={`session-${s.id}-title`} className="text-[1.5rem] leading-snug sm:text-[1.75rem]">
            {title}
          </h2>
          <p className="text-[0.9375rem] text-muted">
            {!course.selfPaced && (
              <>
                <LocalTime iso={s.startsAt} style="weekday-datetime" /> ·{' '}
              </>
            )}
            {s.reading ? t('learn.readingTime', { count: s.reading.minutes }) : t('course.minutes', { count: s.durationMin })}
          </p>
        </div>
      </div>

      {/* A reading comes after its title, as a text does; a video sits above it, as players do. */}
      {s.reading && (
        <ReadingLesson
          slug={course.slug}
          sessionId={s.id}
          reading={s.reading}
          completion={s.lessonCompletion}
          canTrack={course.canTrackProgress}
          onCompleted={onLessonChange}
        />
      )}
      {lessonVideoId && course.canTrackProgress && (
        <LessonCompletion completion={s.lessonCompletion} watch={s.watch} checkpoints={s.checkpoints} />
      )}

      {s.phase !== 'ended' &&
        (s.liveUrl ? (
          <a href={s.liveUrl} target="_blank" rel="noopener noreferrer" className={buttonClass(s.phase === 'live' ? 'danger' : 'primary', 'lg', 'self-start')}>
            {t('learn.join')}
          </a>
        ) : (
          <p className="rounded-xl bg-muted-bg p-4 text-[0.9375rem] text-muted">{t('learn.linkAt', { minutes: course.liveLinkRevealMinutes })}</p>
        ))}

      {(hasMaterials || s.phase === 'upcoming') && (
        <section aria-labelledby={`session-${s.id}-materials`} className="flex flex-col gap-3">
          <h3 id={`session-${s.id}-materials`} className="text-base">
            {t('learn.materials')}
          </h3>
          <ul className="divide-y divide-line-soft overflow-hidden rounded-xl border border-line">
            {s.files.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className={`${rowLink} w-full text-start`}
                  onClick={() => {
                    setActionError(null);
                    api<{ url: string }>(`/learn/${course.slug}/sessions/${s.id}/files/${f.id}`)
                      .then(({ url }) => window.location.assign(url))
                      .catch((err: unknown) => setActionError(errorMessage(err, t)));
                  }}
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-fg">{locale === 'ar' ? f.labelAr : f.labelEn}</span>
                    <span className="block text-sm text-muted">
                      <span dir="ltr">{f.fileName}</span> · {formatBytes(f.size, locale)}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-medium text-primary">{t('learn.download')}</span>
                </button>
              </li>
            ))}
            {s.materials.map((m) => (
              <li key={m.url}>
                <a href={m.url} target="_blank" rel="noopener noreferrer" className={rowLink}>
                  <span className="font-medium text-fg">{locale === 'ar' ? m.labelAr : m.labelEn}</span>
                  <span aria-hidden className="text-primary">
                    ↗
                  </span>
                </a>
              </li>
            ))}
            {s.assignmentUrl && (
              <li>
                <a href={s.assignmentUrl} target="_blank" rel="noopener noreferrer" className={rowLink}>
                  <span className="font-medium text-accent">{t('learn.assignment')}</span>
                  <span aria-hidden className="text-primary">
                    ↗
                  </span>
                </a>
              </li>
            )}
            {s.phase === 'upcoming' && (
              <>
                <li>
                  <button
                    type="button"
                    className={`${rowLink} w-full text-start`}
                    onClick={() => {
                      setActionError(null);
                      downloadViaApi(`/learn/${course.slug}/sessions/${s.id}/calendar.ics`, `${course.slug}-${s.order}.ics`).catch((err: unknown) => setActionError(errorMessage(err, t)));
                    }}
                  >
                    <span className="font-medium text-fg">{t('learn.downloadIcs')}</span>
                    <span aria-hidden className="text-primary">
                      +
                    </span>
                  </button>
                </li>
                <li>
                  <a
                    href={googleCalendarLink({
                      title: `${courseTitle}: ${title}`,
                      start: s.startsAt,
                      end: new Date(new Date(s.startsAt).getTime() + s.durationMin * 60_000),
                      details: pageUrl,
                      location: pageUrl ? `${pageUrl}#session-${s.order}` : undefined,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={rowLink}
                  >
                    <span className="font-medium text-fg">{t('learn.googleCalendar')}</span>
                    <span aria-hidden className="text-primary">
                      ↗
                    </span>
                  </a>
                </li>
              </>
            )}
          </ul>
        </section>
      )}

      <AssessmentList slug={course.slug} items={assessments} headingId={`session-${s.id}-assessments`} title={t('assessments.sessionTitle')} />

      {desc && (
        <section aria-labelledby={`session-${s.id}-about`} className="flex flex-col gap-2">
          <h3 id={`session-${s.id}-about`} className="text-base">
            {t('learn.about')}
          </h3>
          <p className="leading-relaxed whitespace-pre-line text-body">{desc}</p>
        </section>
      )}

      {s.phase !== 'upcoming' && (
        <section id={`session-${s.order}-feedback`} className="scroll-mt-6 rounded-xl border border-line p-5">
          <FeedbackForm slug={course.slug} sessionId={s.id} legend={t('learn.feedbackTitle')} initial={s.myFeedback} />
        </section>
      )}
      {actionError && (
        <p role="alert" className="text-sm text-danger">
          {actionError}
        </p>
      )}
    </article>
  );
}
