'use client';

import type { GameAnswerResultDto, GameRoundDto } from '@academy/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { AnswerTiles, Countdown, localText, questionText, useCountdown } from './game-ui';

/** /learn/{slug}/games/round/{id}: one solo round (speed round or daily challenge), a question at a time. */
export function RoundPlayer({ slug, roundId }: { slug: string; roundId: string }) {
  return <RequireAuth>{() => <Round slug={slug} roundId={roundId} />}</RequireAuth>;
}

function Round({ slug, roundId }: { slug: string; roundId: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [round, setRound] = useState<GameRoundDto | null>(null);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<GameAnswerResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(false);
  const sending = useRef(false);
  const fmt = new Intl.NumberFormat(intlLocale(locale));
  const back = `/${locale}/learn/${slug}/games`;

  const load = useCallback(() => {
    setResult(null);
    setPicked(null);
    api<GameRoundDto>(`/games/rounds/${encodeURIComponent(roundId)}`)
      .then((r) => {
        setRound(r);
        setEndsAt(r.msLeft !== null ? Date.now() + r.msLeft : null);
      })
      .catch((err: unknown) => setError(errorMessage(err, t)));
  }, [roundId, t]);
  useEffect(load, [load]);

  const send = useCallback(
    async (optionId: string) => {
      if (sending.current || result) return;
      sending.current = true;
      setPicked(optionId);
      try {
        const r = await api<GameAnswerResultDto>(
          `/games/rounds/${encodeURIComponent(roundId)}/answer`,
          { method: 'POST', json: { optionId } },
        );
        setResult(r);
        setEndsAt(null);
        setRound((x) => (x ? { ...x, score: r.score, streak: r.streak } : x));
      } catch (err) {
        setError(errorMessage(err, t));
      } finally {
        sending.current = false;
      }
    },
    [roundId, result, t],
  );

  const msLeft = useCountdown(endsAt);
  // Time's up: the server counts it as a miss.
  useEffect(() => {
    if (msLeft === 0 && !result && round && !round.finished) void send('none');
  }, [msLeft, result, round, send]);

  const playAgain = async () => {
    setAgain(true);
    try {
      const r = await api<GameRoundDto>(`/learn/${encodeURIComponent(slug)}/games/speed`, {
        method: 'POST',
      });
      router.push(`/${locale}/learn/${slug}/games/round/${r.id}`);
    } catch (err) {
      setError(errorMessage(err, t));
      setAgain(false);
    }
  };

  if (error) {
    return (
      <Container className="max-w-2xl py-10">
        <Alert tone="danger">{error}</Alert>
        <Link href={back} className={buttonClass('secondary', 'md', 'mt-4')}>
          {t('games.backToGames')}
        </Link>
      </Container>
    );
  }
  if (!round) return <PageSpinner />;
  const modeTitle = t(round.mode === 'DAILY' ? 'games.daily.title' : 'games.speed.title');

  // ------------------------------------------------------------------ finished
  if (round.finished && !result) {
    const perfect = round.correctCount === round.total;
    return (
      <Container className="max-w-xl py-10 text-center">
        <p className="text-sm font-semibold text-muted">{modeTitle}</p>
        <p aria-hidden className="mt-4 text-6xl motion-safe:animate-bounce">
          {perfect ? '🏆' : round.correctCount >= round.total / 2 ? '🎉' : '💪'}
        </p>
        <h1 className="mt-4 text-3xl">{t('games.finished.title')}</h1>
        <p className="mt-2 text-5xl font-bold text-primary tabular-nums">
          {fmt.format(round.score)}
        </p>
        <dl className="mx-auto mt-6 grid max-w-sm grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl border border-line p-3">
            <dt className="text-muted">{t('games.finished.right')}</dt>
            <dd className="text-xl font-bold">
              {round.correctCount}/{round.total}
            </dd>
          </div>
          <div className="rounded-xl border border-line p-3">
            <dt className="text-muted">{t('games.finished.bestStreak')}</dt>
            <dd className="text-xl font-bold">🔥 {round.bestStreak}</dd>
          </div>
        </dl>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {round.mode === 'SPEED' && (
            <Button size="lg" onClick={playAgain} loading={again}>
              {t('games.playAgain')}
            </Button>
          )}
          <Link href={back} className={buttonClass('secondary', 'lg')}>
            {t('games.backToGames')}
          </Link>
        </div>
      </Container>
    );
  }

  // ------------------------------------------------------------------ a question, or its result
  const q = round.question;
  const marks: Record<string, 'picked' | 'right' | 'wrong' | 'faded'> = {};
  if (q && result)
    for (const o of q.options)
      marks[o.id] = result.correctOptionIds.includes(o.id)
        ? 'right'
        : o.id === picked
          ? 'wrong'
          : 'faded';
  else if (picked) marks[picked] = 'picked';

  return (
    <Container className="max-w-3xl py-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link
          href={back}
          className="inline-flex min-h-11 items-center gap-1.5 text-muted hover:underline"
        >
          <span aria-hidden className="inline-block rtl:rotate-180">
            ←
          </span>
          {modeTitle}
        </Link>
        <span className="flex items-center gap-4 font-semibold">
          <span>
            {t('games.questionOf', {
              n: Math.min(round.index + 1, round.total),
              total: round.total,
            })}
          </span>
          {round.streak > 1 && <span className="text-warning">🔥 {round.streak}</span>}
          <span className="tabular-nums">⭐ {fmt.format(round.score)}</span>
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
        <span
          className="block h-full bg-primary"
          style={{ width: `${(round.index / round.total) * 100}%` }}
        />
      </div>

      {q && (
        <>
          <h1 className="mt-6 text-xl leading-relaxed font-semibold sm:text-2xl" dir="auto">
            {questionText(locale, q)}
          </h1>
          {!result && msLeft !== null && (
            <div className="mt-4">
              <Countdown msLeft={msLeft} totalMs={round.seconds * 1000} />
            </div>
          )}
          <div className="mt-6">
            <AnswerTiles
              options={q.options}
              onPick={(id) => void send(id)}
              disabled={Boolean(picked) || Boolean(result)}
              marks={marks}
            />
          </div>
          {!q.options.length && !result && (
            <Button className="mt-4" variant="secondary" onClick={() => void send('none')}>
              {t('games.skip')}
            </Button>
          )}
        </>
      )}

      {result && (
        <div
          role="status"
          className={`mt-6 rounded-card p-5 text-white ${result.correct ? 'bg-[#237a0b]' : 'bg-[#c8102e]'} motion-safe:animate-[a-card-in_300ms_ease-out]`}
        >
          <p className="text-2xl font-bold">
            {result.correct
              ? `✓ ${t('games.correct')}`
              : picked === 'none'
                ? `⏰ ${t('games.timeUp')}`
                : result.late
                  ? `⏰ ${t('games.tooLate')}`
                  : `✗ ${t('games.wrong')}`}
            {result.correct && (
              <bdi className="ms-3 tabular-nums" dir="ltr">
                +{fmt.format(result.points)}
              </bdi>
            )}
          </p>
          {result.correct && result.streak > 1 && (
            <p className="mt-1 font-semibold">
              🔥 {t('games.streakNow', { count: result.streak })}
            </p>
          )}
          {(result.explanationEn || result.explanationAr) && (
            <p className="mt-3 text-white/95" dir="auto">
              {localText(locale, result.explanationEn ?? '', result.explanationAr)}
            </p>
          )}
          {result.finished && Boolean(result.pointsEarned) && (
            <p className="mt-3 text-sm font-semibold">
              {t('games.coursePoints', { points: result.pointsEarned! })}
            </p>
          )}
          <Button variant="secondary" size="lg" className="mt-4" onClick={load} autoFocus>
            {result.finished ? t('games.seeScore') : t('games.next')}
          </Button>
        </div>
      )}
    </Container>
  );
}
