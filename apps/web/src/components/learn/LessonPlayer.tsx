'use client';

import { ANALYTICS_EVENTS, rewatchFrom, type CheckpointAnswerDto, type IntegrityKind, type LearnCheckpointDto, type VideoClip } from '@academy/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { CheckpointCard } from './CheckpointCard';
import { trackEvent } from '@/lib/analytics';
import type { SavePosition } from './position-tracker';
import { useVideoPlayer } from './use-video-player';
import { useYouTubePlayer } from './use-youtube-player';
import { youtubeEmbedUrl } from './youtube-messages';

/**
 * A self-paced lesson's video: YouTube's own player, loaded without autoplay, so the student
 * presses YouTube's play button and the view counts on the channel (unlike YouTubeFacade, which
 * autoplays after a click on our thumbnail). Reports when the video reaches its end, starts at
 * `start` seconds (where they stopped last time) and saves where they are with `onPosition`.
 *
 * It talks to the embed with postMessage instead of loading YouTube's API script, so the CSP
 * doesn't change.
 *
 * For an enrolled student the saves carry the stretches really played (the lesson completes on
 * the server at 95%). With `guard` (a lesson not completed yet) a seek past what they have watched
 * is sent back, and the video pauses when they leave the page; a note under the video says why.
 * With `checkpoints` (and a guard) the video also pauses at each unanswered question, shown under it.
 * With `videoUrl` (a video the academy hosts itself) the same rules apply to a plain <video>
 * element instead of YouTube's player; `id` then only names the video.
 * With `reportIntegrity`, leaving the page (while it plays, or while a question is open) and trying
 * to copy a question are reported for the course team, and the student is told so.
 */
export function LessonPlayer({
  id,
  videoUrl,
  title,
  start = 0,
  onEnded,
  onPosition,
  guard,
  checkpoints = [],
  answerCheckpoint,
  reportIntegrity,
  clip = null,
}: {
  id: string;
  /** A video the academy hosts (played in <video>), instead of the YouTube video `id`. */
  videoUrl?: string | null;
  title: string;
  /** Seconds to start at (0: the beginning). Read once: a later refresh of the course never reloads the player. */
  start?: number;
  onEnded: () => void;
  onPosition?: SavePosition;
  /** The furthest second already played (from the server), or null for no guard. */
  guard?: { maxReachedSec: number } | null;
  /** The lesson's video questions, in order (used only with a guard). */
  checkpoints?: LearnCheckpointDto[];
  answerCheckpoint?: (id: string, option: number) => Promise<CheckpointAnswerDto>;
  reportIntegrity?: (kind: IntegrityKind) => void;
  /** Only this part of the video is the lesson: `start`, positions and question times count from its start. */
  clip?: VideoClip | null;
}) {
  const { t } = useI18n();
  const frame = useRef<HTMLIFrameElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  // Read once, like the embed's start (a media fragment: the browser seeks there itself).
  const [src] = useState(() => {
    const from = (clip?.startSec ?? 0) + start;
    const to = clip?.endSec ?? null;
    if (!videoUrl) return youtubeEmbedUrl(id, window.location.origin, { start: from, end: to });
    // A media fragment: the browser seeks there itself (and pauses at the part's end).
    const fragment = from > 0 || to ? `#t=${Math.floor(from)}${to ? `,${Math.ceil(to)}` : ''}` : '';
    return `${videoUrl}${fragment}`;
  });
  const [note, setNote] = useState<'away' | 'skip' | 'leftQuestion' | 'copy' | null>(null);
  const report = useRef(reportIntegrity);
  useEffect(() => {
    report.current = reportIntegrity;
  }, [reportIntegrity]);
  const maxReachedSec = guard?.maxReachedSec ?? null;
  const watchGuard = useMemo(
    () =>
      maxReachedSec === null
        ? null
        : {
            maxReachedSec,
            onAway: () => {
              setNote('away');
              report.current?.('PAGE_LEFT_VIDEO');
            },
            onSkipBlocked: () => setNote('skip'),
          },
    [maxReachedSec],
  );
  // Questions answered on this page (the course reloads after each, but not instantly).
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const asking = Boolean(watchGuard && answerCheckpoint && checkpoints.length);
  const pending = useMemo(() => checkpoints.filter((c) => !c.answered && !done.has(c.id)).map((c) => ({ id: c.id, atSec: c.atSec })), [checkpoints, done]);
  const checkpointWatch = useMemo(() => (asking ? { pending, open, onReach: (cid: string) => setOpen(cid) } : null), [asking, pending, open]);
  const rules = { onEnded, onPosition, trackWatched: Boolean(onPosition), guard: watchGuard, checkpoints: checkpointWatch, onFirstPlay: () => trackEvent(ANALYTICS_EVENTS.lessonPlay, { video: id }) };
  const youtube = useYouTubePlayer(frame, id, !videoUrl, rules, clip);
  const own = useVideoPlayer(video, id, Boolean(videoUrl), rules, clip);
  const controls = videoUrl ? own : youtube;
  const current = open ? checkpoints.find((c) => c.id === open) : undefined;
  const rewatchAt = current ? rewatchFrom(current.atSec, checkpoints.map((c) => c.atSec)) : 0;
  // While a question is on screen the video is paused, so the player's own check is off: leaving
  // the page now (to look the answer up?) is watched here.
  const questionOpen = Boolean(current);
  useEffect(() => {
    if (!questionOpen) return;
    const left = () => {
      setNote('leftQuestion');
      report.current?.('PAGE_LEFT_QUESTION');
    };
    const onVisibility = () => document.visibilityState === 'hidden' && left();
    const onBlur = () => setTimeout(() => !document.hasFocus() && left(), 0);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
    };
  }, [questionOpen]);
  const tracked = Boolean(reportIntegrity);

  return (
    <div className="flex flex-col gap-2">
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-ink">
      {videoUrl ? (
        // No download button, no picture-in-picture (it would keep playing beside another tab),
        // no right-click menu ("Save video as…"). The link itself expires (server side).
        <video
          ref={video}
          className="absolute inset-0 size-full"
          src={src}
          title={title}
          controls
          controlsList="nodownload noremoteplayback"
          disablePictureInPicture
          playsInline
          preload="metadata"
          onContextMenu={(e) => e.preventDefault()}
        />
      ) : (
        <iframe
          ref={frame}
          className="absolute inset-0 size-full"
          src={src}
          title={title}
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
    </div>
      {asking && !current && (
        <p className="text-sm text-muted">
          {t('learn.checkpoint.intro', { count: checkpoints.length, left: pending.length })}
          {tracked && ` ${t('learn.integrity.notice')}`}
        </p>
      )}
      {current && answerCheckpoint && (
        <CheckpointCard
          key={`${current.id}-${attempt}`}
          checkpoint={current}
          number={checkpoints.indexOf(current) + 1}
          total={checkpoints.length}
          rewatchAt={rewatchAt}
          answer={(option) => answerCheckpoint(current.id, option)}
          onCopyAttempt={() => {
            setNote('copy');
            report.current?.('COPY_QUESTION');
          }}
          onContinue={() => {
            setDone((d) => new Set(d).add(current.id));
            setOpen(null);
            setNote(null);
            controls.current?.play();
          }}
          onRewatch={() => {
            setOpen(null);
            setAttempt((a) => a + 1);
            setNote(null);
            controls.current?.rewatch(rewatchAt);
          }}
        />
      )}
      {note && (!current || note === 'leftQuestion' || note === 'copy') && (
        <p role="status" className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-fg">
          {note === 'skip'
            ? t('learn.watchNoSkip')
            : note === 'away'
              ? `${t('learn.watchPausedAway')}${tracked ? ` ${t('learn.integrity.recorded')}` : ''}`
              : t(note === 'copy' ? 'learn.integrity.copy' : 'learn.integrity.leftQuestion')}
        </p>
      )}
    </div>
  );
}
