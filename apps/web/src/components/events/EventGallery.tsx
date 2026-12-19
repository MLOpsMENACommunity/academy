'use client';

import { galleryOrder, type EventPhotoDto, type Locale } from '@academy/shared';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '@/i18n/client';
import { dirOf } from '@/i18n/config';
import { pick } from '@/lib/sessions';

/**
 * A community event's photos: the main photo (the cover) large on top, every other photo in a
 * grid below it, and a full-screen viewer (arrows, swipe, keyboard, thumbnails). Motion stays
 * behind prefers-reduced-motion (globals.css, .gallery-*).
 */
export function EventGallery({
  cover,
  photos,
  title,
}: {
  cover: string | null;
  photos: EventPhotoDto[];
  title: string;
}) {
  const { locale, t } = useI18n();
  const g = (k: string, v?: Record<string, string | number>) => t(`events.gallery.${k}`, v);
  const { main, rest } = galleryOrder(cover, photos);
  const all = main ? [main, ...rest] : rest;
  const [open, setOpen] = useState<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const show = (i: number, from: HTMLElement) => {
    opener.current = from;
    setOpen(i);
  };
  const close = useCallback(() => {
    setOpen(null);
    opener.current?.focus();
  }, []);

  if (!main) return null;
  const alt = (p: EventPhotoDto, i: number) =>
    caption(p, locale) || g('photoAlt', { title, n: i + 1 });

  return (
    <section aria-label={g('title')} className="space-y-4">
      <figure className="gallery-main group relative overflow-hidden rounded-card bg-muted-bg">
        <button
          type="button"
          onClick={(e) => show(0, e.currentTarget)}
          className="block w-full cursor-zoom-in"
          aria-label={g('open', { n: 1, total: all.length })}
        >
          <Image
            src={main.url}
            alt={alt(main, 0)}
            width={1200}
            height={675}
            unoptimized
            priority
            className="gallery-kenburns aspect-video w-full object-cover"
          />
        </button>
        {(caption(main, locale) || rest.length > 0) && (
          <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-4 pt-16 text-white sm:p-5 sm:pt-20">
            <span className="min-w-0 text-[0.9375rem] font-medium [text-shadow:0_1px_2px_rgb(0_0_0/0.6)]">
              {caption(main, locale)}
            </span>
            {rest.length > 0 && (
              <span className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-[#161d29] shadow">
                📸 {g('count', { count: all.length })}
              </span>
            )}
          </figcaption>
        )}
      </figure>

      {rest.length > 0 && (
        <>
          <h2 className="pt-2 text-xl sm:text-2xl">{g('title')}</h2>
          <ul className="grid auto-rows-[9rem] grid-cols-2 gap-3 sm:auto-rows-[11rem] sm:grid-cols-3">
            {rest.map((p, i) => (
              <li
                key={p.id}
                style={{ ['--i' as string]: i % 12 }}
                // A bento rhythm: every sixth photo takes a big tile.
                className={`gallery-tile group relative overflow-hidden rounded-xl bg-muted-bg ${i % 6 === 0 && rest.length > 2 ? 'col-span-2 row-span-2' : ''}`}
              >
                <button
                  type="button"
                  onClick={(e) => show(i + 1, e.currentTarget)}
                  className="block size-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
                  aria-label={g('open', { n: i + 2, total: all.length })}
                >
                  <Image
                    src={p.url}
                    alt={alt(p, i + 1)}
                    width={640}
                    height={640}
                    unoptimized
                    loading="lazy"
                    className="gallery-zoom size-full object-cover"
                  />
                  {caption(p, locale) && (
                    <span className="gallery-caption absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8 text-start text-sm font-medium text-white">
                      {caption(p, locale)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* On <body>: an animated (transformed) ancestor would otherwise trap the fixed overlay. */}
      {open !== null &&
        createPortal(
          <Lightbox photos={all} index={open} onIndex={setOpen} onClose={close} alt={alt} />,
          document.body,
        )}
    </section>
  );
}

function caption(p: EventPhotoDto, locale: Locale): string {
  return pick(locale, p.captionEn, p.captionAr).trim();
}

function Lightbox({
  photos,
  index,
  onIndex,
  onClose,
  alt,
}: {
  photos: EventPhotoDto[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  alt: (p: EventPhotoDto, i: number) => string;
}) {
  const { locale, t } = useI18n();
  const dir = dirOf(locale);
  const g = (k: string, v?: Record<string, string | number>) => t(`events.gallery.${k}`, v);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);
  const thumbs = useRef<HTMLUListElement>(null);
  const n = photos.length;
  const go = useCallback((by: number) => onIndex((index + by + n) % n), [index, n, onIndex]);
  const photo = photos[index]!;

  useEffect(() => {
    closeBtn.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  useEffect(() => {
    // Keep the current thumbnail in view.
    thumbs.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [index]);

  useEffect(() => {
    const rtl = dir === 'rtl';
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(rtl ? -1 : 1);
      else if (e.key === 'ArrowLeft') go(rtl ? 1 : -1);
      else if (e.key === 'Tab' && dialog.current) {
        // Keep focus inside the viewer.
        const f = dialog.current.querySelectorAll<HTMLElement>('button');
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dir, go, onClose]);

  function onTouchEnd(e: TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (start === null) return;
    const dx = e.changedTouches[0]!.clientX - start;
    if (Math.abs(dx) < 40) return;
    // Swipe towards the start of the line: the next photo (mirrored in Arabic).
    go(dx < 0 === (dir !== 'rtl') ? 1 : -1);
  }

  const text = caption(photo, locale);
  const arrow =
    'grid size-12 place-items-center rounded-full bg-white/15 text-2xl text-white backdrop-blur transition hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-white';

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={g('viewer')}
      className="gallery-backdrop fixed inset-0 z-[100] flex flex-col bg-[#0b0f17] text-white"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex items-center justify-between gap-3 p-3 sm:p-4">
        <p className="text-sm font-medium tabular-nums" aria-live="polite">
          {g('counter', { n: index + 1, total: n })}
        </p>
        <button
          ref={closeBtn}
          type="button"
          onClick={onClose}
          className={arrow}
          aria-label={g('close')}
        >
          ×
        </button>
      </div>
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16"
        onClick={(e) => e.target === e.currentTarget && onClose()}
        onTouchStart={(e) => (touch.current = e.touches[0]!.clientX)}
        onTouchEnd={onTouchEnd}
      >
        {/* Keyed by the photo: each one zooms in as it appears. */}
        <Image
          key={photo.id + index}
          src={photo.url}
          alt={alt(photo, index)}
          width={1600}
          height={1067}
          unoptimized
          className="gallery-enter max-h-[calc(100dvh-13rem)] w-auto max-w-full rounded-lg object-contain shadow-2xl"
        />
        {n > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              className={`${arrow} absolute start-2 top-1/2 -translate-y-1/2 sm:start-4`}
              aria-label={g('prev')}
            >
              <span aria-hidden className="inline-block rtl:rotate-180">
                ‹
              </span>
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className={`${arrow} absolute end-2 top-1/2 -translate-y-1/2 sm:end-4`}
              aria-label={g('next')}
            >
              <span aria-hidden className="inline-block rtl:rotate-180">
                ›
              </span>
            </button>
          </>
        )}
      </div>
      <p className="min-h-6 px-4 pt-3 text-center text-[0.9375rem]">{text}</p>
      {n > 1 && (
        <ul ref={thumbs} className="flex gap-2 overflow-x-auto px-4 pt-2 pb-4">
          {photos.map((p, i) => (
            <li key={p.id + i} className="shrink-0">
              <button
                type="button"
                onClick={() => onIndex(i)}
                aria-current={i === index ? 'true' : undefined}
                aria-label={g('open', { n: i + 1, total: n })}
                className={`block overflow-hidden rounded-md ring-2 transition ${i === index ? 'ring-white' : 'opacity-60 ring-transparent hover:opacity-100'}`}
              >
                <Image
                  src={p.url}
                  alt=""
                  width={96}
                  height={64}
                  unoptimized
                  loading="lazy"
                  className="h-14 w-20 object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
