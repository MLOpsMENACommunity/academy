'use client';

import {
  LIVE_GAME_QUESTIONS,
  LIVE_GAME_SECONDS,
  GAME_MIN_QUESTIONS,
  type LiveGameAction,
  type LiveHostDto,
} from '@academy/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonClass } from '@/components/ui/Button';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useFx } from './fx';
import {
  AnswerTiles,
  Countdown,
  GameStage,
  localText,
  Podium,
  questionText,
  tile,
  tileStyle,
  useCountdown,
} from './game-ui';
import { useLiveStream } from './live-stream';

/** Teaching → {course} → Games: how many questions the games have, and "Host a live game". */
export function LiveGameLauncher({ courseId }: { courseId: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pool, setPool] = useState<number | null>(null);
  const [questions, setQuestions] = useState<number>(LIVE_GAME_QUESTIONS.default);
  const [seconds, setSeconds] = useState<number>(LIVE_GAME_SECONDS.default);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = `/teach/courses/${encodeURIComponent(courseId)}/live-games`;

  useEffect(() => {
    api<{ poolSize: number }>(`${base}/pool`)
      .then((p) => {
        setPool(p.poolSize);
        setQuestions(
          Math.min(LIVE_GAME_QUESTIONS.default, Math.max(LIVE_GAME_QUESTIONS.min, p.poolSize)),
        );
      })
      .catch((err: unknown) => setError(errorMessage(err, t)));
  }, [base, t]);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const g = await api<LiveHostDto>(base, { method: 'POST', json: { questions, seconds } });
      router.push(`/${locale}/teach/courses/${courseId}/live/${g.id}`);
    } catch (err) {
      setError(errorMessage(err, t));
      setBusy(false);
    }
  };

  if (pool === null) return error ? <Alert tone="danger">{error}</Alert> : <PageSpinner />;
  const ready = pool >= GAME_MIN_QUESTIONS;
  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-xl">{t('games.host.title')}</h2>
        <p className="mt-1 text-sm text-body">{t('games.host.intro')}</p>
      </div>
      <p className="text-sm">{t('games.host.pool', { count: pool })}</p>
      {!ready ? (
        <Alert tone="info">{t('games.host.notReady', { min: GAME_MIN_QUESTIONS })}</Alert>
      ) : (
        <div className="space-y-4 rounded-card border border-line bg-card p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-semibold">{t('games.host.questions')}</span>
              <select
                value={questions}
                onChange={(e) => setQuestions(Number(e.target.value))}
                className="min-h-11 w-full rounded-lg border border-line bg-card px-3"
              >
                {[3, 5, 8, 10, 15, 20, 30]
                  .filter((n) => n <= Math.max(LIVE_GAME_QUESTIONS.min, pool))
                  .map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-semibold">{t('games.host.seconds')}</span>
              <select
                value={seconds}
                onChange={(e) => setSeconds(Number(e.target.value))}
                className="min-h-11 w-full rounded-lg border border-line bg-card px-3"
              >
                {[10, 15, 20, 30, 45, 60].map((n) => (
                  <option key={n} value={n}>
                    {t('games.host.secondsValue', { seconds: n })}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Button size="lg" onClick={start} loading={busy}>
            🎮 {t('games.host.start')}
          </Button>
          <p className="text-xs text-muted">{t('games.host.howItWorks')}</p>
        </div>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
    </div>
  );
}

/** /teach/courses/{id}/live/{gameId}: the host's big screen (share it in the session or put it on the projector). */
export function LiveHost({ courseId, gameId }: { courseId: string; gameId: string }) {
  return <RequireAuth>{() => <Host courseId={courseId} gameId={gameId} />}</RequireAuth>;
}

function Host({ courseId, gameId }: { courseId: string; gameId: string }) {
  const { locale, t } = useI18n();
  const base = `/teach/courses/${encodeURIComponent(courseId)}/live-games/${encodeURIComponent(gameId)}`;
  const { state: streamed, offsetMs } = useLiveStream<LiveHostDto>(`${base}/events`, base);
  const [acted, setActed] = useState<LiveHostDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');
  const [fx, fire] = useFx();
  const fired = useRef('');
  const fmt = new Intl.NumberFormat(intlLocale(locale));
  useEffect(() => setOrigin(window.location.origin), []);

  // The newer of what the stream pushed and what the last button returned.
  const state =
    acted && streamed
      ? new Date(acted.serverNow) > new Date(streamed.serverNow)
        ? acted
        : streamed
      : (streamed ?? acted);
  const deadline = state?.deadline ? new Date(state.deadline).getTime() : null;
  const msLeft = useCountdown(state?.status === 'QUESTION' ? deadline : null, -offsetMs);

  const act = async (action: LiveGameAction) => {
    setBusy(true);
    setError(null);
    try {
      setActed(await api<LiveHostDto>(`${base}/action`, { method: 'POST', json: { action } }));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const moment = state ? `${state.status}:${state.index}` : '';
  useEffect(() => {
    if (!state || fired.current === moment) return;
    fired.current = moment;
    if (state.status === 'REVEAL') fire('right');
    else if (state.status === 'ENDED') fire('win');
  }, [moment, state, fire]);

  if (!state) return <PageSpinner />;
  const joinUrl = `${origin}/${locale}/play?pin=${state.pin}`;
  const title = localText(locale, state.course.titleEn, state.course.titleAr);
  const q = state.question;
  const last = state.index + 1 >= state.total;

  return (
    <GameStage>
      {fx}
      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/${locale}/teach/courses/${courseId}?tab=games`}
            className="text-soft inline-flex min-h-11 items-center gap-1.5 text-sm hover:underline"
          >
            <span aria-hidden className="inline-block rtl:rotate-180">
              ←
            </span>
            {title}
          </Link>
          <span className="flex items-center gap-4 text-sm font-semibold">
            <span>
              {t('games.host.pinLabel')}{' '}
              <span className="tabular-nums" dir="ltr">
                {state.pin}
              </span>
            </span>
            <span key={state.players} className="g-pop glass rounded-full px-3 py-1">
              👥 {state.players}
            </span>
            {state.status !== 'ENDED' && (
              <Button variant="secondary" size="sm" onClick={() => act('END')} disabled={busy}>
                {t('games.host.end')}
              </Button>
            )}
          </span>
        </div>
        {error && (
          <Alert tone="danger" className="mt-3">
            {error}
          </Alert>
        )}

        {state.status === 'LOBBY' && (
          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1fr]">
            <section className="glass glass-sheen glass-strong relative rounded-3xl p-8 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/stickers/n7-i-love-mlops-mena.webp"
                alt=""
                width={96}
                height={96}
                className="g-float-idle absolute -top-8 end-4 drop-shadow-[0_10px_20px_rgb(0_0_0/0.4)]"
              />
              <p className="text-lg">{t('games.host.joinAt')}</p>
              <p className="mt-1 text-xl font-semibold break-all" dir="ltr">
                {origin.replace(/^https?:\/\//, '')}/{locale}/play
              </p>
              <p className="mt-6 text-lg">{t('games.host.withPin')}</p>
              <p className="mt-2 flex justify-center gap-2" dir="ltr">
                {state.pin.split('').map((d, i) => (
                  <span
                    key={i}
                    className="g-pop glass grid h-20 w-14 place-items-center rounded-2xl text-5xl font-black tabular-nums sm:h-24 sm:w-16 sm:text-6xl"
                    style={{ animationDelay: `${i * 90}ms` }}
                  >
                    {d}
                  </span>
                ))}
              </p>
              <button
                type="button"
                onClick={() => void navigator.clipboard?.writeText(joinUrl)}
                className="mt-6 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/25"
              >
                🔗 {t('games.host.copyLink')}
              </button>
            </section>
            <section className="glass flex flex-col rounded-3xl p-6">
              <div className="flex items-center justify-between gap-3">
                <h1 className="text-2xl text-white">
                  {t('games.host.players', { count: state.players })}
                </h1>
                <Button
                  size="lg"
                  onClick={() => act('START')}
                  loading={busy}
                  disabled={state.players === 0}
                >
                  ▶ {t('games.host.startGame')}
                </Button>
              </div>
              {state.players === 0 ? (
                <p className="text-soft mt-6 flex items-center gap-3">
                  <span aria-hidden className="g-float-idle inline-block text-3xl">
                    ⏳
                  </span>
                  {t('games.host.waitingPlayers')}
                </p>
              ) : (
                <ul className="mt-5 flex flex-wrap gap-2">
                  {state.names.map((n, i) => (
                    <li
                      key={`${n}-${i}`}
                      className="g-pop rounded-full border border-white/30 px-4 py-1.5 font-semibold text-white"
                      style={{ background: ['#0b8796', '#d14b16', '#b26f0a', '#2f8a3c'][i % 4] }}
                    >
                      <bdi>{n}</bdi>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {(state.status === 'QUESTION' || state.status === 'REVEAL') && q && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-soft text-sm font-semibold">
                {t('games.questionOf', { n: state.index + 1, total: state.total })}
              </p>
              <p className="text-sm font-semibold">
                {t('games.host.answered', { answered: state.answered, players: state.players })}
              </p>
            </div>
            <h1
              key={state.index}
              className="glass glass-sheen g-pop mt-3 rounded-3xl p-6 text-center text-2xl leading-relaxed text-white sm:text-3xl"
              dir="auto"
            >
              {questionText(locale, q)}
            </h1>
            {state.status === 'QUESTION' && msLeft !== null && (
              <div className="mt-4">
                <Countdown msLeft={msLeft} totalMs={state.seconds * 1000} size="lg" />
              </div>
            )}
            {state.status === 'REVEAL' && state.reveal && (
              <Distribution
                options={q.options.map((o) => o.id)}
                counts={state.reveal.counts}
                right={state.reveal.correctOptionIds}
              />
            )}
            <div className="mt-5">
              <AnswerTiles
                options={q.options}
                large
                marks={
                  state.reveal
                    ? Object.fromEntries(
                        q.options.map((o) => [
                          o.id,
                          state.reveal!.correctOptionIds.includes(o.id) ? 'right' : 'faded',
                        ]),
                      )
                    : undefined
                }
              />
            </div>
            {state.status === 'REVEAL' &&
              state.reveal &&
              (state.reveal.explanationEn || state.reveal.explanationAr) && (
                <p className="glass g-pop mt-4 rounded-2xl border-[#7ee28d]/60 p-4" dir="auto">
                  💡{' '}
                  {localText(locale, state.reveal.explanationEn ?? '', state.reveal.explanationAr)}
                </p>
              )}
            <div className="mt-6 flex flex-wrap items-start justify-between gap-6">
              {state.status === 'REVEAL' && (
                <ol className="min-w-64 flex-1 space-y-2">
                  {state.board.map((r, i) => (
                    <li
                      key={r.rank}
                      className="glass g-pop flex items-center gap-3 rounded-xl px-4 py-2"
                      style={{ animationDelay: `${i * 80}ms` }}
                    >
                      <span className="w-8 font-bold tabular-nums">
                        {r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}
                      </span>
                      <bdi className="flex-1 truncate font-semibold">{r.name}</bdi>
                      <span className="tabular-nums">{fmt.format(r.score)}</span>
                    </li>
                  ))}
                </ol>
              )}
              <div className="ms-auto">
                {state.status === 'QUESTION' ? (
                  <Button
                    size="lg"
                    variant="secondary"
                    onClick={() => act('REVEAL')}
                    loading={busy}
                  >
                    {t('games.host.showAnswer')}
                  </Button>
                ) : (
                  <Button size="lg" onClick={() => act('NEXT')} loading={busy}>
                    {last ? `🏆 ${t('games.host.podium')}` : `${t('games.next')} →`}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        {state.status === 'ENDED' && (
          <div className="mt-8 text-center">
            <h1 className="g-rise text-3xl text-white sm:text-5xl">🏆 {t('games.host.winners')}</h1>
            <div className="mt-10">
              <Podium rows={state.board} />
            </div>
            <p className="text-soft mt-8 text-sm">{t('games.host.pointsGiven')}</p>
            <Link
              href={`/${locale}/teach/courses/${courseId}?tab=games`}
              className={buttonClass('primary', 'lg', 'mt-6')}
            >
              {t('games.host.newGame')}
            </Link>
          </div>
        )}
      </div>
    </GameStage>
  );
}

function Distribution({
  options,
  counts,
  right,
}: {
  options: string[];
  counts: Record<string, number>;
  right: string[];
}) {
  const { t } = useI18n();
  const max = Math.max(1, ...options.map((id) => counts[id] ?? 0));
  return (
    <div className="mt-5 flex h-40 items-end justify-center gap-4" dir="ltr">
      {options.map((id, i) => {
        const n = counts[id] ?? 0;
        return (
          <div key={id} className="flex w-20 flex-col items-center gap-1">
            <span className="font-bold tabular-nums">{n}</span>
            <span
              className={`game-tile g-podium-bar w-full rounded-t-xl ${right.includes(id) ? '' : 'grayscale brightness-50'} transition-[height] duration-500 motion-reduce:transition-none`}
              style={
                {
                  ...tileStyle(i),
                  height: `${Math.max(6, (n / max) * 110)}px`,
                  '--delay': `${i * 0.1}s`,
                } as React.CSSProperties
              }
              aria-label={t('games.host.picked', { count: n })}
            />
            <span aria-hidden className="text-lg">
              {tile(i).shape}
              {right.includes(id) ? ' ✓' : ''}
            </span>
          </div>
        );
      })}
    </div>
  );
}
