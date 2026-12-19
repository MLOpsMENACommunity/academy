'use client';

import type { GameBoardRowDto, GameOptionDto, GameQuestionDto, Locale } from '@academy/shared';
import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';

/**
 * The look shared by every quiz game: four coloured answer tiles with a shape each (so colour is
 * never the only cue), a countdown and small leaderboards. The colours keep white bold text at
 * 3:1 or more (large text).
 */
export const TILES = [
  { bg: 'bg-[#c8102e]', ring: 'ring-[#c8102e]', shape: '▲', name: 'triangle' },
  { bg: 'bg-[#1368ce]', ring: 'ring-[#1368ce]', shape: '◆', name: 'diamond' },
  { bg: 'bg-[#a86b00]', ring: 'ring-[#a86b00]', shape: '●', name: 'circle' },
  { bg: 'bg-[#237a0b]', ring: 'ring-[#237a0b]', shape: '■', name: 'square' },
] as const;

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
  return (
    <div className="flex items-center gap-3">
      <span
        role="timer"
        aria-label={t('games.secondsLeft', { seconds })}
        className={`grid shrink-0 place-items-center rounded-full font-bold tabular-nums ${big ? 'size-20 text-3xl' : 'size-12 text-xl'} ${seconds <= 5 ? 'bg-danger text-white' : 'bg-primary text-white'}`}
      >
        {seconds}
      </span>
      <span className="h-2 w-full overflow-hidden rounded-full bg-line" aria-hidden>
        <span
          className="block h-full rounded-full bg-primary transition-[width] duration-100 ease-linear motion-reduce:transition-none"
          style={{ width: `${share * 100}%` }}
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
}: {
  options: GameOptionDto[];
  onPick?: (id: string) => void;
  disabled?: boolean;
  marks?: Record<string, 'picked' | 'right' | 'wrong' | 'faded'>;
  showLabels?: boolean;
  large?: boolean;
}) {
  const { locale, t } = useI18n();
  return (
    <ul className={`grid gap-3 ${options.length > 2 ? 'sm:grid-cols-2' : 'grid-cols-2'}`}>
      {options.map((o, i) => {
        const look = tile(i);
        const mark = marks?.[o.id];
        const label = optionLabel(locale, o);
        return (
          <li key={o.id}>
            <button
              type="button"
              disabled={disabled || !onPick}
              onClick={() => onPick?.(o.id)}
              aria-label={showLabels ? undefined : `${t(`games.shape.${look.name}`)}: ${label}`}
              className={`flex w-full items-center gap-3 rounded-xl px-4 text-start font-bold text-white shadow-sm transition ${look.bg} ${large ? 'min-h-24 text-xl sm:min-h-28 sm:text-2xl' : 'min-h-16 text-lg'} ${
                mark === 'faded' || mark === 'wrong' ? 'opacity-40' : ''
              } ${mark === 'picked' ? 'ring-4 ring-fg ring-offset-2' : ''} ${mark === 'right' ? 'ring-4 ring-success ring-offset-2' : ''} enabled:hover:brightness-110 enabled:active:scale-[0.98] motion-reduce:transition-none disabled:cursor-default`}
            >
              <span aria-hidden className="text-2xl">
                {look.shape}
              </span>
              {showLabels && (
                <span className="min-w-0 flex-1 break-words" dir="auto">
                  {label}
                </span>
              )}
              {mark === 'right' && (
                <span aria-label={t('games.rightAnswer')} className="ms-auto text-2xl">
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
}: {
  rows: GameBoardRowDto[] | { rank: number; name: string; score: number; me?: boolean }[];
  title: string;
  empty: string;
}) {
  const { locale, t } = useI18n();
  const fmt = new Intl.NumberFormat(intlLocale(locale));
  return (
    <section className="rounded-card border border-line bg-card p-5">
      <h2 className="text-lg">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <ol className="mt-3 divide-y divide-line">
          {rows.map((r, i) => (
            <li
              key={`${r.rank}-${i}`}
              className={`flex items-center gap-3 py-2 text-sm ${r.me ? 'font-semibold text-primary' : ''}`}
            >
              <span className="w-8 shrink-0 tabular-nums text-muted">
                {r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : `#${r.rank}`}
              </span>
              <bdi className="min-w-0 flex-1 truncate">
                {r.me ? t('games.you') : r.name || t('games.aStudent')}
              </bdi>
              <span className="tabular-nums">{fmt.format(r.score)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Top three on a podium (2nd, 1st, 3rd). */
export function Podium({ rows }: { rows: { rank: number; name: string; score: number }[] }) {
  const { locale } = useI18n();
  const fmt = new Intl.NumberFormat(intlLocale(locale));
  const order = [rows[1], rows[0], rows[2]];
  const heights = ['h-24', 'h-36', 'h-16'];
  return (
    <ol className="mx-auto flex max-w-xl items-end justify-center gap-3" dir="ltr">
      {order.map((r, i) =>
        r ? (
          <li key={r.rank} className="flex flex-1 flex-col items-center gap-2">
            <span className="text-3xl" aria-hidden>
              {['🥈', '🥇', '🥉'][i]}
            </span>
            <bdi className="max-w-full truncate text-center font-semibold">{r.name}</bdi>
            <span className="text-sm text-muted tabular-nums">{fmt.format(r.score)}</span>
            <span
              className={`w-full rounded-t-lg ${heights[i]} ${['bg-[#1368ce]', 'bg-[#a86b00]', 'bg-[#c8102e]'][i]} motion-safe:animate-[podium_600ms_ease-out]`}
            />
          </li>
        ) : (
          <li key={`empty-${i}`} className="flex-1" />
        ),
      )}
    </ol>
  );
}
