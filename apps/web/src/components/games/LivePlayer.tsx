'use client';

import type { LiveGameStateDto, LivePlayerDto } from '@academy/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Alert } from '@/components/ui/Alert';
import { buttonClass } from '@/components/ui/Button';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { AnswerTiles, Countdown, Podium, questionText, useCountdown } from './game-ui';
import { useLiveStream } from './live-stream';

type PlayerState = LiveGameStateDto & { me: LivePlayerDto };

/** /play/{gameId}: a student's phone in a live game. The question is on their screen too (for online sessions). */
export function LivePlayer({ gameId }: { gameId: string }) {
  return <RequireAuth>{() => <Player gameId={gameId} />}</RequireAuth>;
}

function Player({ gameId }: { gameId: string }) {
  const { locale, t } = useI18n();
  const id = encodeURIComponent(gameId);
  const { state, offsetMs, lost } = useLiveStream<LiveGameStateDto>(
    `/live-games/${id}/events`,
    `/live-games/${id}`,
  );
  const [me, setMe] = useState<LivePlayerDto | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const fmt = new Intl.NumberFormat(intlLocale(locale));

  // My own score and answer: once at the start and whenever the game moves on (not on every answer counter).
  const loadMe = useCallback(() => {
    api<PlayerState>(`/live-games/${id}`)
      .then((s) => setMe(s.me))
      .catch((err: unknown) =>
        err instanceof ApiError && err.status === 404 ? setMissing(true) : undefined,
      );
  }, [id]);
  const step = state ? `${state.status}:${state.index}` : '';
  useEffect(() => {
    if (step) loadMe();
  }, [step, loadMe]);

  const deadline = state?.deadline ? new Date(state.deadline).getTime() : null;
  const msLeft = useCountdown(state?.status === 'QUESTION' ? deadline : null, -offsetMs);

  const pick = async (optionId: string) => {
    if (!state || sending) return;
    setSending(true);
    setError(null);
    try {
      setMe(
        await api<LivePlayerDto>(`/live-games/${id}/answer`, {
          method: 'POST',
          json: { index: state.index, optionId },
        }),
      );
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setSending(false);
    }
  };

  if (missing) {
    return (
      <Shell>
        <Alert tone="warning">{t('auth.errors.LIVE_GAME_NOT_FOUND')}</Alert>
        <Link href={`/${locale}/play`} className={buttonClass('primary', 'lg', 'mt-4')}>
          {t('games.join.title')}
        </Link>
      </Shell>
    );
  }
  if (!state || !me) return <PageSpinner />;

  const answer = me.answer && me.answer.index === state.index ? me.answer : null;
  const header = (
    <div className="flex items-center justify-between gap-3 text-sm font-semibold">
      <bdi className="truncate">{me.name}</bdi>
      <span className="flex items-center gap-3 tabular-nums">
        {state.index >= 0 && (
          <span className="text-muted">
            {t('games.questionOf', { n: state.index + 1, total: state.total })}
          </span>
        )}
        <span>⭐ {fmt.format(me.score)}</span>
      </span>
    </div>
  );

  // ------------------------------------------------------------------ lobby
  if (state.status === 'LOBBY') {
    return (
      <Shell>
        {header}
        <div className="mt-16 text-center">
          <p aria-hidden className="text-6xl motion-safe:animate-bounce">
            🎮
          </p>
          <h1 className="mt-6 text-3xl">{t('games.player.youreIn')}</h1>
          <p className="mt-2 text-body">{t('games.player.seeName', { name: me.name })}</p>
          <p className="mt-6 text-sm text-muted">
            {t('games.player.waiting', { count: state.players })}
          </p>
        </div>
      </Shell>
    );
  }

  // ------------------------------------------------------------------ ended
  if (state.status === 'ENDED') {
    return (
      <Shell>
        {header}
        <div className="mt-8 text-center">
          <h1 className="text-3xl">{t('games.player.gameOver')}</h1>
          <p className="mt-3 text-xl">
            {t('games.player.finalRank', { rank: me.rank, players: state.players })}
          </p>
          <p className="mt-1 text-4xl font-bold text-primary tabular-nums">
            {fmt.format(me.score)}
          </p>
          <p className="mt-1 text-sm text-muted">
            {t('games.player.rightAnswers', { right: me.correct, total: state.total })}
          </p>
        </div>
        <div className="mt-10">
          <Podium rows={state.board} />
        </div>
        <Link
          href={`/${locale}/learn/${state.course.slug}/games`}
          className={buttonClass('secondary', 'lg', 'mt-10 w-full')}
        >
          {t('games.backToGames')}
        </Link>
      </Shell>
    );
  }

  const q = state.question;
  // ------------------------------------------------------------------ the answer is shown
  if (state.status === 'REVEAL') {
    const right = answer?.correct === true;
    return (
      <div
        className={`min-h-[calc(100dvh-4rem)] px-4 py-6 text-white ${right ? 'bg-[#237a0b]' : 'bg-[#c8102e]'}`}
      >
        <div className="mx-auto max-w-md">
          <div className="flex items-center justify-between gap-3 text-sm font-semibold">
            <bdi className="truncate">{me.name}</bdi>
            <span className="tabular-nums">⭐ {fmt.format(me.score)}</span>
          </div>
          <div
            role="status"
            className="mt-16 text-center motion-safe:animate-[a-card-in_300ms_ease-out]"
          >
            <p aria-hidden className="text-7xl">
              {right ? '✓' : answer ? '✗' : '⏰'}
            </p>
            <h1 className="mt-4 text-4xl text-white">
              {right ? t('games.correct') : answer ? t('games.wrong') : t('games.timeUp')}
            </h1>
            {right && (
              <p className="mt-3 text-3xl font-bold tabular-nums" dir="ltr">
                +{fmt.format(answer?.points ?? 0)}
              </p>
            )}
            {me.streak > 1 && (
              <p className="mt-3 text-lg font-semibold">
                🔥 {t('games.streakNow', { count: me.streak })}
              </p>
            )}
            <p className="mt-8 inline-block rounded-full bg-black/20 px-5 py-2 text-lg font-semibold">
              {t('games.player.rankNow', { rank: me.rank })}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------ a question
  return (
    <Shell>
      {header}
      {lost && (
        <p role="status" className="mt-2 text-xs text-warning">
          {t('games.reconnecting')}
        </p>
      )}
      {q && (
        <>
          <h1 className="mt-5 text-lg leading-relaxed font-semibold sm:text-xl" dir="auto">
            {questionText(locale, q)}
          </h1>
          {msLeft !== null && (
            <div className="mt-3">
              <Countdown msLeft={msLeft} totalMs={state.seconds * 1000} />
            </div>
          )}
          {answer ? (
            <div role="status" className="mt-10 text-center">
              <p aria-hidden className="text-5xl motion-safe:animate-pulse">
                ⏳
              </p>
              <p className="mt-4 text-xl font-semibold">{t('games.player.locked')}</p>
              <p className="mt-1 text-sm text-muted">
                {t('games.player.answered', { answered: state.answered, players: state.players })}
              </p>
            </div>
          ) : (
            <div className="mt-5">
              <AnswerTiles
                options={q.options}
                onPick={(o) => void pick(o)}
                disabled={sending || msLeft === 0}
                large
              />
            </div>
          )}
          {error && (
            <Alert tone="danger" className="mt-4">
              {error}
            </Alert>
          )}
        </>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-xl px-4 py-6">{children}</div>;
}
