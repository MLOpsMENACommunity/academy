'use client';

import type { ReviewCardDto, ReviewDto, ReviewQuestionDto } from '@academy/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { assessmentText } from '@/components/learn/assessment-text';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonClass } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { stagger } from '@/lib/motion';

/** Questions a card shows before "Show all". */
const FIRST = 3;

/**
 * Profile → Review: the questions the student got wrong in quizzes and games and hasn't got right
 * since, one card per course topic. "Got it" takes a question off (a wrong answer later brings it
 * back); answering it right in a quiz or a game takes it off by itself.
 */
export function ReviewCards() {
  const { t } = useI18n();
  const [data, setData] = useState<ReviewDto | null>(null);
  const [error, setError] = useState(false);
  const [undo, setUndo] = useState<ReviewQuestionDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<ReviewDto>('/me/review')
      .then(setData)
      .catch(() => setError(true));
  }, []);
  useEffect(load, [load]);

  const mark = async (q: ReviewQuestionDto, done: boolean) => {
    setActionError(null);
    try {
      await api('/me/review/done', { method: 'POST', json: { questionId: q.id, done } });
      setUndo(done ? q : null);
      load();
    } catch (err) {
      setActionError(errorMessage(err, t));
    }
  };

  if (error) return <Alert tone="danger">{t('errors.generic')}</Alert>;
  if (!data) return <p className="text-muted">{t('common.loading')}</p>;
  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-card border border-line bg-card p-5 sm:p-8">
        <h2 className="text-xl">{t('review.title')}</h2>
        <p className="mt-1 text-sm text-muted">{t('review.intro')}</p>
        {data.total > 0 && (
          <p className="mt-4 text-[0.9375rem] font-medium text-fg">{t('review.count', { count: data.total, topics: data.cards.length })}</p>
        )}
      </div>
      <p role="status" className="sr-only">
        {undo ? t('review.removed') : ''}
      </p>
      {undo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-success-soft px-4 py-3 text-sm">
          <span>{t('review.removed')}</span>
          <button type="button" className="min-h-11 font-semibold underline" onClick={() => void mark(undo, false)}>
            {t('review.undo')}
          </button>
        </div>
      )}
      {actionError && <Alert tone="danger">{actionError}</Alert>}
      {data.cards.length === 0 ? (
        <div className="rounded-card border border-line bg-card p-8 text-center">
          <p className="text-lg font-medium text-fg">{t('review.emptyTitle')}</p>
          <p className="mt-1 text-muted">{t('review.emptyText')}</p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {data.cards.map((c, i) => (
            <li key={`${c.course.slug}-${c.topic ?? ''}`} className="badge-pop" style={stagger(i)}>
              <TopicCard card={c} onDone={(q) => void mark(q, true)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TopicCard({ card, onDone }: { card: ReviewCardDto; onDone: (q: ReviewQuestionDto) => void }) {
  const { locale, t } = useI18n();
  const [all, setAll] = useState(false);
  const shown = all ? card.questions : card.questions.slice(0, FIRST);
  const course = locale === 'ar' ? card.course.titleAr || card.course.titleEn : card.course.titleEn;
  return (
    <article className="flex h-full flex-col gap-4 rounded-card border border-line bg-card p-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.8125rem] text-muted">{course}</p>
          <h3 className="mt-0.5 text-lg" dir="auto">
            {card.topic ?? t('review.general')}
          </h3>
        </div>
        <span className="shrink-0 rounded-full bg-warning-soft px-3 py-1 text-sm font-semibold text-fg">
          {t('review.toRevise', { count: card.total })}
        </span>
      </header>
      <ol className="flex flex-col gap-3">
        {shown.map((q) => (
          <QuestionItem key={q.id} q={q} onDone={() => onDone(q)} />
        ))}
      </ol>
      <footer className="mt-auto flex flex-wrap items-center gap-3 border-t border-line pt-4">
        {card.questions.length > FIRST && (
          <Button variant="secondary" size="sm" onClick={() => setAll((v) => !v)} aria-expanded={all}>
            {all ? t('review.showFewer') : t('review.showAll', { count: card.total })}
          </Button>
        )}
        <Link href={`/${locale}/learn/${card.course.slug}/games`} className={buttonClass('ghost', 'sm')}>
          {t('review.practise')}
        </Link>
      </footer>
    </article>
  );
}

function QuestionItem({ q, onDone }: { q: ReviewQuestionDto; onDone: () => void }) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const prompt = assessmentText(locale, q.promptEn, q.promptAr);
  const quiz = assessmentText(locale, q.quiz.titleEn, q.quiz.titleAr);
  const where = q.sources.includes('QUIZ') && q.sources.includes('GAME') ? 'both' : q.sources.includes('GAME') ? 'game' : 'quiz';
  const answer = q.answer;
  const labels = answer ? (locale === 'ar' ? answer.labelsAr.map((l, i) => l || answer.labelsEn[i]!) : answer.labelsEn) : [];
  const explanation = answer ? assessmentText(locale, answer.explanationEn ?? '', answer.explanationAr) : null;
  return (
    <li className="rounded-xl bg-muted-bg p-4">
      <p className="text-[0.9375rem] leading-relaxed text-fg" dir={prompt.dir ?? 'auto'}>
        {prompt.text}
      </p>
      <p className="mt-1.5 text-xs text-muted">
        <span dir={quiz.dir ?? 'auto'}>{quiz.text}</span> · {t(`review.from.${where}`)} · {t('review.wrongTimes', { count: q.wrong })} ·{' '}
        {formatDate(q.lastWrongAt, locale)}
      </p>
      {open && answer && (
        <div className="mt-3 rounded-lg border border-success/40 bg-success-soft p-3 text-sm">
          <p className="font-semibold text-fg">{t('review.rightAnswer')}</p>
          <ul className="mt-1 list-disc ps-5">
            {labels.map((l) => (
              <li key={l} dir="auto">
                {l}
              </li>
            ))}
          </ul>
          {explanation?.text && (
            <p className="mt-2 text-body" dir={explanation.dir ?? 'auto'}>
              {explanation.text}
            </p>
          )}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {answer ? (
          <Button variant="secondary" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? t('review.hideAnswer') : t('review.showAnswer')}
          </Button>
        ) : (
          <span className="self-center text-xs text-muted">{t('review.answerLater')}</span>
        )}
        <Button variant="ghost" size="sm" onClick={onDone}>
          ✓ {t('review.gotIt')}
        </Button>
      </div>
    </li>
  );
}
