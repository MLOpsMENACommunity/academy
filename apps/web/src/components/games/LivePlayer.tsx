'use client';

import { LIVE_POLL_LIMITS, type LiveGameStateDto, type LivePlayerDto } from '@academy/shared';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonClass } from '@/components/ui/Button';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { ShareResult } from '@/components/share/ShareResult';
import { useFx } from './fx';
import {
  AnswerTiles,
  Countdown,
  CountUp,
  GameStage,
  PollResults,
  Podium,
  questionText,
  TeamBadge,
  TeamBoard,
  TEAMS,
  tile,
  tileStyle,
  useCountdown,
} from './game-ui';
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
  const [fx, fire] = useFx();
  const fired = useRef('');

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

  // One burst per moment: joining, each revealed answer, and the end of the game.
  useEffect(() => {
    if (!state || !me) return;
    const key = `${state.status}:${state.index}`;
    if (fired.current === key) return;
    if (state.status === 'LOBBY') fire('join');
    else if (state.status === 'REVEAL') {
      const a = me.answer && me.answer.index === state.index ? me.answer : null;
      if (!a) return; // wait for my own answer to load
      if (a.correct) fire(me.streak >= 3 ? 'streak' : 'right', a.points ?? undefined);
      else fire('wrong');
    } else if (state.status === 'ENDED') fire(me.rank <= 3 ? 'win' : 'right');
    else return;
    fired.current = key;
  }, [state, me, fire]);

  const [ticks, setTicks] = useState<string[]>([]);
  useEffect(() => setTicks([]), [step]);
  const [pollText, setPollText] = useState('');

  const vote = async (body: { option: number } | { text: string }) => {
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      setMe(await api<LivePlayerDto>(`/live-games/${id}/poll`, { method: 'POST', json: body }));
      setPollText('');
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setSending(false);
    }
  };

  const pick = async (optionIds: string[]) => {
    if (!state || sending) return;
    setSending(true);
    setError(null);
    try {
      setMe(
        await api<LivePlayerDto>(`/live-games/${id}/answer`, {
          method: 'POST',
          json: { index: state.index, optionIds },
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
      <span className="flex min-w-0 items-center gap-2">
        <bdi className="truncate">{me.name}</bdi>
        {me.team !== null && (
          <span aria-hidden title={t(`games.teams.t${me.team}`)}>
            {TEAMS[me.team % TEAMS.length]!.emoji}
          </span>
        )}
      </span>
      <span className="flex items-center gap-3 tabular-nums">
        {state.index >= 0 && (
          <span className="text-soft">
            {t('games.questionOf', { n: state.index + 1, total: state.total })}
          </span>
        )}
        <span className="glass rounded-full px-3 py-1">
          ⭐ <CountUp value={me.score} />
        </span>
      </span>
    </div>
  );

  // ------------------------------------------------------------------ a quick poll or word cloud
  const poll = state.poll;
  if (poll) {
    const canAnswer = !poll.closed && !me.pollAnswered;
    return (
      <Shell fx={fx}>
        {header}
        <section className="glass g-pop mt-6 rounded-3xl p-5 sm:p-6">
          <p className="text-soft text-sm font-semibold">
            {poll.kind === 'POLL' ? `📊 ${t('games.poll.poll')}` : `☁️ ${t('games.poll.cloud')}`}
          </p>
          <h1 className="mt-2 text-xl leading-relaxed text-white" dir="auto">
            {poll.prompt}
          </h1>
          {canAnswer && poll.kind === 'POLL' && (
            <ul className="mt-5 grid gap-3">
              {poll.options.map((o, i) => (
                <li key={i}>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void vote({ option: i })}
                    style={tileStyle(i)}
                    className="game-tile flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 text-start text-lg font-bold"
                  >
                    <span
                      aria-hidden
                      className="grid size-9 place-items-center rounded-xl bg-white/20"
                    >
                      {tile(i).shape}
                    </span>
                    <span className="relative" dir="auto">
                      {o}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {canAnswer && poll.kind === 'WORDS' && (
            <form
              className="mt-5 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (pollText.trim()) void vote({ text: pollText });
              }}
            >
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">{t('games.poll.yourWord')}</span>
                <input
                  value={pollText}
                  maxLength={LIVE_POLL_LIMITS.word}
                  onChange={(e) => setPollText(e.target.value)}
                  dir="auto"
                  autoComplete="off"
                  className="min-h-14 w-full rounded-xl border-2 border-white/30 bg-white px-4 text-lg font-semibold text-fg focus:border-[#16c6d8] focus:outline-none"
                />
              </label>
              <Button
                type="submit"
                size="lg"
                className="w-full"
                loading={sending}
                disabled={!pollText.trim()}
              >
                {t('games.poll.send')}
              </Button>
            </form>
          )}
          {!canAnswer && (
            <div className="mt-5">
              <p role="status" className="mb-4 font-semibold">
                {me.pollAnswered ? `🙌 ${t('games.poll.thanks')}` : t('games.poll.closed')}
              </p>
              <PollResults poll={poll} />
            </div>
          )}
          <p className="text-soft mt-4 text-xs">
            {t('games.poll.answered', { count: poll.answered })}
          </p>
        </section>
        {error && (
          <Alert tone="danger" className="mt-4">
            {error}
          </Alert>
        )}
      </Shell>
    );
  }

  // ------------------------------------------------------------------ lobby
  if (state.status === 'LOBBY') {
    return (
      <Shell fx={fx}>
        {header}
        <div className="mt-16 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/stickers/c6-robot-headphones.webp"
            alt=""
            width={160}
            height={160}
            className="g-float-idle mx-auto drop-shadow-[0_12px_24px_rgb(0_0_0/0.4)]"
          />
          <h1 className="g-rise mt-6 text-3xl text-white">{t('games.player.youreIn')}</h1>
          <p className="text-soft mt-2">{t('games.player.seeName', { name: me.name })}</p>
          {me.team !== null && (
            <p className="g-pop mt-5">
              <span className="text-soft me-2 text-sm">{t('games.teams.yourTeam')}</span>
              <TeamBadge team={me.team} />
            </p>
          )}
          <p className="glass mx-auto mt-6 inline-block rounded-full px-4 py-2 text-sm">
            {t('games.player.waiting', { count: state.players })}
          </p>
        </div>
      </Shell>
    );
  }

  // ------------------------------------------------------------------ ended
  if (state.status === 'ENDED') {
    return (
      <Shell fx={fx}>
        {header}
        <div className="mt-8 text-center">
          <h1 className="g-rise text-3xl text-white">{t('games.player.gameOver')}</h1>
          <p className="mt-3 text-xl">
            {t('games.player.finalRank', { rank: me.rank, players: state.players })}
          </p>
          <p className="mt-2 text-5xl font-black text-[#ffe08a] tabular-nums">
            <CountUp value={me.score} start={0} ms={1400} />
          </p>
          <p className="text-soft mt-1 text-sm">
            {t('games.player.rightAnswers', { right: me.correct, total: state.total })}
          </p>
        </div>
        <div className="mt-10">
          <Podium rows={state.board} />
        </div>
        {state.teamBoard.length > 0 && (
          <div className="mt-8">
            <TeamBoard rows={state.teamBoard} />
          </div>
        )}
        {me.score > 0 && (
          <div className="glass mt-8 rounded-2xl p-5">
            <ShareResult
              kind="LIVE"
              sourceId={gameId}
              caption={t('share.caption.live', {
                rank: me.rank,
                players: state.players,
                course: locale === 'ar' ? state.course.titleAr || state.course.titleEn : state.course.titleEn,
              })}
            />
          </div>
        )}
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
      <GameStage>
        {fx}
        <div
          className={`min-h-[calc(100dvh-4rem)] px-4 py-6 ${right ? 'bg-[#2f8a3c]/35' : 'bg-[#b4232f]/30'}`}
        >
          <div className="mx-auto max-w-md">
            <div className="flex items-center justify-between gap-3 text-sm font-semibold">
              <bdi className="truncate">{me.name}</bdi>
              <span className="glass rounded-full px-3 py-1 tabular-nums">
                ⭐ <CountUp value={me.score} />
              </span>
            </div>
            <div role="status" className="glass g-pop mt-12 rounded-3xl p-8 text-center">
              <p
                aria-hidden
                className={`mx-auto grid size-24 place-items-center rounded-full text-6xl font-black ${right ? 'bg-[#7ee28d] text-[#174f20]' : 'bg-white/20'}`}
              >
                {right ? '✓' : answer ? '✗' : '⏰'}
              </p>
              <h1 className="mt-5 text-4xl text-white">
                {right ? t('games.correct') : answer ? t('games.wrong') : t('games.timeUp')}
              </h1>
              {right && (
                <p className="g-pop mt-3 text-4xl font-black text-[#ffe08a] tabular-nums" dir="ltr">
                  +{fmt.format(answer?.points ?? 0)}
                </p>
              )}
              {me.streak > 1 && (
                <p className="mt-3 text-lg font-semibold">
                  <span aria-hidden className="g-flame">
                    🔥
                  </span>{' '}
                  {t('games.streakNow', { count: me.streak })}
                </p>
              )}
              <p className="mt-8 inline-block rounded-full bg-black/25 px-5 py-2 text-lg font-semibold">
                {t('games.player.rankNow', { rank: me.rank })}
              </p>
            </div>
            {state.teamBoard.length > 0 && (
              <div className="mt-6">
                <TeamBoard rows={state.teamBoard} />
              </div>
            )}
          </div>
        </div>
      </GameStage>
    );
  }

  // ------------------------------------------------------------------ a question
  return (
    <Shell fx={fx}>
      {header}
      {lost && (
        <p role="status" className="mt-2 text-xs text-[#ffd18a]">
          {t('games.reconnecting')}
        </p>
      )}
      {q && (
        <>
          <h1
            key={state.index}
            className="glass g-pop mt-5 rounded-3xl p-5 text-lg leading-relaxed font-semibold text-white sm:text-xl"
            dir="auto"
          >
            {questionText(locale, q)}
          </h1>
          {msLeft !== null && (
            <div className="mt-3">
              <Countdown msLeft={msLeft} totalMs={state.seconds * 1000} />
            </div>
          )}
          {answer ? (
            <div role="status" className="mt-10 text-center">
              <p aria-hidden className="g-float-idle text-6xl">
                ⏳
              </p>
              <p className="mt-4 text-xl font-semibold">{t('games.player.locked')}</p>
              <p className="text-soft mt-1 text-sm">
                {t('games.player.answered', { answered: state.answered, players: state.players })}
              </p>
            </div>
          ) : (
            <div className="mt-5">
              {q.kind === 'MULTIPLE' && (
                <p className="text-soft mb-3 text-sm font-semibold">☑️ {t('games.pickAll')}</p>
              )}
              <AnswerTiles
                options={q.options}
                onPick={(o) =>
                  q.kind === 'MULTIPLE'
                    ? setTicks((x) => (x.includes(o) ? x.filter((y) => y !== o) : [...x, o]))
                    : void pick([o])
                }
                disabled={sending || msLeft === 0}
                large
                selected={q.kind === 'MULTIPLE' ? ticks : undefined}
              />
              {q.kind === 'MULTIPLE' && (
                <Button
                  size="lg"
                  className="mt-4 w-full"
                  loading={sending}
                  disabled={!ticks.length || msLeft === 0}
                  onClick={() => void pick(ticks)}
                >
                  {t('games.submit')}
                </Button>
              )}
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

function Shell({ children, fx }: { children: React.ReactNode; fx?: React.ReactNode }) {
  return (
    <GameStage>
      {fx}
      <div className="mx-auto max-w-xl px-4 py-6">{children}</div>
    </GameStage>
  );
}
