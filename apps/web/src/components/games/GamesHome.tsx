'use client';

import type { GameRoundDto, GamesHomeDto } from '@academy/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { GameBoard, GameStage } from './game-ui';
import { JoinForm } from './JoinGame';

/** /learn/{slug}/games: the course's quiz games (speed round, daily challenge, join a live game) and their boards. */
export function GamesHome({ slug }: { slug: string }) {
  return <RequireAuth>{() => <Home slug={slug} />}</RequireAuth>;
}

function Home({ slug }: { slug: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [data, setData] = useState<GamesHomeDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'SPEED' | 'DAILY' | null>(null);
  const fmt = new Intl.NumberFormat(intlLocale(locale));

  useEffect(() => {
    api<GamesHomeDto>(`/learn/${encodeURIComponent(slug)}/games`)
      .then(setData)
      .catch((err: unknown) =>
        setError(
          err instanceof ApiError && err.code === 'NOT_ENROLLED'
            ? t('games.notEnrolled')
            : errorMessage(err, t),
        ),
      );
  }, [slug, t]);

  const play = async (mode: 'SPEED' | 'DAILY') => {
    setBusy(mode);
    setError(null);
    try {
      const round = await api<GameRoundDto>(
        `/learn/${encodeURIComponent(slug)}/games/${mode.toLowerCase()}`,
        { method: 'POST' },
      );
      router.push(`/${locale}/learn/${slug}/games/round/${round.id}`);
    } catch (err) {
      setError(errorMessage(err, t));
      setBusy(null);
    }
  };

  if (!data)
    return error ? (
      <GameStage>
        <Container className="max-w-2xl py-10">
          <Alert tone="danger">{error}</Alert>
        </Container>
      </GameStage>
    ) : (
      <PageSpinner />
    );
  const title = locale === 'ar' ? data.course.titleAr || data.course.titleEn : data.course.titleEn;
  const daily = data.daily;

  return (
    <GameStage>
      <Container className="py-6 sm:py-10">
        <Link
          href={`/${locale}/learn/${slug}`}
          className="text-soft inline-flex min-h-11 items-center gap-1.5 text-sm hover:underline"
        >
          <span aria-hidden className="inline-block rtl:rotate-180">
            ←
          </span>
          {title}
        </Link>
        <div className="relative">
          <h1 className="g-rise mt-1 text-[2rem] text-white sm:text-[2.75rem]">
            {t('games.title')}{' '}
            <span aria-hidden className="g-float-idle inline-block">
              🎮
            </span>
          </h1>
          <p className="text-soft mt-2 max-w-2xl">{t('games.intro')}</p>
          <FloatingEmojis />
        </div>
        {data.canPlay && (
          <p className="glass g-pop mt-4 inline-flex flex-wrap items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold">
            <span aria-hidden className="g-flame">
              ⭐
            </span>
            {t('games.pointsToday', {
              points: fmt.format(data.pointsToday),
              cap: fmt.format(data.pointsCap),
            })}
            <span className="h-2 w-24 overflow-hidden rounded-full bg-white/15" aria-hidden>
              <span
                className="block h-full rounded-full bg-gradient-to-r from-[#16c6d8] via-[#72b97b] to-[#ff9912]"
                style={{
                  width: `${Math.min(100, (data.pointsToday / Math.max(1, data.pointsCap)) * 100)}%`,
                }}
              />
            </span>
          </p>
        )}

        {error && (
          <Alert tone="danger" className="mt-5">
            {error}
          </Alert>
        )}
        {!data.enabled ? (
          <Alert tone="info" className="mt-6 max-w-2xl">
            {t('games.notReady')}
          </Alert>
        ) : (
          <>
            {!data.canPlay && (
              <Alert tone="info" className="mt-5 max-w-2xl">
                {t('games.previewOnly')}
              </Alert>
            )}
            <div className="mt-6 grid gap-5 lg:grid-cols-3">
              <GameCard
                icon="⚡"
                glow="#16c6d8"
                title={t('games.speed.title')}
                text={t('games.speed.text', {
                  questions: data.speed.questions,
                  seconds: data.speed.seconds,
                })}
                facts={[
                  data.speed.best !== null
                    ? t('games.speed.best', { score: fmt.format(data.speed.best) })
                    : t('games.speed.noBest'),
                  t('games.speed.today', { count: data.speed.roundsToday }),
                ]}
              >
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => play('SPEED')}
                  loading={busy === 'SPEED'}
                  disabled={!data.canPlay || busy !== null}
                >
                  {data.speed.best !== null ? t('games.playAgain') : t('games.play')}
                </Button>
              </GameCard>

              <GameCard
                icon="🎯"
                glow="#e5a13a"
                title={t('games.daily.title')}
                text={t('games.daily.text', { questions: daily.questions })}
                facts={[
                  daily.streak > 0
                    ? t('games.daily.streak', { days: daily.streak })
                    : t('games.daily.noStreak'),
                  daily.round?.finished
                    ? t('games.daily.doneToday', {
                        score: fmt.format(daily.round.score),
                        right: daily.round.correctCount,
                        total: daily.questions,
                      })
                    : t('games.daily.newEveryDay'),
                ]}
              >
                {daily.round?.finished ? (
                  <p className="rounded-xl bg-white/15 px-4 py-3 text-center font-semibold">
                    {t('games.daily.comeBack')}
                  </p>
                ) : (
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={() => play('DAILY')}
                    loading={busy === 'DAILY'}
                    disabled={!data.canPlay || busy !== null}
                  >
                    {daily.round ? t('games.continue') : t('games.daily.play')}
                  </Button>
                )}
              </GameCard>

              <GameCard
                icon="🎮"
                glow="#ff7a3c"
                title={t('games.live.title')}
                text={t('games.live.text')}
                facts={[data.liveGame ? t('games.live.openNow') : t('games.live.noneNow')]}
              >
                <JoinForm initialPin={data.liveGame?.pin ?? ''} compact disabled={!data.canPlay} />
              </GameCard>
            </div>

            <div className="mt-8 grid gap-5 lg:grid-cols-2">
              <GameBoard
                title={t('games.daily.board')}
                rows={daily.board}
                empty={t('games.daily.boardEmpty')}
              />
              <GameBoard
                title={t('games.speed.board')}
                rows={data.speed.board}
                empty={t('games.speed.boardEmpty')}
              />
            </div>
            <p className="text-soft mt-3 text-xs">{t('games.boardNames')}</p>
          </>
        )}
      </Container>
    </GameStage>
  );
}

function GameCard({
  icon,
  glow,
  title,
  text,
  facts,
  children,
}: {
  icon: string;
  glow: string;
  title: string;
  text: string;
  facts: string[];
  children: React.ReactNode;
}) {
  return (
    <section
      className="glass glass-sheen g-pop group flex flex-col gap-4 rounded-3xl p-6 transition-transform duration-300 hover:-translate-y-1.5 motion-reduce:transition-none"
      style={{ boxShadow: `inset 0 1px 0 rgb(255 255 255 / 0.25), 0 18px 50px ${glow}33` }}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-14 place-items-center rounded-2xl text-3xl transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 motion-reduce:transition-none"
          style={{
            background: `linear-gradient(135deg, ${glow}, ${glow}55)`,
            boxShadow: `0 8px 24px ${glow}66`,
          }}
        >
          {icon}
        </span>
        <h2 className="text-xl text-white">{title}</h2>
      </div>
      <p className="text-soft">{text}</p>
      <ul className="space-y-1.5 text-sm">
        {facts.map((f) => (
          <li key={f} className="flex items-start gap-2">
            <span
              aria-hidden
              className="mt-2 size-1.5 shrink-0 rounded-full"
              style={{ background: glow }}
            />
            {f}
          </li>
        ))}
      </ul>
      <div className="mt-auto">{children}</div>
    </section>
  );
}

/** A few emojis drifting at the edge of the heading (decoration). */
function FloatingEmojis() {
  const items = [
    { e: '⚡', c: 'end-[8%] top-0', d: '0s' },
    { e: '🧠', c: 'end-[22%] top-10', d: '-1.2s' },
    { e: '🚀', c: 'end-[2%] top-16', d: '-2.1s' },
    { e: '🏆', c: 'end-[15%] -top-6', d: '-3s' },
  ];
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 hidden md:block">
      {items.map((x) => (
        <span
          key={x.e}
          className={`g-float-idle absolute text-4xl ${x.c}`}
          style={{ animationDelay: x.d }}
        >
          {x.e}
        </span>
      ))}
    </span>
  );
}
