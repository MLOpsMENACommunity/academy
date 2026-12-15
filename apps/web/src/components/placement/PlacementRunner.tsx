'use client';

import {
  PLACEMENT_CONFIDENCES,
  PLACEMENT_DOMAIN_INFO,
  placementConfidenceLabels,
  type PlacementAttemptDto,
  type PlacementConfidence,
  type PlacementIntegrityKind,
  type PlacementStepDto,
} from '@academy/shared';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api, ApiError, apiKeepalive } from '@/lib/api';
import { placementError } from './placement-error';

function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * One question at a time: the answer, then how sure the student is, then Next. Leaving the page
 * or trying to copy the question is reported (and said on screen); it never blocks the test.
 * When time runs out the page asks the server again, which closes the attempt.
 */
export function PlacementRunner({
  step,
  onChange,
  onReload,
}: {
  step: PlacementStepDto;
  /** The server's answer after a question: the next step or the result. */
  onChange: (a: PlacementAttemptDto) => void;
  onReload: () => void;
}) {
  const { locale, t } = useI18n();
  const r = (k: string, v?: Record<string, string | number>) => t(`placement.run.${k}`, v);
  const q = step.question;
  const multi = q.kind === 'MULTIPLE';
  const [chosen, setChosen] = useState<string[]>([]);
  const [confidence, setConfidence] = useState<PlacementConfidence | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<'left' | 'copy' | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [skew] = useState(() => new Date(step.serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + skew);
  const remaining = new Date(step.deadline).getTime() - now;
  // When time ran out, the last time the server was asked (again every 10 s until it answers).
  const timeUp = useRef(0);

  // A new question: clear the choices and move focus to it.
  useEffect(() => {
    setChosen([]);
    setConfidence(null);
    setError(null);
    heading.current?.focus();
  }, [step.index]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() + skew), 1000);
    return () => window.clearInterval(id);
  }, [skew]);
  useEffect(() => {
    if (remaining <= 0 && Date.now() - timeUp.current > 10_000) {
      timeUp.current = Date.now();
      onReload();
    }
  }, [remaining, onReload]);

  const report = useRef<(kind: PlacementIntegrityKind) => void>(() => undefined);
  report.current = (kind) => apiKeepalive(`/placement/attempts/${step.attemptId}/integrity`, 'POST', { kind });
  useEffect(() => {
    const left = () => {
      setNote('left');
      report.current('PAGE_LEFT_QUESTION');
    };
    const onVisibility = () => document.visibilityState === 'hidden' && left();
    const onBlur = () => setTimeout(() => !document.hasFocus() && left(), 0);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
  const noCopy = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    setNote('copy');
    report.current('COPY_QUESTION');
  };

  async function next() {
    if (!chosen.length) return setError(r('pickAnswer'));
    if (!confidence) return setError(r('pickConfidence'));
    setBusy(true);
    setError(null);
    try {
      const a = await api<PlacementAttemptDto>(`/placement/attempts/${step.attemptId}/answer`, {
        method: 'POST',
        json: { index: step.index, chosen, confidence },
      });
      onChange(a);
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'STALE' || err.code === 'FINISHED')) onReload();
      else setError(placementError(err, t));
    } finally {
      setBusy(false);
    }
  }

  const last = step.index + 1 >= step.total;
  return (
    <section aria-labelledby="placement-q" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>
          {PLACEMENT_DOMAIN_INFO[step.domain].label[locale]} · {r('questionOf', { n: step.index + 1, total: step.total })}
        </span>
        <span role="timer" aria-live="off" className={`tabular-nums ${remaining < 5 * 60_000 ? 'font-semibold text-warning' : ''}`}>
          {r('timeLeft', { time: clock(remaining) })}
        </span>
      </div>
      <div aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-muted-bg">
        <div className="h-full rounded-full bg-primary" style={{ width: `${(step.index / step.total) * 100}%` }} />
      </div>
      {note && <Alert tone="warning">{note === 'left' ? r('leftWarning') : r('copyWarning')}</Alert>}
      <div
        className="rounded-xl border border-line bg-card p-4 select-none sm:p-5"
        onCopy={noCopy}
        onCut={noCopy}
        onDragStart={noCopy}
        onContextMenu={noCopy}
      >
        <fieldset>
          <legend className="w-full">
            <h2 id="placement-q" ref={heading} tabIndex={-1} dir="ltr" className="text-start text-[1.0625rem] leading-snug font-semibold whitespace-pre-line text-fg focus:outline-none">
              {q.promptEn}
            </h2>
          </legend>
          <p className="mt-1 text-[0.8125rem] text-muted">{multi ? r('chooseAll') : r('chooseOne')}</p>
          <div className="mt-3 flex flex-col gap-2">
            {q.options.map((o) => {
              const checked = chosen.includes(o.id);
              return (
                <label
                  key={o.id}
                  className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-[0.9375rem] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cyan ${
                    checked ? 'border-primary bg-primary-soft text-fg' : 'border-line-strong bg-card hover:bg-hover-bg'
                  }`}
                >
                  <input
                    type={multi ? 'checkbox' : 'radio'}
                    name={`pq-${step.index}`}
                    value={o.id}
                    checked={checked}
                    onChange={(e) => setChosen(multi ? (e.target.checked ? [...chosen, o.id] : chosen.filter((x) => x !== o.id)) : [o.id])}
                    className="size-5 shrink-0 accent-[var(--brand-primary)]"
                  />
                  <span dir="ltr" className="whitespace-pre-line">
                    {o.labelEn}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>
      <fieldset className="rounded-xl border border-line bg-card p-4 sm:p-5">
        <legend className="px-1 text-[0.9375rem] font-semibold text-fg">{r('confidence')}</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {PLACEMENT_CONFIDENCES.map((c) => (
            <label
              key={c}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-[0.9375rem] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cyan ${
                confidence === c ? 'border-primary bg-primary-soft text-fg' : 'border-line-strong bg-card hover:bg-hover-bg'
              }`}
            >
              <input type="radio" name={`pc-${step.index}`} value={c} checked={confidence === c} onChange={() => setConfidence(c)} className="size-4 accent-[var(--brand-primary)]" />
              {placementConfidenceLabels[c][locale]}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <Alert tone="danger">{error}</Alert>}
      <div>
        <Button size="lg" onClick={next} loading={busy} disabled={busy}>
          {last ? r('finish') : r('next')}
        </Button>
      </div>
    </section>
  );
}
