'use client';

import { formatVideoTime, type CheckpointAnswerDto, type LearnCheckpointDto } from '@academy/shared';
import { useEffect, useId, useRef, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';

/**
 * A video question, under the paused player (never on top of it: YouTube's embed rules). Right:
 * the explanation and "Continue the video". Wrong: they rewatch the part before it (no second
 * guess), and the question comes back when the video reaches it again. Which option is right never reaches the
 * page; the server checks.
 */
export function CheckpointCard({
  checkpoint,
  number,
  total,
  rewatchAt,
  answer,
  onContinue,
  onRewatch,
  onCopyAttempt,
}: {
  checkpoint: LearnCheckpointDto;
  /** 1-based, of `total` in this video. */
  number: number;
  total: number;
  /** Where a wrong answer sends them back to. */
  rewatchAt: number;
  answer: (option: number) => Promise<CheckpointAnswerDto>;
  onContinue: () => void;
  onRewatch: () => void;
  /** They tried to copy, cut or drag the question out (it is blocked either way). */
  onCopyAttempt?: () => void;
}) {
  const { t } = useI18n();
  const name = useId();
  const box = useRef<HTMLElement>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckpointAnswerDto | null>(null);
  const [error, setError] = useState(false);

  // The video just paused for it: bring it into view and give it the focus.
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    box.current?.focus({ preventScroll: true });
  }, [checkpoint.id]);

  async function check() {
    if (picked === null) return;
    setBusy(true);
    setError(false);
    try {
      setResult(await answer(picked));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      ref={box}
      tabIndex={-1}
      aria-labelledby={`${name}-q`}
      className="flex flex-col gap-3 rounded-xl border-2 border-primary/40 bg-card p-4 select-none focus:outline-none sm:p-5"
      data-testid="checkpoint"
      // The question isn't for pasting into an AI chat: no copying, cutting or dragging it out.
      onCopy={(e) => {
        e.preventDefault();
        onCopyAttempt?.();
      }}
      onCut={(e) => {
        e.preventDefault();
        onCopyAttempt?.();
      }}
      onDragStart={(e) => {
        e.preventDefault();
        onCopyAttempt?.();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <p className="text-sm font-semibold text-primary">{t('learn.checkpoint.title', { n: number, total, time: formatVideoTime(checkpoint.atSec) })}</p>
      <h3 id={`${name}-q`} className="text-lg font-semibold text-fg" dir="auto">
        {checkpoint.prompt}
      </h3>
      <fieldset className="flex flex-col gap-2" disabled={busy || result !== null}>
        <legend className="sr-only">{checkpoint.prompt}</legend>
        {checkpoint.options.map((label, i) => (
          <label
            key={i}
            className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-[0.9375rem] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cyan ${picked === i ? 'border-primary bg-primary-soft' : 'border-line hover:bg-hover-bg'}`}
          >
            <input
              type="radio"
              name={name}
              className="size-4 accent-primary"
              checked={picked === i}
              onChange={() => setPicked(i)}
            />
            <span dir="auto">{label}</span>
          </label>
        ))}
      </fieldset>

      {error && <Alert tone="danger">{t('learn.checkpoint.error')}</Alert>}
      {result?.correct && (
        <Alert tone="success" title={t('learn.checkpoint.correct')}>
          {result.explanation && <span dir="auto">{result.explanation}</span>}
        </Alert>
      )}
      {result && !result.correct && <Alert tone="warning">{t('learn.checkpoint.wrong', { time: formatVideoTime(rewatchAt) })}</Alert>}

      <div className="flex flex-wrap gap-2">
        {result?.correct ? (
          <Button type="button" onClick={onContinue}>
            {t('learn.checkpoint.continue')}
          </Button>
        ) : result ? (
          <Button type="button" onClick={onRewatch}>
            {t('learn.checkpoint.rewatch', { time: formatVideoTime(rewatchAt) })}
          </Button>
        ) : (
          <Button type="button" disabled={picked === null || busy} onClick={() => void check()}>
            {busy ? t('learn.checkpoint.checking') : t('learn.checkpoint.check')}
          </Button>
        )}
      </div>
    </section>
  );
}
