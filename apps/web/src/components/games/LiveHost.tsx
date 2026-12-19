'use client';

import {
  LIVE_GAME_QUESTIONS,
  LIVE_GAME_SECONDS,
  LIVE_GAME_TEAMS,
  LIVE_POLL_LIMITS,
  type LiveGameSummaryDto,
  type LivePollCreateInput,
  type LivePollDto,
  type LiveReportRowDto,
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
  PollResults,
  TeamBoard,
  TEAMS,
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
  const [teams, setTeams] = useState<number>(0);
  const [past, setPast] = useState<LiveGameSummaryDto[]>([]);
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
    api<LiveGameSummaryDto[]>(base)
      .then(setPast)
      .catch(() => undefined);
  }, [base, t]);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const g = await api<LiveHostDto>(base, {
        method: 'POST',
        json: { questions, seconds, teams },
      });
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
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block font-semibold">{t('games.teams.mode')}</span>
              <select
                value={teams}
                onChange={(e) => setTeams(Number(e.target.value))}
                className="min-h-11 w-full rounded-lg border border-line bg-card px-3"
              >
                {LIVE_GAME_TEAMS.map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? t('games.teams.none') : t('games.teams.count', { count: n })}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-muted">{t('games.teams.modeHint')}</span>
            </label>
          </div>
          <Button size="lg" onClick={start} loading={busy}>
            🎮 {t('games.host.start')}
          </Button>
          <p className="text-xs text-muted">{t('games.host.howItWorks')}</p>
        </div>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
      {past.length > 0 && (
        <section className="rounded-card border border-line bg-card p-5">
          <h3 className="text-lg">{t('games.host.pastGames')}</h3>
          <ul className="mt-3 divide-y divide-line text-sm">
            {past.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span>
                  {new Intl.DateTimeFormat(intlLocale(locale), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(g.createdAt))}
                  <span className="ms-3 text-muted">
                    {t('games.host.pastSummary', { players: g.players, questions: g.questions })}
                    {g.teams > 0 && ` · ${t('games.teams.count', { count: g.teams })}`}
                  </span>
                </span>
                <Link
                  href={`/${locale}/teach/courses/${courseId}/live/${g.id}`}
                  className="font-semibold text-primary hover:underline"
                >
                  {g.status === 'ENDED' ? t('games.host.openReport') : t('games.host.openGame')}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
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

  const send = async (path: string, json: object) => {
    setBusy(true);
    setError(null);
    try {
      setActed(await api<LiveHostDto>(`${base}/${path}`, { method: 'POST', json }));
      return true;
    } catch (err) {
      setError(errorMessage(err, t));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const [composer, setComposer] = useState<'POLL' | 'WORDS' | null>(null);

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

        {state.poll && (
          <PollPanel
            poll={state.poll}
            busy={busy}
            onAction={(action, word) => void send('poll/action', { action, word })}
          />
        )}

        {!state.poll && (state.status === 'LOBBY' || state.status === 'REVEAL') && (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <span className="text-soft text-sm">{t('games.poll.between')}</span>
            <Button variant="secondary" size="sm" onClick={() => setComposer('POLL')}>
              📊 {t('games.poll.newPoll')}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setComposer('WORDS')}>
              ☁️ {t('games.poll.newCloud')}
            </Button>
          </div>
        )}
        {composer && !state.poll && (
          <PollComposer
            kind={composer}
            busy={busy}
            onCancel={() => setComposer(null)}
            onOpen={async (input) => {
              if (await send('poll', input)) setComposer(null);
            }}
          />
        )}

        {!state.poll && state.status === 'LOBBY' && (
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
                      key={`${n.name}-${i}`}
                      className="g-pop rounded-full border border-white/30 px-4 py-1.5 font-semibold text-white"
                      style={{
                        background:
                          n.team !== null ? TEAMS[n.team % TEAMS.length]!.colour : tile(i).tint,
                      }}
                    >
                      {n.team !== null && (
                        <span aria-hidden className="me-1.5">
                          {TEAMS[n.team % TEAMS.length]!.emoji}
                        </span>
                      )}
                      <bdi>{n.name}</bdi>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {!state.poll && (state.status === 'QUESTION' || state.status === 'REVEAL') && q && (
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
            {state.status === 'REVEAL' && state.teamBoard.length > 0 && (
              <div className="mt-6">
                <TeamBoard rows={state.teamBoard} />
              </div>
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
            {state.teamBoard.length > 0 && (
              <div className="mx-auto mt-10 max-w-xl text-start">
                <TeamBoard rows={state.teamBoard} />
              </div>
            )}
            <p className="text-soft mt-8 text-sm">{t('games.host.pointsGiven')}</p>
            {state.report && state.report.length > 0 && <Report rows={state.report} />}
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

/** The host types a quick poll (2-4 options) or a word-cloud question and puts it on every screen. */
function PollComposer({
  kind,
  busy,
  onOpen,
  onCancel,
}: {
  kind: 'POLL' | 'WORDS';
  busy: boolean;
  onOpen: (input: LivePollCreateInput) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [prompt, setPrompt] = useState('');
  const [options, setOptions] = useState(['', '']);
  const filled = options.map((o) => o.trim()).filter(Boolean);
  const ready = prompt.trim() && (kind === 'WORDS' || filled.length >= 2);
  const field =
    'min-h-11 w-full rounded-xl border border-white/30 bg-white px-3 text-fg focus:border-[#16c6d8] focus:outline-none';
  return (
    <form
      className="glass g-pop mt-4 max-w-2xl space-y-3 rounded-3xl p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        onOpen(
          kind === 'POLL'
            ? { kind, prompt: prompt.trim(), options: filled }
            : { kind, prompt: prompt.trim() },
        );
      }}
    >
      <h2 className="text-lg text-white">
        {kind === 'POLL' ? `📊 ${t('games.poll.newPoll')}` : `☁️ ${t('games.poll.newCloud')}`}
      </h2>
      <label className="block text-sm">
        <span className="mb-1 block font-semibold">{t('games.poll.question')}</span>
        <input
          value={prompt}
          maxLength={LIVE_POLL_LIMITS.prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={kind === 'POLL' ? t('games.poll.pollExample') : t('games.poll.cloudExample')}
          dir="auto"
          className={field}
        />
      </label>
      {kind === 'POLL' && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">{t('games.poll.options')}</legend>
          {options.map((o, i) => (
            <input
              key={i}
              value={o}
              maxLength={LIVE_POLL_LIMITS.option}
              aria-label={t('games.poll.optionN', { n: i + 1 })}
              onChange={(e) => setOptions((x) => x.map((y, j) => (j === i ? e.target.value : y)))}
              dir="auto"
              className={field}
            />
          ))}
          {options.length < LIVE_POLL_LIMITS.options && (
            <button
              type="button"
              onClick={() => setOptions((x) => [...x, ''])}
              className="text-sm font-semibold text-[#7fe3ee] hover:underline"
            >
              + {t('games.poll.addOption')}
            </button>
          )}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy} disabled={!ready}>
          {t('games.poll.open')}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          {t('games.poll.cancel')}
        </Button>
      </div>
    </form>
  );
}

/** The poll or word cloud on the big screen, with its live results. */
function PollPanel({
  poll,
  busy,
  onAction,
}: {
  poll: LivePollDto;
  busy: boolean;
  onAction: (action: 'CLOSE' | 'CLEAR' | 'HIDE_WORD', word?: string) => void;
}) {
  const { t } = useI18n();
  return (
    <section className="glass glass-sheen g-pop mt-6 rounded-3xl p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-soft font-semibold">
          {poll.kind === 'POLL' ? `📊 ${t('games.poll.poll')}` : `☁️ ${t('games.poll.cloud')}`}
        </p>
        <p key={poll.answered} className="g-pop glass rounded-full px-3 py-1 text-sm font-semibold">
          {t('games.poll.answered', { count: poll.answered })}
        </p>
      </div>
      <h1 className="mt-3 text-2xl leading-relaxed text-white sm:text-4xl" dir="auto">
        {poll.prompt}
      </h1>
      <div className="mt-8 min-h-40">
        <PollResults
          poll={poll}
          onHide={poll.kind === 'WORDS' ? (word) => onAction('HIDE_WORD', word) : undefined}
        />
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        {!poll.closed && (
          <Button variant="secondary" onClick={() => onAction('CLOSE')} loading={busy}>
            {t('games.poll.close')}
          </Button>
        )}
        <Button onClick={() => onAction('CLEAR')} loading={busy}>
          {t('games.poll.backToGame')} →
        </Button>
      </div>
    </section>
  );
}

/** After the game: every question with how many got it right, the most missed first. */
function Report({ rows }: { rows: LiveReportRowDto[] }) {
  const { locale, t } = useI18n();
  return (
    <section className="glass mx-auto mt-10 max-w-3xl rounded-3xl p-5 text-start sm:p-6">
      <h2 className="text-xl text-white">🔍 {t('games.report.title')}</h2>
      <p className="text-soft mt-1 text-sm">{t('games.report.intro')}</p>
      <ol className="mt-4 space-y-3">
        {rows.map((r) => {
          const share = r.answered ? Math.round((r.right / r.answered) * 100) : 0;
          const tone = share < 50 ? '#ff8a8a' : share < 75 ? '#ffd166' : '#7ee28d';
          return (
            <li key={r.index} className="rounded-2xl bg-white/6 p-4">
              <div className="flex items-start justify-between gap-4">
                <p className="font-semibold" dir="auto">
                  <span className="text-soft me-2 tabular-nums">Q{r.index + 1}</span>
                  {localText(locale, r.promptEn, r.promptAr)}
                </p>
                <span className="shrink-0 text-lg font-black tabular-nums" style={{ color: tone }}>
                  {share}%
                </span>
              </div>
              <span className="mt-2 block h-2 overflow-hidden rounded-full bg-white/10">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${share}%`, background: tone }}
                />
              </span>
              <p className="text-soft mt-2 text-sm">
                {t('games.report.right', { right: r.right, answered: r.answered })}
                {r.topWrong && (
                  <>
                    {' · '}
                    {t('games.report.topWrong', { count: r.topWrong.count })}{' '}
                    <q dir="auto" className="text-white">
                      {localText(locale, r.topWrong.labelEn, r.topWrong.labelAr)}
                    </q>
                  </>
                )}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
