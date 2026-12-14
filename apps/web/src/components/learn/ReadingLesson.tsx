'use client';

import type { LearnSessionDto } from '@academy/shared';
import { useEffect, useRef, useState } from 'react';
import { Markdown } from '@/components/course/Markdown';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { IconCheck } from '@/components/ui/Icons';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';

/** "1:05" for a number of seconds. */
function clock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * A self-paced reading lesson: the text, then "I've finished reading". The button opens once the
 * student has reached the end of the text and the lesson has been open for its reading time
 * (minSeconds, counted by the server from the first opening), so a lesson can't be ticked unread.
 */
export function ReadingLesson({
  slug,
  sessionId,
  reading,
  completion,
  canTrack,
  onCompleted,
}: {
  slug: string;
  sessionId: string;
  reading: NonNullable<LearnSessionDto['reading']>;
  completion: LearnSessionDto['lessonCompletion'];
  /** False for an admin previewing the course: nothing is recorded. */
  canTrack: boolean;
  onCompleted?: () => void;
}) {
  const { locale, t } = useI18n();
  const [openedAt, setOpenedAt] = useState<string | null>(reading.openedAt);
  // Server time minus device time: the countdown follows the server's clock, which decides.
  const [skewMs, setSkewMs] = useState(0);
  const [opened, setOpened] = useState(false);
  const [retry, setRetry] = useState(0);
  const [reachedEnd, setReachedEnd] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const tracking = canTrack && !completion;

  // The first opening starts the reading time (the server keeps the earliest one). Sent on every
  // visit for the server's clock; a failed send is retried, since completing needs it recorded.
  useEffect(() => {
    if (!tracking || opened) return;
    let timer: number | undefined;
    api<{ openedAt: string; now: string }>(`/learn/${slug}/sessions/${sessionId}/reading-opened`, { method: 'POST' })
      .then((r) => {
        setOpenedAt(r.openedAt);
        const skew = new Date(r.now).getTime() - Date.now();
        setSkewMs(Number.isFinite(skew) ? skew : 0);
        setOpened(true);
      })
      .catch(() => {
        timer = window.setTimeout(() => setRetry((n) => n + 1), 10_000);
      });
    return () => window.clearTimeout(timer);
  }, [tracking, opened, retry, slug, sessionId]);

  useEffect(() => {
    if (!tracking || !end.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setReachedEnd(true);
    });
    io.observe(end.current);
    return () => io.disconnect();
  }, [tracking]);

  const readyAt = opened && openedAt ? new Date(openedAt).getTime() + reading.minSeconds * 1000 : null;
  const waitSec = readyAt === null ? reading.minSeconds : Math.max(0, (readyAt - (now + skewMs)) / 1000);
  useEffect(() => {
    if (!tracking || (opened && waitSec <= 0)) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [tracking, opened, waitSec]);

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      await api(`/learn/${slug}/sessions/${sessionId}/lesson-completion`, { method: 'PUT', json: { completed: true, source: 'READ' } });
      onCompleted?.();
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  const text = locale === 'ar' ? reading.textAr : reading.textEn;
  const ready = opened && reachedEnd && waitSec <= 0;
  return (
    <div className="flex flex-col gap-4">
      <article className="rounded-xl border border-line bg-card px-5 py-6 sm:px-8 sm:py-8" dir={locale === 'ar' && reading.textAr !== reading.textEn ? 'rtl' : 'ltr'}>
        <Markdown gfm>{text}</Markdown>
        <div ref={end} className="mt-8 flex items-center gap-3 text-sm text-muted" aria-hidden>
          <span className="h-px flex-1 bg-line" />
          {t('learn.readingEnd')}
          <span className="h-px flex-1 bg-line" />
        </div>
      </article>
      {canTrack && (
        <section className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:p-5">
          {completion ? (
            <p role="status" className="flex items-center gap-2.5 font-medium text-success">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-logo-green text-white">
                <IconCheck size={12} strokeWidth={3.2} />
              </span>
              {t(completion === 'READ' ? 'learn.lessonRead' : 'learn.lessonMarked')}
            </p>
          ) : (
            <>
              {error && <Alert tone="danger">{error}</Alert>}
              <p className="text-sm text-muted" aria-live="polite">
                {!reachedEnd ? t('learn.readingHintEnd') : waitSec > 0 ? t('learn.readingHintWait', { time: clock(waitSec) }) : null}
              </p>
              <Button type="button" className="self-start" disabled={!ready} loading={busy} onClick={finish}>
                {t('learn.finishReading')}
              </Button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
