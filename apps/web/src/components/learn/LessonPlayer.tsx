'use client';

import { rewatchFrom, type CheckpointAnswerDto, type LearnCheckpointDto } from '@academy/shared';
import { useMemo, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { CheckpointCard } from './CheckpointCard';
import type { SavePosition } from './position-tracker';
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
 */
export function LessonPlayer({
  id,
  title,
  start = 0,
  onEnded,
  onPosition,
  guard,
  checkpoints = [],
  answerCheckpoint,
}: {
  id: string;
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
}) {
  const { t } = useI18n();
  const frame = useRef<HTMLIFrameElement>(null);
  const [src] = useState(() => youtubeEmbedUrl(id, window.location.origin, { start }));
  const [note, setNote] = useState<'away' | 'skip' | null>(null);
  const maxReachedSec = guard?.maxReachedSec ?? null;
  const watchGuard = useMemo(
    () => (maxReachedSec === null ? null : { maxReachedSec, onAway: () => setNote('away'), onSkipBlocked: () => setNote('skip') }),
    [maxReachedSec],
  );
  // Questions answered on this page (the course reloads after each, but not instantly).
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const asking = Boolean(watchGuard && answerCheckpoint && checkpoints.length);
  const pending = useMemo(() => checkpoints.filter((c) => !c.answered && !done.has(c.id)).map((c) => ({ id: c.id, atSec: c.atSec })), [checkpoints, done]);
  const checkpointWatch = useMemo(() => (asking ? { pending, open, onReach: (cid: string) => setOpen(cid) } : null), [asking, pending, open]);
  const controls = useYouTubePlayer(frame, id, true, { onEnded, onPosition, trackWatched: Boolean(onPosition), guard: watchGuard, checkpoints: checkpointWatch });
  const current = open ? checkpoints.find((c) => c.id === open) : undefined;
  const rewatchAt = current ? rewatchFrom(current.atSec, checkpoints.map((c) => c.atSec)) : 0;

  return (
    <div className="flex flex-col gap-2">
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-ink">
      <iframe
        ref={frame}
        className="absolute inset-0 size-full"
        src={src}
        title={title}
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
      {asking && !current && (
        <p className="text-sm text-muted">{t('learn.checkpoint.intro', { count: checkpoints.length, left: pending.length })}</p>
      )}
      {current && answerCheckpoint && (
        <CheckpointCard
          key={`${current.id}-${attempt}`}
          checkpoint={current}
          number={checkpoints.indexOf(current) + 1}
          total={checkpoints.length}
          rewatchAt={rewatchAt}
          answer={(option) => answerCheckpoint(current.id, option)}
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
      {note && !current && (
        <p role="status" className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-fg">
          {t(note === 'away' ? 'learn.watchPausedAway' : 'learn.watchNoSkip')}
        </p>
      )}
    </div>
  );
}
