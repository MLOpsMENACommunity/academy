'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '@/i18n/client';

/**
 * Game effects: confetti, pop-up stickers, emoji rain and a floating "+points". Everything is
 * aria-hidden decoration on a fixed layer that ignores clicks; screen readers get the result
 * from the page's own status text. Nothing runs for people who ask for less motion.
 */
export type FxKind = 'right' | 'streak' | 'wrong' | 'win' | 'join' | 'perfect';

const COLOURS = ['#16c6d8', '#72b97b', '#e5a13a', '#ff9912', '#ffd166', '#f6a6c8', '#ffffff'];
const STICKER_BG = ['#7fe3ee', '#a9dcae', '#ffd166', '#ffb866', '#f6a6c8', '#c9b8ff'];
const RIGHT = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'] as const;
const WRONG = ['w1', 'w2', 'w3'] as const;
const WIN = ['win1', 'win2', 'win3', 's8'] as const;
/** MLOps MENA community stickers (public/stickers, ~10 KB each). */
const IMG_RIGHT = [
  'c1-takeaway-cup-deploy',
  'c2-mug-deploy',
  'c3-coffee-bean-rocket-deploy',
  'c4-iced-coffee-deploy',
  'c5-infinity-cute',
  'c6-robot-headphones',
  'n1-terminal-deploy-prod',
  'n2-octopus-laptop',
  'n3-works-on-my-machine',
  'n5-train-deploy-monitor-repeat',
  't4-happy-mlops-engineer',
] as const;
const IMG_WRONG = [
  't1-tired-code-windows',
  't2-tired-headphones',
  't5-tired-mlops-engineer',
] as const;
const IMG_WIN = [
  'n7-i-love-mlops-mena',
  'n4-logo-mlops-mena',
  't4-happy-mlops-engineer',
  'c3-coffee-bean-rocket-deploy',
  'c6-robot-headphones',
] as const;
const IMG_JOIN = ['c6-robot-headphones', 'n2-octopus-laptop', 'c5-infinity-cute'] as const;
export const stickerSrc = (name: string) => `/stickers/${name}.webp`;

const RAIN: Record<string, string[]> = {
  win: ['🏆', '🎉', '⭐', '🥇', '🚀', '✨'],
  perfect: ['💯', '🏆', '🧠', '✨', '🎯'],
  streak: ['🔥'],
  join: ['🎮', '👋', '✨'],
};

type Piece =
  | {
      t: 'confetti';
      x: number;
      dx: number;
      spin: number;
      dur: number;
      delay: number;
      c: string;
      w: number;
    }
  | { t: 'rain'; x: number; e: string; size: number; dur: number; delay: number; spin: number }
  | { t: 'sticker'; x: number; y: number; rot: number; delay: number; bg: string; key: string }
  | { t: 'img'; x: number; y: number; rot: number; delay: number; size: number; src: string }
  | { t: 'floater'; text: string };

type Burst = { id: number; pieces: Piece[] };

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]!;

function build(kind: FxKind, points?: number, small = false): Piece[] {
  const out: Piece[] = [];
  const big = kind === 'win' || kind === 'perfect';
  const confetti = Math.round(
    (kind === 'right' ? 40 : kind === 'streak' ? 60 : big ? 120 : 0) * (small ? 0.5 : 1),
  );
  for (let i = 0; i < confetti; i++)
    out.push({
      t: 'confetti',
      x: rand(0, 100),
      dx: rand(-18, 18),
      spin: rand(360, 1080) * (Math.random() < 0.5 ? -1 : 1),
      dur: rand(1.8, 3.2),
      delay: rand(0, kind === 'win' ? 1.2 : 0.4),
      c: pick(COLOURS),
      w: rand(0.4, 0.8),
    });
  const rain = RAIN[kind];
  if (rain)
    for (let i = 0; i < (kind === 'streak' ? 8 : kind === 'join' ? 6 : small ? 10 : 18); i++)
      out.push({
        t: 'rain',
        x: rand(2, 94),
        e: pick(rain),
        size: rand(1.6, 3),
        dur: rand(2.2, 3.6),
        delay: rand(0, 1.4),
        spin: rand(-220, 220),
      });
  const words =
    kind === 'wrong'
      ? WRONG
      : kind === 'win' || kind === 'perfect'
        ? WIN
        : kind === 'join'
          ? []
          : RIGHT;
  const stickers =
    kind === 'wrong' ? 1 : kind === 'right' ? 1 : kind === 'join' ? 0 : small ? 2 : 3;
  const used = new Set<string>();
  for (let i = 0; i < stickers; i++) {
    let key = pick(words);
    for (let n = 0; used.has(key) && n < 6; n++) key = pick(words);
    used.add(key);
    out.push({
      t: 'sticker',
      x: rand(6, 62),
      y: rand(14, 70),
      rot: rand(-14, 14),
      delay: i * 0.18,
      bg: pick(STICKER_BG),
      key,
    });
  }
  const imgs =
    kind === 'wrong'
      ? IMG_WRONG
      : kind === 'win' || kind === 'perfect'
        ? IMG_WIN
        : kind === 'join'
          ? IMG_JOIN
          : IMG_RIGHT;
  const imgCount = big ? (small ? 2 : 3) : kind === 'streak' && !small ? 2 : 1;
  const usedImg = new Set<string>();
  for (let i = 0; i < imgCount; i++) {
    let src: string = pick(imgs);
    for (let n = 0; usedImg.has(src) && n < 6; n++) src = pick(imgs);
    usedImg.add(src);
    out.push({
      t: 'img',
      x: imgCount === 1 ? rand(55, 75) : 8 + i * (80 / imgCount) + rand(0, 6),
      y: imgCount === 1 ? rand(18, 50) : rand(20, 55),
      rot: rand(-16, 16),
      delay: 0.1 + i * 0.25,
      size: (big ? rand(9, 12) : rand(7.5, 10)) * (small ? 0.7 : 1),
      src: stickerSrc(src),
    });
  }
  if (points && points > 0) out.push({ t: 'floater', text: `+${points}` });
  return out;
}

function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Returns the effects layer to render and a `fire(kind, points?)` function. */
export function useFx(): [ReactNode, (kind: FxKind, points?: number) => void] {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const next = useRef(1);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);
  // Warm the browser cache with the stickers once the page is idle, so the first pop-up isn't blank.
  useEffect(() => {
    if (reducedMotion()) return;
    const id = window.setTimeout(() => {
      for (const n of new Set([...IMG_RIGHT, ...IMG_WRONG, ...IMG_WIN]))
        new Image().src = stickerSrc(n);
    }, 1500);
    return () => window.clearTimeout(id);
  }, []);

  const fire = useCallback((kind: FxKind, points?: number) => {
    if (reducedMotion()) return;
    const id = next.current++;
    let pieces: Piece[];
    try {
      pieces = build(kind, points, window.innerWidth < 640);
    } catch {
      return; // decoration only: never let it break the game
    }
    setBursts([{ id, pieces }]);
    timers.current.push(
      window.setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 5000),
    );
  }, []);

  return [<FxLayer key="fx" bursts={bursts} />, fire];
}

function FxLayer({ bursts }: { bursts: Burst[] }) {
  const { t } = useI18n();
  if (!bursts.length) return null;
  return (
    <div className="game-fx" aria-hidden>
      {bursts.map((b) =>
        b.pieces.map((p, i) => {
          const k = `${b.id}-${i}`;
          if (p.t === 'confetti')
            return (
              <span
                key={k}
                className="confetti"
                style={
                  {
                    left: `${p.x}%`,
                    background: p.c,
                    width: `${p.w}rem`,
                    '--dx': `${p.dx}vw`,
                    '--spin': `${p.spin}deg`,
                    '--dur': `${p.dur}s`,
                    '--delay': `${p.delay}s`,
                  } as React.CSSProperties
                }
              />
            );
          if (p.t === 'rain')
            return (
              <span
                key={k}
                className="rain"
                style={
                  {
                    left: `${p.x}%`,
                    '--size': `${p.size}rem`,
                    '--dur': `${p.dur}s`,
                    '--delay': `${p.delay}s`,
                    '--spin': `${p.spin}deg`,
                  } as React.CSSProperties
                }
              >
                {p.e}
              </span>
            );
          if (p.t === 'sticker')
            return (
              <span
                key={k}
                className="sticker"
                style={
                  {
                    insetInlineStart: `${p.x}%`,
                    top: `${p.y}%`,
                    '--rot': `${p.rot}deg`,
                    '--delay': `${p.delay}s`,
                    '--bg': p.bg,
                  } as React.CSSProperties
                }
              >
                {t(`games.fx.${p.key}`)}
              </span>
            );
          if (p.t === 'img')
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={k}
                src={p.src}
                alt=""
                className="sticker-img"
                style={
                  {
                    insetInlineStart: `${p.x}%`,
                    top: `${p.y}%`,
                    width: `${p.size}rem`,
                    '--rot': `${p.rot}deg`,
                    '--delay': `${p.delay}s`,
                  } as React.CSSProperties
                }
              />
            );
          return (
            <span key={k} className="floater" dir="ltr">
              {p.text}
            </span>
          );
        }),
      )}
    </div>
  );
}
