'use client';

import type { QuizIntegrityKind } from '@academy/shared';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { apiKeepalive } from '@/lib/api';
import { watermarkSvg } from './quiz-watermark';

/** Why the questions are hidden right now. */
export type HideReason = 'left' | 'screenshot';

/**
 * Screenshots can't be blocked by a web page, so a quiz makes them less useful:
 * - the questions are hidden whenever the page loses focus (switching tab or app, and many
 *   screenshot tools, which take focus) or a screenshot key is pressed (Print Screen,
 *   Cmd + Shift on a Mac, Windows + Shift); the student presses Continue to see them again;
 * - copying, cutting, dragging and right-clicking a question are blocked;
 * - every question carries the student's name and email (a leaked picture shows whose it was).
 * Each of these is reported once to the course team (the gradebook): signals, not proof.
 */
export function useQuizGuard(slug: string, assessmentId: string) {
  const [hidden, setHidden] = useState<HideReason | null>(null);
  const [copied, setCopied] = useState(false);
  const report = useRef<(kind: QuizIntegrityKind) => void>(() => undefined);
  report.current = (kind) => apiKeepalive(`/learn/${slug}/assessments/${assessmentId}/integrity`, 'POST', { kind });

  useEffect(() => {
    // Opened in a background tab, or the window isn't focused: start hidden (not a signal).
    if (!document.hasFocus()) setHidden('left');
    const left = () => {
      setHidden('left');
      report.current('PAGE_LEFT');
    };
    const onVisibility = () => document.visibilityState === 'hidden' && left();
    // Focus moving into an iframe of the page also blurs the window: only count a real leave.
    const onBlur = () => setTimeout(() => !document.hasFocus() && left(), 0);
    const screenshot = () => {
      setHidden('screenshot');
      report.current('SCREENSHOT');
      // Windows puts a Print Screen picture on the clipboard: replace it where the browser lets us.
      void navigator.clipboard?.writeText('').catch(() => undefined);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || (e.metaKey && e.shiftKey)) screenshot();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
    };
  }, []);

  const blockCopy = useCallback((e: { preventDefault: () => void }) => {
    e.preventDefault();
    setCopied(true);
    report.current('COPY');
  }, []);

  return { hidden, resume: () => setHidden(null), copied, blockCopy };
}

/**
 * The questions' frame: watermarked, not selectable, not copyable, not printed, and replaced
 * by a short notice while hidden (the questions stay in the page, invisible, so answers and
 * focus are kept).
 */
export function GuardedQuestions({
  guard,
  watermark,
  children,
}: {
  guard: ReturnType<typeof useQuizGuard>;
  watermark: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const resumeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (guard.hidden) resumeRef.current?.focus({ preventScroll: true });
  }, [guard.hidden]);
  return (
    <div className="relative print:hidden">
      {guard.copied && !guard.hidden && (
        <p role="status" className="mb-3 rounded-lg border border-warning bg-warning-soft px-3 py-2 text-sm text-fg">
          {t('assessments.guard.copy')}
        </p>
      )}
      <div
        className={`relative select-none ${guard.hidden ? 'invisible' : ''}`}
        aria-hidden={guard.hidden ? true : undefined}
        onCopy={guard.blockCopy}
        onCut={guard.blockCopy}
        onDragStart={guard.blockCopy}
        onContextMenu={guard.blockCopy}
      >
        {children}
        {watermark && (
          <div
            aria-hidden
            data-testid="quiz-watermark"
            className="pointer-events-none absolute inset-0 z-[1] rounded-xl"
            style={{ backgroundImage: `url("${watermarkSvg(watermark)}")`, backgroundRepeat: 'repeat' }}
          />
        )}
      </div>
      {guard.hidden && (
        <div className="absolute inset-x-0 top-0 z-[2] flex flex-col items-start gap-3 rounded-xl border border-line bg-card p-5 shadow-sm">
          <h2 className="text-lg">{t('assessments.guard.hiddenTitle')}</h2>
          <p className="text-[0.9375rem] text-body">{t(guard.hidden === 'screenshot' ? 'assessments.guard.hiddenScreenshot' : 'assessments.guard.hiddenLeft')}</p>
          <Button ref={resumeRef} type="button" onClick={guard.resume}>
            {t('assessments.guard.continue')}
          </Button>
        </div>
      )}
    </div>
  );
}
