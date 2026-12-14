'use client';

import { ANALYTICS_EVENTS } from '@academy/shared';
import { useMemo, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { trackEvent } from '@/lib/analytics';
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
 */
export function LessonPlayer({
  id,
  title,
  start = 0,
  onEnded,
  onPosition,
  guard,
}: {
  id: string;
  title: string;
  /** Seconds to start at (0: the beginning). Read once: a later refresh of the course never reloads the player. */
  start?: number;
  onEnded: () => void;
  onPosition?: SavePosition;
  /** The furthest second already played (from the server), or null for no guard. */
  guard?: { maxReachedSec: number } | null;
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
  useYouTubePlayer(frame, id, true, { onEnded, onPosition, trackWatched: Boolean(onPosition), guard: watchGuard, onFirstPlay: () => trackEvent(ANALYTICS_EVENTS.lessonPlay, { video: id }) });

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
      {note && (
        <p role="status" className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-fg">
          {t(note === 'away' ? 'learn.watchPausedAway' : 'learn.watchNoSkip')}
        </p>
      )}
    </div>
  );
}
