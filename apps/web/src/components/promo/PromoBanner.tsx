'use client';

import type { PublicPromoDto } from '@academy/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Arrow } from '@/components/ui/Icons';
import { useI18n } from '@/i18n/client';
import { rememberCouponFromUrl } from '@/lib/coupon-link';

const DISMISSED = 'academy.promo.dismissed';
/** Confetti pieces: start position (%), colour, delay (s). Decoration only, off for reduced motion. */
const CONFETTI = [
  [4, 'bg-logo-orange', 0.2],
  [13, 'bg-logo-cyan', 1.4],
  [22, 'bg-logo-green', 2.6],
  [34, 'bg-logo-amber', 0.9],
  [47, 'bg-white', 2.1],
  [58, 'bg-logo-orange', 3],
  [69, 'bg-logo-cyan', 0.5],
  [78, 'bg-logo-green', 1.8],
  [88, 'bg-logo-amber', 2.9],
  [96, 'bg-white', 1.1],
] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The promotion banner above the header (Admin → Settings → Promotion banner): the offer, its
 * code with a Copy button, a countdown to its end, and a link. A visitor can hide it; it comes
 * back when the offer changes. Also keeps a ?coupon=CODE from the address for the payment step.
 */
export function PromoBanner({ promo }: { promo: PublicPromoDto | null }) {
  const { locale, t } = useI18n();
  const id = promo ? `${promo.code}|${promo.textEn}` : '';
  const [hidden, setHidden] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    rememberCouponFromUrl(window.location.search);
  }, []);
  useEffect(() => {
    if (!promo) return;
    try {
      if (localStorage.getItem(DISMISSED) === id) setHidden(true);
    } catch {
      // Storage off: the banner just stays.
    }
    if (!promo.endsAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [promo, id]);

  if (!promo || hidden) return null;
  const left = promo.endsAt && now !== null ? Math.max(0, Math.floor((new Date(promo.endsAt).getTime() - now) / 1000)) : null;
  if (left === 0) return null;
  const countdown =
    left === null
      ? null
      : `${left >= 86_400 ? `${t('promo.days', { count: Math.floor(left / 86_400) })} ` : ''}${pad(Math.floor((left % 86_400) / 3600))}:${pad(Math.floor((left % 3600) / 60))}:${pad(left % 60)}`;
  const href = promo.href.startsWith('/') && !/^\/(en|ar|fr)(\/|$)/.test(promo.href) ? `/${locale}${promo.href}` : promo.href;
  const external = href.startsWith('https://');

  async function copy() {
    try {
      await navigator.clipboard.writeText(promo!.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard: the code is on screen to type.
    }
  }

  return (
    <aside aria-label={t('promo.label')} className="promo-banner relative isolate overflow-hidden bg-ink text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        {CONFETTI.map(([x, color, delay]) => (
          <span key={x} className={`promo-confetti ${color}`} style={{ insetInlineStart: `${x}%`, animationDelay: `-${delay}s` }} />
        ))}
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-2 px-12 py-2.5 text-center text-sm sm:text-[0.9375rem]">
        <p className="font-medium">{locale === 'ar' ? promo.textAr : promo.textEn}</p>
        {promo.code && (
          <button
            type="button"
            onClick={copy}
            className="promo-code relative overflow-hidden rounded-md bg-cta px-3 py-1 font-mono text-sm font-bold tracking-wide text-cta-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            aria-label={t('promo.copyCode', { code: promo.code })}
            dir="ltr"
          >
            {copied ? t('promo.copied') : promo.code}
          </button>
        )}
        {countdown && (
          <p className="text-[0.8125rem] text-on-dark">
            {t('promo.endsIn')}{' '}
            <span className="font-semibold tabular-nums text-white" dir="ltr">
              {countdown}
            </span>
          </p>
        )}
        {href &&
          (external ? (
            <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 font-semibold text-white underline underline-offset-4">
              {t('promo.cta')} <Arrow />
            </a>
          ) : (
            <Link href={href} className="inline-flex min-h-8 items-center gap-1 font-semibold text-white underline underline-offset-4">
              {t('promo.cta')} <Arrow />
            </Link>
          ))}
      </div>
      <button
        type="button"
        onClick={() => {
          setHidden(true);
          try {
            localStorage.setItem(DISMISSED, id);
          } catch {
            // Storage off: hidden for this page only.
          }
        }}
        className="absolute end-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-on-dark hover:bg-white/10 hover:text-white"
        aria-label={t('promo.hide')}
      >
        <span aria-hidden>×</span>
      </button>
    </aside>
  );
}
