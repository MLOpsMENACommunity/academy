'use client';

import type {
  GameBoardRowDto,
  GameOptionDto,
  GameQuestionDto,
  LivePollDto,
  Locale,
} from '@academy/shared';
import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { useI18n } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';

/**
 * The look shared by every quiz game: a dark glass arena, four tinted-glass answer tiles with a
 * shape each (so colour is never the only cue), a countdown and small leaderboards. Each tint
 * keeps bold white text at 3:1 or more (large text); the deep end of the gradient only adds contrast.
 */
export const TILES = [
  {
    tint: '#0b8796',
    deep: '#064f59',
    glow: 'rgb(22 198 216 / 0.35)',
    shape: '▲',
    name: 'triangle',
  },
  { tint: '#d14b16', deep: '#7d2a0a', glow: 'rgb(255 120 60 / 0.35)', shape: '◆', name: 'diamond' },
  { tint: '#b26f0a', deep: '#6b4104', glow: 'rgb(229 161 58 / 0.35)', shape: '●', name: 'circle' },
  { tint: '#2f8a3c', deep: '#174f20', glow: 'rgb(114 185 123 / 0.35)', shape: '■', name: 'square' },
] as const;

export const tileStyle = (i: number) => {
  const look = tile(i);
  return {
    '--tile': look.tint,
    '--tile-deep': look.deep,
    '--tile-glow': look.glow,
  } as React.CSSProperties;
};

type GameTheme = 'light' | 'dark';
const THEME_KEY = 'academy.gameTheme';
const THEME_EVENT = 'academy:game-theme';

/** The player's pick (sun/moon switch), else null: follow the device's light/dark setting. */
export function useGameTheme(): [GameTheme | null, (t: GameTheme) => void] {
  const [theme, setTheme] = React.useState<GameTheme | null>(null);
  React.useEffect(() => {
    const read = () => {
      const v = window.localStorage.getItem(THEME_KEY);
      setTheme(v === 'light' || v === 'dark' ? v : null);
    };
    read();
    window.addEventListener(THEME_EVENT, read);
    return () => window.removeEventListener(THEME_EVENT, read);
  }, []);
  const choose = React.useCallback((t: GameTheme) => {
    window.localStorage.setItem(THEME_KEY, t);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);
  return [theme, choose];
}

/** Sun/moon switch: Daylight (light) or Midnight Studio (dark). */
export function ThemeSwitch() {
  const { t } = useI18n();
  const [theme, choose] = useGameTheme();
  const [deviceDark, setDeviceDark] = React.useState(true);
  React.useEffect(() => {
    const m = window.matchMedia('(prefers-color-scheme: dark)');
    setDeviceDark(m.matches);
    const on = () => setDeviceDark(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  const dark = theme ? theme === 'dark' : deviceDark;
  return (
    <button
      type="button"
      onClick={() => choose(dark ? 'light' : 'dark')}
      aria-label={dark ? t('games.theme.toLight') : t('games.theme.toDark')}
      title={dark ? t('games.theme.toLight') : t('games.theme.toDark')}
      className="g-theme-switch glass grid size-11 place-items-center rounded-full"
      data-dark={dark || undefined}
    >
      <span key={dark ? 'd' : 'l'} aria-hidden className="g-theme-icon">
        {dark ? '🌙' : '☀️'}
      </span>
    </button>
  );
}

/** The arena every game screen sits in (full width, under the site header), light or dark. */
export function GameStage({
  children,
  className = '',
  noSwitch,
}: {
  children: React.ReactNode;
  className?: string;
  noSwitch?: boolean;
}) {
  const [theme] = useGameTheme();
  return (
    <div
      className={`game-stage min-h-[calc(100dvh-4rem)] ${className}`}
      data-g-theme={theme ?? undefined}
    >
      <span className="game-blob" aria-hidden />
      <span className="game-dust" aria-hidden />
      {!noSwitch && (
        <div className="fixed bottom-4 start-4 z-40 sm:bottom-6 sm:start-6">
          <ThemeSwitch />
        </div>
      )}
      {children}
    </div>
  );
}

/** A game screen that is still loading: the logo light runs along the ∞, with a short rotating line. */
export function GameLoading() {
  const { t } = useI18n();
  const lines = [t('games.loading.shuffle'), t('games.loading.warm'), t('games.loading.ready')];
  const [i, setI] = React.useState(0);
  React.useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % lines.length), 1400);
    return () => window.clearInterval(id);
  }, [lines.length]);
  return (
    <GameStage noSwitch>
      <div role="status" className="grid min-h-[60vh] place-items-center px-4">
        <div className="flex flex-col items-center gap-5">
          <span className="g-loader-halo">
            <LogoLoader className="w-36 sm:w-44" />
          </span>
          <p key={i} className="g-rise text-soft text-sm font-medium">
            {lines[i]}
          </p>
          <span className="flex gap-2" aria-hidden>
            {[0, 1, 2].map((d) => (
              <span
                key={d}
                className="g-dot size-2 rounded-full"
                style={{ animationDelay: `${d * 160}ms` }}
              />
            ))}
          </span>
        </div>
      </div>
    </GameStage>
  );
}

export const tile = (i: number) => TILES[i % TILES.length]!;

/** Questions have English and Arabic wording; French shows the English. */
export function localText(locale: Locale, en: string, ar: string | null | undefined): string {
  return locale === 'ar' ? ar || en : en;
}

export function optionLabel(locale: Locale, o: GameOptionDto): string {
  return localText(locale, o.labelEn, o.labelAr);
}

export function questionText(locale: Locale, q: GameQuestionDto): string {
  return localText(locale, q.promptEn, q.promptAr);
}

/** A number that counts up to `value` (instantly for people who ask for less motion). */
export function CountUp({
  value,
  start,
  ms = 900,
}: {
  value: number;
  start?: number;
  ms?: number;
}) {
  const { locale } = useI18n();
  const [shown, setShown] = useState(start ?? value);
  const from = useRef(start ?? value);
  useEffect(() => {
    const begin = from.current;
    from.current = value;
    if (begin === value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setShown(Math.round(begin + (value - begin) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{new Intl.NumberFormat(intlLocale(locale)).format(shown)}</>;
}

/** Milliseconds left until `endsAt` (by this browser's clock, corrected by `offsetMs`), ticking ~10 times a second. */
export function useCountdown(endsAt: number | null, offsetMs = 0): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [endsAt]);
  if (endsAt === null) return null;
  return Math.max(0, endsAt - (now + offsetMs));
}

export function Countdown({
  msLeft,
  totalMs,
  size = 'md',
}: {
  msLeft: number;
  totalMs: number;
  size?: 'md' | 'lg';
}) {
  const { t } = useI18n();
  const seconds = Math.ceil(msLeft / 1000);
  const share = Math.max(0, Math.min(1, msLeft / totalMs));
  const big = size === 'lg';
  const urgent = seconds <= 5;
  const colour = urgent ? '#ff5a5f' : share > 0.5 ? '#16c6d8' : '#ffb347';
  return (
    <div className="flex items-center gap-4">
      <span
        role="timer"
        aria-label={t('games.secondsLeft', { seconds })}
        className={`relative grid shrink-0 place-items-center rounded-full font-extrabold g-fg tabular-nums ${big ? 'size-24 text-4xl' : 'size-16 text-2xl'} ${urgent ? 'g-urgent' : ''}`}
        style={{
          background: `conic-gradient(${colour} ${share * 360}deg, rgb(255 255 255 / 0.12) 0deg)`,
          boxShadow: `0 0 28px ${colour}66`,
        }}
      >
        <span
          className={`glass grid place-items-center rounded-full g-timer ${big ? 'size-20' : 'size-13'}`}
        >
          <span key={seconds} className="g-tick inline-block">
            {seconds}
          </span>
        </span>
      </span>
      <span className="h-3 w-full overflow-hidden rounded-full g-tint" aria-hidden>
        <span
          className="block h-full rounded-full transition-[width] duration-100 ease-linear motion-reduce:transition-none"
          style={{
            width: `${share * 100}%`,
            background: `linear-gradient(90deg, ${colour}, #ffffff)`,
            boxShadow: `0 0 14px ${colour}`,
          }}
        />
      </span>
    </div>
  );
}

/** The four answer tiles. `state` per option: idle, picked (waiting), right, wrong, or faded. */
export function AnswerTiles({
  options,
  onPick,
  disabled,
  marks,
  showLabels = true,
  large,
  selected,
}: {
  options: GameOptionDto[];
  onPick?: (id: string) => void;
  disabled?: boolean;
  marks?: Record<string, 'picked' | 'right' | 'wrong' | 'faded'>;
  showLabels?: boolean;
  large?: boolean;
  /** Multiple select: the ticked options (the tiles become checkboxes). */
  selected?: string[];
}) {
  const { locale, t } = useI18n();
  return (
    <ul className={`grid gap-3 sm:gap-4 ${options.length > 2 ? 'sm:grid-cols-2' : 'grid-cols-2'}`}>
      {options.map((o, i) => {
        const look = tile(i);
        const mark = marks?.[o.id];
        const label = optionLabel(locale, o);
        const ticked = selected?.includes(o.id);
        return (
          <li key={o.id} className="g-pop" style={{ animationDelay: `${i * 70}ms` }}>
            <button
              type="button"
              disabled={disabled || !onPick}
              onClick={() => onPick?.(o.id)}
              aria-pressed={selected ? Boolean(ticked) : undefined}
              data-mark={mark ?? (ticked ? 'picked' : undefined)}
              style={tileStyle(i)}
              aria-label={showLabels ? undefined : `${t(`games.shape.${look.name}`)}: ${label}`}
              className={`game-tile flex w-full items-center gap-3 rounded-2xl px-4 text-start font-bold disabled:cursor-default ${large ? 'min-h-24 text-xl sm:min-h-28 sm:text-2xl' : 'min-h-18 text-lg'}`}
            >
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-xl g-tint text-xl shadow-inner"
              >
                {look.shape}
              </span>
              {showLabels && (
                <span className="relative min-w-0 flex-1 break-words" dir="auto">
                  {label}
                </span>
              )}
              {selected && !mark && (
                <span
                  aria-hidden
                  className={`ms-auto grid size-8 shrink-0 place-items-center rounded-lg border-2 g-box text-lg ${ticked ? 'g-box-on' : 'g-tint'}`}
                >
                  {ticked ? '✓' : ''}
                </span>
              )}
              {mark === 'right' && (
                <span
                  aria-label={t('games.rightAnswer')}
                  className="g-pop ms-auto grid size-9 shrink-0 place-items-center rounded-full g-check text-xl"
                >
                  ✓
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function GameBoard({
  rows,
  title,
  empty,
  icon = '🏆',
}: {
  rows: GameBoardRowDto[] | { rank: number; name: string; score: number; me?: boolean }[];
  title: string;
  empty: string;
  icon?: string;
}) {
  const { locale, t } = useI18n();
  const fmt = new Intl.NumberFormat(intlLocale(locale));
  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg g-fg">
        <span aria-hidden className="g-float-idle inline-block">
          {icon}
        </span>
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="text-soft mt-2 text-sm">{empty}</p>
      ) : (
        <ol className="mt-4 space-y-2">
          {rows.map((r, i) => (
            <li
              key={`${r.rank}-${i}`}
              className={`g-pop flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${r.me ? 'g-me font-bold' : 'g-tint'}`}
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <span className="w-8 shrink-0 text-center text-base tabular-nums">
                {r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : `#${r.rank}`}
              </span>
              <bdi className="min-w-0 flex-1 truncate">
                {r.me ? t('games.you') : r.name || t('games.aStudent')}
              </bdi>
              <span className="font-semibold tabular-nums">{fmt.format(r.score)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Top three on a podium (2nd, 1st, 3rd): 3rd rises first, then 2nd, then the winner gets the crown. */
export function Podium({ rows }: { rows: { rank: number; name: string; score: number }[] }) {
  const { locale } = useI18n();
  const fmt = new Intl.NumberFormat(intlLocale(locale));
  const order = [rows[1], rows[0], rows[2]];
  const heights = ['h-28', 'h-44', 'h-20'];
  const delays = [0.5, 1.0, 0];
  const bars = [
    'linear-gradient(180deg, #c9d6e3, #6b7c8f)',
    'linear-gradient(180deg, #ffe08a, #e5a13a)',
    'linear-gradient(180deg, #f0b48a, #a8612c)',
  ];
  return (
    <ol className="mx-auto flex max-w-xl items-end justify-center gap-3" dir="ltr">
      {order.map((r, i) =>
        r ? (
          <li key={r.rank} className="flex flex-1 flex-col items-center gap-2">
            {i === 1 && (
              <span
                aria-hidden
                className="g-crown text-5xl"
                style={{ '--delay': '1.6s' } as React.CSSProperties}
              >
                👑
              </span>
            )}
            <span
              aria-hidden
              className="g-pop grid size-14 place-items-center rounded-full text-3xl glass"
              style={{ animationDelay: `${delays[i]! + 0.6}s` }}
            >
              {['🥈', '🥇', '🥉'][i]}
            </span>
            <bdi className="max-w-full truncate text-center font-bold">{r.name}</bdi>
            <span className="text-soft text-sm tabular-nums">{fmt.format(r.score)}</span>
            <span
              className={`g-podium-bar relative w-full overflow-hidden rounded-t-2xl border g-line ${heights[i]}`}
              style={{ background: bars[i], '--delay': `${delays[i]}s` } as React.CSSProperties}
            >
              <span className="absolute inset-x-0 top-2 text-center text-2xl font-black text-[#111a2b]/70">
                {[2, 1, 3][i]}
              </span>
            </span>
          </li>
        ) : (
          <li key={`empty-${i}`} className="flex-1" />
        ),
      )}
    </ol>
  );
}

/** Team mode: each team's colour and emoji (names come from games.teams.{n}). */
export const TEAMS = [
  { colour: '#0b8796', emoji: '🚀' },
  { colour: '#d14b16', emoji: '🔥' },
  { colour: '#b26f0a', emoji: '⚡' },
  { colour: '#2f8a3c', emoji: '🌿' },
] as const;

export function TeamBadge({ team }: { team: number }) {
  const { t } = useI18n();
  const look = TEAMS[team % TEAMS.length]!;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border g-line px-3 py-1 text-sm font-semibold g-fg"
      style={{ background: look.colour }}
    >
      <span aria-hidden>{look.emoji}</span>
      {t(`games.teams.t${team}`)}
    </span>
  );
}

/** Team scores as bars (average score per member). */
export function TeamBoard({ rows }: { rows: { team: number; score: number; players: number }[] }) {
  const { locale, t } = useI18n();
  const fmt = new Intl.NumberFormat(intlLocale(locale));
  const max = Math.max(1, ...rows.map((r) => r.score));
  return (
    <section className="glass rounded-3xl p-5">
      <h2 className="text-lg g-fg">{t('games.teams.title')}</h2>
      <ol className="mt-3 space-y-3">
        {rows.map((r, i) => {
          const look = TEAMS[r.team % TEAMS.length]!;
          return (
            <li key={r.team} className="g-pop" style={{ animationDelay: `${i * 120}ms` }}>
              <div className="flex items-center justify-between gap-3 text-sm font-semibold">
                <span>
                  {i === 0 ? '👑 ' : ''}
                  <span aria-hidden>{look.emoji}</span> {t(`games.teams.t${r.team}`)}
                  <span className="text-soft ms-2 font-normal">
                    {t('games.teams.members', { count: r.players })}
                  </span>
                </span>
                <span className="tabular-nums">{fmt.format(r.score)}</span>
              </div>
              <span className="mt-1 block h-4 overflow-hidden rounded-full g-tint">
                <span
                  className="g-grow block h-full rounded-full"
                  style={{ width: `${(r.score / max) * 100}%`, background: look.colour }}
                />
              </span>
            </li>
          );
        })}
      </ol>
      <p className="text-soft mt-3 text-xs">{t('games.teams.howScored')}</p>
    </section>
  );
}

/** A quick poll's votes as bars, or a word cloud (bigger = more people said it). */
export function PollResults({
  poll,
  onHide,
}: {
  poll: LivePollDto;
  onHide?: (word: string) => void;
}) {
  const { t } = useI18n();
  if (poll.kind === 'POLL') {
    const total = Math.max(1, poll.answered);
    return (
      <ul className="space-y-3">
        {poll.options.map((o, i) => {
          const n = poll.counts[i] ?? 0;
          const look = tile(i);
          return (
            <li key={i}>
              <div className="flex items-center justify-between gap-3 font-semibold">
                <span dir="auto">
                  <span aria-hidden className="me-2">
                    {look.shape}
                  </span>
                  {o}
                </span>
                <span className="tabular-nums">{Math.round((n / total) * 100)}%</span>
              </div>
              <span className="mt-1 block h-5 overflow-hidden rounded-full g-tint">
                <span
                  className="block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none"
                  style={{ width: `${(n / total) * 100}%`, background: look.tint }}
                />
              </span>
            </li>
          );
        })}
      </ul>
    );
  }
  if (!poll.words.length) return <p className="text-soft">{t('games.poll.noWordsYet')}</p>;
  const max = Math.max(...poll.words.map((w) => w.count));
  const colours = ['#7fe3ee', '#ffd166', '#a9dcae', '#ffb866', '#f6a6c8', '#c9b8ff'];
  return (
    <ul
      className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2"
      aria-label={t('games.poll.cloud')}
    >
      {poll.words.map((w, i) => (
        <li key={w.word} className="g-pop" style={{ animationDelay: `${(i % 10) * 50}ms` }}>
          <span
            dir="auto"
            className="font-extrabold"
            style={{
              fontSize: `${1 + (w.count / max) * 2.4}rem`,
              color: colours[i % colours.length],
            }}
          >
            {w.word}
          </span>
          <span className="sr-only"> ({w.count})</span>
          {onHide && (
            <button
              type="button"
              onClick={() => onHide(w.word)}
              className="text-soft ms-1 align-super text-xs g-hover-fg"
              aria-label={t('games.poll.hide', { word: w.word })}
            >
              ✕
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
