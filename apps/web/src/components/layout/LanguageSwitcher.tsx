'use client';

import type { Locale } from '@academy/shared';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { LOCALE_COOKIE, localeCodes, localeNames, locales } from '@/i18n/config';
import { useI18n } from '@/i18n/client';
import { IconChevron } from '@/components/ui/Icons';

/** The same page in another language: swaps the locale segment and keeps the rest of the path. */
function localizedPath(pathname: string, target: Locale): string {
  return pathname.replace(/^\/(en|ar|fr)(?=\/|$)/, `/${target}`);
}

/** Remembers the choice and keeps the query string and hash (a plain link would drop them). */
function onPick(e: MouseEvent<HTMLAnchorElement>, href: string, target: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${target}; path=/; max-age=31536000; samesite=lax`;
  if (window.location.search || window.location.hash) {
    e.preventDefault();
    window.location.assign(href + window.location.search + window.location.hash);
  }
}

const linkClass =
  'inline-flex min-h-11 items-center rounded-lg px-3 text-[0.9375rem] text-body transition-colors hover:bg-hover-bg hover:text-fg lg:min-h-10';

/**
 * Language choice. `menu` (the header): a button naming the current language that opens a
 * menu of all three (Up/Down/Home/End move, Escape closes and returns focus). `inline` (the
 * footer and the phone drawer): the other languages as plain links.
 */
export function LanguageSwitcher({ className = '', variant = 'menu' }: { className?: string; variant?: 'menu' | 'inline' }) {
  const { locale, t } = useI18n();
  const pathname = usePathname() ?? `/${locale}`;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const menuId = useId();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  if (variant === 'inline') {
    return (
      <nav aria-label={t('common.language')} className={`flex flex-wrap items-center gap-1 ${className}`}>
        {locales
          .filter((l) => l !== locale)
          .map((l) => {
            const href = localizedPath(pathname, l);
            return (
              <a key={l} href={href} hrefLang={l} lang={l} onClick={(e) => onPick(e, href, l)} className={linkClass}>
                {localeNames[l]}
              </a>
            );
          })}
      </nav>
    );
  }

  function onMenuKey(e: KeyboardEvent<HTMLUListElement>) {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      items[(n + items.length) % items.length]?.focus();
    };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (e.key === 'Tab') setOpen(false);
  }

  return (
    <div className={`relative ${className}`} ref={root}>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        aria-label={`${t('common.language')}: ${localeNames[locale]}`}
        className={`${linkClass} gap-1.5`}
      >
        {/* Three language names don't fit beside the French menu on laptop widths: a short code until 2xl. */}
        <span aria-hidden className="2xl:hidden">
          {localeCodes[locale]}
        </span>
        <span aria-hidden className="hidden 2xl:inline">
          {localeNames[locale]}
        </span>
        <IconChevron up={open} />
      </button>
      {open && (
        <ul
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={t('common.language')}
          onKeyDown={onMenuKey}
          className="absolute end-0 z-50 mt-2 w-44 rounded-xl border border-line bg-card p-2 shadow-pop"
        >
          {locales.map((l) => {
            const href = localizedPath(pathname, l);
            return (
              <li key={l} role="none">
                <a
                  role="menuitem"
                  tabIndex={-1}
                  href={href}
                  hrefLang={l}
                  lang={l}
                  aria-current={l === locale ? 'true' : undefined}
                  onClick={(e) => {
                    setOpen(false);
                    onPick(e, href, l);
                  }}
                  className="block w-full rounded-lg px-3 py-2.5 text-start text-[0.9375rem] text-body hover:bg-hover-bg focus-visible:bg-hover-bg aria-[current=true]:font-semibold aria-[current=true]:text-fg"
                >
                  {localeNames[l]}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
