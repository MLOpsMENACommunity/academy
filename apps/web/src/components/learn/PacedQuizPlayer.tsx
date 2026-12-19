'use client';

import type { PacedAnswerResultDto, QuizAttemptDto, QuizResultDto } from '@academy/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { assessmentError } from './assessment-errors';
import { GuardedQuestions, useQuizGuard } from './QuizGuard';
import { clock, ElapsedTimer, Question } from './QuizPlayer';

/**
 * A quiz with a countdown per question: one question at a time, no going back. The server sends
 * only the question on screen and keeps the clock: an answer counts only within the question's
 * time, and a question whose time ran out (while away, or after a reload) is skipped. At zero the
 * current choice is sent by itself; after the last question the attempt is graded.
 */
export function PacedQuizPlayer({
  slug,
  assessmentId,
  attempt: initial,
  onSubmitted,
  onClosed,
}: {
  slug: string;
  assessmentId: string;
  attempt: QuizAttemptDto;
  onSubmitted: (r: QuizResultDto) => void;
  onClosed: (message: string) => void;
}) {
  const { t } = useI18n();
  const [attempt, setAttempt] = useState(initial);
  const [choice, setChoice] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skew, setSkew] = useState(() => new Date(initial.serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + skew);
  const sending = useRef(false);
  const heading = useRef<HTMLElement | null>(null);
  const guard = useQuizGuard(slug, assessmentId);

  const paced = attempt.paced!;
  const q = attempt.questions[0] ?? null;
  const deadline = new Date(paced.questionDeadline).getTime();
  const remaining = deadline - now;
  const last = paced.index + 1 >= paced.total;

  const show = useCallback((next: QuizAttemptDto) => {
    setSkew(new Date(next.serverNow).getTime() - Date.now());
    setAttempt(next);
    setChoice([]);
  }, []);

  const fail = useCallback(
    async (err: unknown) => {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === 'TIME_UP' || code === 'ALREADY_SUBMITTED' || code === 'NO_OPEN_ATTEMPT') return onClosed(assessmentError(err, t));
      // Another tab (or a double click) moved on: show where the attempt is now.
      if (code === 'STALE') {
        try {
          return show(await api<QuizAttemptDto>(`/learn/${slug}/assessments/${assessmentId}/start`, { method: 'POST' }));
        } catch (again) {
          return setError(assessmentError(again, t));
        }
      }
      setError(assessmentError(err, t));
    },
    [assessmentId, onClosed, show, slug, t],
  );

  /** Every question is over (they ran out while away): grade what the server has. */
  const finish = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      onSubmitted(await api<QuizResultDto>(`/learn/${slug}/assessments/${assessmentId}/submit`, { method: 'POST', json: { answers: {} } }));
    } catch (err) {
      await fail(err);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }, [assessmentId, fail, onSubmitted, slug]);

  const send = useCallback(async () => {
    if (sending.current || !q) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const r = await api<PacedAnswerResultDto>(`/learn/${slug}/assessments/${assessmentId}/answer`, {
        method: 'POST',
        json: { questionId: q.id, answer: choice },
      });
      if (r.result) onSubmitted(r.result);
      else if (r.attempt) show(r.attempt);
    } catch (err) {
      await fail(err);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }, [assessmentId, choice, fail, onSubmitted, q, show, slug]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + skew), 250);
    return () => clearInterval(id);
  }, [skew]);
  // Time's up for this question: send whatever is chosen (nothing counts as no answer).
  const sentFor = useRef<string | null>(null);
  useEffect(() => {
    if (q && remaining <= 0 && sentFor.current !== q.id) {
      sentFor.current = q.id;
      void send();
    }
  }, [q, remaining, send]);
  useEffect(() => {
    if (!q) void finish();
  }, [q, finish]);
  // A new question: its text gets the focus (screen readers read it).
  const questionId = q?.id;
  useEffect(() => {
    if (questionId) heading.current?.focus();
  }, [questionId]);

  const share = Math.max(0, Math.min(1, remaining / (paced.secondsPerQuestion * 1000)));
  const lowTime = remaining < 10_000;

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-10 -mx-1 flex flex-col gap-2 border-b border-line bg-page/95 px-1 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-fg">{t('assessments.player.questionOf', { n: Math.min(paced.index + 1, paced.total), total: paced.total })}</span>
          <span className="flex flex-wrap items-center gap-2">
            <ElapsedTimer startedAt={attempt.startedAt} now={now} />
            <span role="timer" aria-live="off" className={`rounded-md px-2.5 py-0.5 font-semibold tabular-nums ${lowTime ? 'bg-danger-soft text-danger' : 'bg-muted-bg text-fg'}`}>
              {t('assessments.paced.questionTime')}: <span dir="ltr">{clock(remaining)}</span>
            </span>
          </span>
        </div>
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-track">
          <div className={`h-full rounded-full ${lowTime ? 'bg-danger' : 'bg-logo-cyan'}`} style={{ width: `${share * 100}%` }} />
        </div>
        <p className="text-xs text-muted">{t('assessments.paced.noGoingBack')}</p>
      </div>

      {/* Screen readers hear the time at 10 seconds, not every second. */}
      <p className="sr-only" aria-live="polite">
        {remaining > 0 && remaining <= 10_000 && remaining > 7_000 ? t('assessments.player.secondsLeft', { seconds: 10 }) : ''}
      </p>
      {error && <Alert tone="danger">{error}</Alert>}

      {q ? (
        <>
          <GuardedQuestions guard={guard} watermark={attempt.watermark}>
            <Question
              key={q.id}
              q={q}
              n={paced.index + 1}
              total={paced.total}
              value={choice}
              onChange={setChoice}
              flagged={false}
              headingRef={(el) => {
                heading.current = el;
              }}
            />
          </GuardedQuestions>
          <div>
            <Button type="button" size="lg" onClick={() => void send()} loading={busy} disabled={Boolean(guard.hidden)}>
              {last ? t('assessments.paced.finish') : t('assessments.player.next')}
            </Button>
          </div>
        </>
      ) : (
        <Alert tone="info">{t('assessments.player.submitting')}</Alert>
      )}
    </div>
  );
}
