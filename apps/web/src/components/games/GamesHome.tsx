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
import { GameBoard } from './game-ui';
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
      <Container className="max-w-2xl py-10">
        <Alert tone="danger">{error}</Alert>
      </Container>
    ) : (
      <PageSpinner />
    );
  const title = locale === 'ar' ? data.course.titleAr || data.course.titleEn : data.course.titleEn;
  const daily = data.daily;

  return (
    <Container className="py-6 sm:py-10">
      <Link
        href={`/${locale}/learn/${slug}`}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:underline"
      >
        <span aria-hidden className="inline-block rtl:rotate-180">
          ←
        </span>
        {title}
      </Link>
      <h1 className="mt-1 text-[1.75rem] sm:text-[2.25rem]">{t('games.title')}</h1>
      <p className="mt-2 max-w-2xl text-body">{t('games.intro')}</p>
      {data.canPlay && (
        <p className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-full bg-primary-soft px-4 py-1.5 text-sm font-semibold text-primary">
          ⭐{' '}
          {t('games.pointsToday', {
            points: fmt.format(data.pointsToday),
            cap: fmt.format(data.pointsCap),
          })}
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
              tone="from-[#1368ce] to-[#0b3d91]"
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
              tone="from-[#a86b00] to-[#6b4400]"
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
                <p className="rounded-lg bg-white/15 px-4 py-3 text-center font-semibold">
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
              tone="from-[#c8102e] to-[#7a0a1c]"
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
          <p className="mt-3 text-xs text-muted">{t('games.boardNames')}</p>
        </>
      )}
    </Container>
  );
}

function GameCard({
  icon,
  tone,
  title,
  text,
  facts,
  children,
}: {
  icon: string;
  tone: string;
  title: string;
  text: string;
  facts: string[];
  children: React.ReactNode;
}) {
  return (
    <section
      className={`flex flex-col gap-4 rounded-card bg-gradient-to-br ${tone} p-6 text-white shadow-md`}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-12 place-items-center rounded-xl bg-white/15 text-2xl"
        >
          {icon}
        </span>
        <h2 className="text-xl text-white">{title}</h2>
      </div>
      <p className="text-white/90">{text}</p>
      <ul className="space-y-1 text-sm text-white/90">
        {facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <div className="mt-auto">{children}</div>
    </section>
  );
}
