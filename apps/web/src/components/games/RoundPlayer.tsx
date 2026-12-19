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
import { ShareResult } from '@/components/share/ShareResult';
import { useFx } from './fx';
import {
  AnswerTiles,
  Countdown,
  CountUp,
  GameStage,
  localText,
  questionText,
  useCountdown,
} from './game-ui';

/** /learn/{slug}/games/round/{id}: one solo round (speed round or daily challenge), a question at a time. */
export function RoundPlayer({ slug, roundId }: { slug: string; roundId: string }) {
  return <RequireAuth>{() => <Round slug={slug} roundId={roundId} />}</RequireAuth>;
}

function Round({ slug, roundId }: { slug: string; roundId: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [round, setRound] = useState<GameRoundDto | null>(null);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [picked, setPicked] = useState<string[] | null>(null);
  /** Multiple select: ticked but not sent yet. */
  const [ticks, setTicks] = useState<string[]>([]);
  const [result, setResult] = useState<GameAnswerResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(false);
  const sending = useRef(false);
  const [fx, fire] = useFx();
  const celebrated = useRef(false);
  const fmt = new Intl.NumberFormat(intlLocale(locale));
  const back = `/${locale}/learn/${slug}/games`;

  const load = useCallback(() => {
    setResult(null);
    setPicked(null);
    setTicks([]);
    api<GameRoundDto>(`/games/rounds/${encodeURIComponent(roundId)}`)
      .then((r) => {
        setRound(r);
        setEndsAt(r.msLeft !== null ? Date.now() + r.msLeft : null);
      })
      .catch((err: unknown) => setError(errorMessage(err, t)));
  }, [roundId, t]);
  useEffect(load, [load]);

  const send = useCallback(
    async (ids: string[] | 'none') => {
      if (sending.current || result) return;
      sending.current = true;
      setPicked(ids === 'none' ? ['none'] : ids);
      try {
        const r = await api<GameAnswerResultDto>(
          `/games/rounds/${encodeURIComponent(roundId)}/answer`,
          { method: 'POST', json: ids === 'none' ? { optionId: 'none' } : { optionIds: ids } },
        );
        setResult(r);
        setEndsAt(null);
        if (r.correct) fire(r.streak >= 3 ? 'streak' : 'right', r.points);
        else fire('wrong');
        setRound((x) => (x ? { ...x, score: r.score, streak: r.streak } : x));
      } catch (err) {
        setError(errorMessage(err, t));
      } finally {
        sending.current = false;
      }
    },
    [roundId, result, t, fire],
  );

  const msLeft = useCountdown(endsAt);
  // Time's up: the server counts it as a miss.
  useEffect(() => {
    if (msLeft === 0 && !result && round && !round.finished) void send('none');
  }, [msLeft, result, round, send]);

  // The final screen: a big celebration once.
  const done = Boolean(round?.finished && !result);
  useEffect(() => {
    if (!done || !round || celebrated.current) return;
    celebrated.current = true;
    window.scrollTo({ top: 0 });
    if (round.correctCount === round.total) fire('perfect');
    else if (round.correctCount >= round.total / 2) fire('win');
  }, [done, round, fire]);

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
      <GameStage>
        <Container className="max-w-2xl py-10">
          <Alert tone="danger">{error}</Alert>
          <Link href={back} className={buttonClass('secondary', 'md', 'mt-4')}>
            {t('games.backToGames')}
          </Link>
        </Container>
      </GameStage>
    );
  }
  if (!round) return <PageSpinner />;
  const modeTitle = t(round.mode === 'DAILY' ? 'games.daily.title' : 'games.speed.title');

  // ------------------------------------------------------------------ finished
  if (round.finished && !result) {
    const perfect = round.correctCount === round.total;
    return (
      <GameStage>
        {fx}
        <Container className="max-w-xl py-10 text-center">
          <p className="text-soft text-sm font-semibold">{modeTitle}</p>
          <p aria-hidden className="g-pop mt-4 text-7xl">
            <span className="g-float-idle inline-block">
              {perfect ? '🏆' : round.correctCount >= round.total / 2 ? '🎉' : '💪'}
            </span>
          </p>
          <h1 className="g-rise mt-4 text-3xl text-white sm:text-4xl">
            {t('games.finished.title')}
          </h1>
          <p className="mt-3 text-6xl font-black text-[#ffe08a] tabular-nums drop-shadow-[0_6px_24px_rgb(255_200_80/0.45)]">
            <CountUp value={round.score} start={0} ms={1400} />
          </p>
          <dl className="mx-auto mt-8 grid max-w-sm grid-cols-2 gap-3 text-sm">
            <div className="glass g-pop rounded-2xl p-4" style={{ animationDelay: '200ms' }}>
              <dt className="text-soft">{t('games.finished.right')}</dt>
              <dd className="mt-1 text-2xl font-bold">
                {round.correctCount}/{round.total}
              </dd>
            </div>
            <div className="glass g-pop rounded-2xl p-4" style={{ animationDelay: '350ms' }}>
              <dt className="text-soft">{t('games.finished.bestStreak')}</dt>
              <dd className="mt-1 text-2xl font-bold">
                <span aria-hidden className="g-flame">
                  🔥
                </span>{' '}
                {round.bestStreak}
              </dd>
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
          {round.correctCount < round.total && (
            <p className="mt-6">
              <Link href={`/${locale}/profile?tab=review`} className="font-semibold text-[#9fdde6] underline">
                {t('review.fromResult')}
              </Link>
            </p>
          )}
          {round.score > 0 && (
            <div className="glass mt-8 rounded-2xl p-5">
              <ShareResult
                kind={round.mode === 'DAILY' ? 'DAILY' : 'SPEED'}
                sourceId={roundId}
                caption={t(round.mode === 'DAILY' ? 'share.caption.daily' : 'share.caption.speed', {
                  score: fmt.format(round.score),
                })}
              />
            </div>
          )}
        </Container>
      </GameStage>
    );
  }

  // ------------------------------------------------------------------ a question, or its result
  const q = round.question;
  const marks: Record<string, 'picked' | 'right' | 'wrong' | 'faded'> = {};
  if (q && result)
    for (const o of q.options)
      marks[o.id] = result.correctOptionIds.includes(o.id)
        ? 'right'
        : picked?.includes(o.id)
          ? 'wrong'
          : 'faded';
  else if (picked) for (const id of picked) marks[id] = 'picked';
  const multi = q?.kind === 'MULTIPLE';

  return (
    <GameStage>
      {fx}
      <Container className="max-w-3xl py-6 sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link
            href={back}
            className="text-soft inline-flex min-h-11 items-center gap-1.5 hover:underline"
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
            {round.streak > 1 && (
              <span
                key={round.streak}
                className="g-pop glass rounded-full px-3 py-1 text-[#ffd18a]"
              >
                <span aria-hidden className="g-flame">
                  🔥
                </span>{' '}
                {round.streak}
              </span>
            )}
            <span className="glass rounded-full px-3 py-1 tabular-nums">
              ⭐ <CountUp value={round.score} />
            </span>
          </span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/12" aria-hidden>
          <span
            className="block h-full rounded-full bg-gradient-to-r from-[#16c6d8] via-[#72b97b] to-[#ff9912] transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${(round.index / round.total) * 100}%` }}
          />
        </div>

        {q && (
          <>
            <h1
              key={round.index}
              className="glass glass-sheen g-pop mt-6 rounded-3xl p-5 text-xl leading-relaxed font-semibold text-white sm:p-7 sm:text-2xl"
              dir="auto"
            >
              {questionText(locale, q)}
            </h1>
            {!result && msLeft !== null && (
              <div className="mt-4">
                <Countdown msLeft={msLeft} totalMs={round.seconds * 1000} />
              </div>
            )}
            <div className="mt-6">
              {multi && !result && (
                <p className="text-soft mb-3 text-sm font-semibold">☑️ {t('games.pickAll')}</p>
              )}
              <AnswerTiles
                options={q.options}
                onPick={(id) =>
                  multi
                    ? setTicks((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))
                    : void send([id])
                }
                disabled={Boolean(picked) || Boolean(result)}
                marks={marks}
                selected={multi && !picked ? ticks : undefined}
              />
              {multi && !result && (
                <Button
                  size="lg"
                  className="mt-4 w-full sm:w-auto"
                  disabled={!ticks.length || Boolean(picked)}
                  onClick={() => void send(ticks)}
                >
                  {t('games.submit')}
                </Button>
              )}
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
            className={`glass g-pop mt-6 rounded-3xl border-2 p-5 sm:p-6 ${result.correct ? 'border-[#7ee28d]/80 bg-[#174f20]/60' : 'border-[#ff8a8a]/70 bg-[#7d1a1a]/55'}`}
          >
            <p className="text-2xl font-bold text-white">
              {result.correct
                ? `✓ ${t('games.correct')}`
                : picked?.[0] === 'none'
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
                <span aria-hidden className="g-flame">
                  🔥
                </span>{' '}
                {t('games.streakNow', { count: result.streak })}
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
    </GameStage>
  );
}
