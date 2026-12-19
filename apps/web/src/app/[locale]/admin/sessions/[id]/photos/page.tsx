'use client';

import {
  EVENT_PHOTOS_MAX,
  MEDIA_MAX_BYTES,
  MEDIA_TYPES,
  type AdminEventPhotosDto,
  type EventPhotoDto,
  type MediaUploadDto,
} from '@academy/shared';
import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import type { AdminEvent } from '@/components/admin/EventForm';
import { TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClass } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';

/**
 * A community event's photo gallery: upload many photos at once, pick the main photo (the
 * event's cover, shown large at the top of the event page), add captions and set the order.
 */
export default function EventPhotos() {
  const { locale, t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const p = (k: string, v?: Record<string, string | number>) => t(`events.admin.photos.${k}`, v);
  const [event, setEvent] = useState<AdminEvent | null>(null);
  const [data, setData] = useState<AdminEventPhotosDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const [e, d] = await Promise.all([
      api<AdminEvent>(`/admin/events/${id}`),
      api<AdminEventPhotosDto>(`/admin/community-events/${id}/photos`),
    ]);
    setEvent(e);
    setData(d);
  }, [id]);

  useEffect(() => {
    load().catch((err) =>
      setError(
        t(err instanceof ApiError && err.status === 404 ? 'errors.notFound' : 'errors.generic'),
      ),
    );
  }, [load, t]);

  async function upload(list: FileList | File[]) {
    const files = Array.from(list);
    if (!files.length || !data) return;
    setError(null);
    setNotice(null);
    const room = EVENT_PHOTOS_MAX - data.photos.length;
    const skipped: string[] = [];
    const ok = files.filter((f) => {
      const good = (MEDIA_TYPES as readonly string[]).includes(f.type) && f.size <= MEDIA_MAX_BYTES;
      if (!good) skipped.push(f.name);
      return good;
    });
    if (ok.length > room) {
      setError(p('tooMany', { max: EVENT_PHOTOS_MAX }));
      return;
    }
    const urls: string[] = [];
    setProgress({ done: 0, total: ok.length });
    try {
      // One at a time: the upload limit is per minute, and a slow venue connection copes better.
      let n = 0;
      for (const f of ok) {
        const body = new FormData();
        body.append('file', f);
        try {
          urls.push(
            (await api<MediaUploadDto>('/admin/media/upload', { method: 'POST', body })).url,
          );
        } catch (err) {
          if (err instanceof ApiError && err.status === 429) throw err;
          skipped.push(f.name);
        }
        setProgress({ done: ++n, total: ok.length });
      }
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      // Keep whatever made it, even when the rest stopped.
      if (urls.length) {
        try {
          setData(
            await api<AdminEventPhotosDto>(`/admin/community-events/${id}/photos`, {
              method: 'POST',
              json: { urls },
            }),
          );
          setNotice(p('added', { count: urls.length }));
        } catch (err) {
          setError(errorMessage(err, t));
        }
      }
      if (skipped.length)
        setError((e) => [e, p('skipped', { names: skipped.join(', ') })].filter(Boolean).join(' '));
      setProgress(null);
      if (input.current) input.current.value = '';
    }
  }

  async function run(key: string, fn: () => Promise<AdminEventPhotosDto>, done?: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      setData(await fn());
      if (done) setNotice(done);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  }

  function move(index: number, by: -1 | 1) {
    if (!data) return;
    const ids = data.photos.map((x) => x.id);
    const [x] = ids.splice(index, 1);
    ids.splice(index + by, 0, x!);
    void run(`move-${x}`, () =>
      api(`/admin/community-events/${id}/photos-order`, { method: 'PUT', json: { ids } }),
    );
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (!progress) void upload(e.dataTransfer.files);
  }

  const title = event ? (locale === 'ar' && event.titleAr) || event.titleEn : '';
  const uploading = progress !== null;

  return (
    <div>
      <Link
        href={`/${locale}/admin/sessions/${id}`}
        className="inline-flex min-h-11 items-center text-sm text-muted hover:underline"
      >
        <span aria-hidden className="inline-block rtl:rotate-180">
          ←
        </span>{' '}
        {title || t('admin.sessions.title')}
      </Link>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl">{p('title')}</h1>
        {data && <Badge>{p('count', { count: data.photos.length, max: EVENT_PHOTOS_MAX })}</Badge>}
        {event && event.status !== 'DRAFT' && event.inEvents && (
          <a
            href={`/${locale}/events/${event.slug}`}
            target="_blank"
            rel="noreferrer"
            className={buttonClass('ghost', 'md', 'ms-auto')}
          >
            {t('admin.sessions.viewPublic')} ↗
          </a>
        )}
      </div>
      <p className="mt-2 max-w-2xl text-muted">{p('intro')}</p>
      {event && !event.inEvents && (
        <Alert tone="warning" className="mt-4">
          {t('events.admin.notInEvents')}
        </Alert>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`mt-6 flex flex-col items-center gap-3 rounded-card border-2 border-dashed px-6 py-8 text-center transition-colors ${dragging ? 'border-primary bg-primary/5' : 'border-line-strong/50'}`}
      >
        <span aria-hidden className="text-3xl">
          📸
        </span>
        <p className="font-medium">{p('dropTitle')}</p>
        <p className="text-sm text-muted">{p('dropHint')}</p>
        <label
          className={buttonClass(
            'primary',
            'md',
            `cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--brand-primary)] ${uploading || !data ? 'pointer-events-none opacity-60' : ''}`,
          )}
        >
          <input
            ref={input}
            type="file"
            multiple
            accept={MEDIA_TYPES.join(',')}
            className="sr-only"
            disabled={uploading || !data}
            onChange={(e) => e.target.files && void upload(e.target.files)}
          />
          {uploading ? p('uploading', { done: progress.done, total: progress.total }) : p('choose')}
        </label>
        {uploading && (
          <div className="h-2 w-full max-w-sm overflow-hidden rounded-full bg-muted-bg" aria-hidden>
            <div
              className="h-full bg-primary transition-[width]"
              style={{ width: `${(progress.done / Math.max(progress.total, 1)) * 100}%` }}
            />
          </div>
        )}
        <p role="status" className="sr-only">
          {uploading ? p('uploading', { done: progress.done, total: progress.total }) : ''}
        </p>
      </div>

      {error && (
        <Alert tone="danger" className="mt-4">
          {error}
        </Alert>
      )}
      {notice && (
        <Alert tone="success" className="mt-4">
          ✓ {notice}
        </Alert>
      )}

      {!data ? (
        !error && <p className="mt-6 text-muted">{t('admin.common.loading')}</p>
      ) : data.photos.length === 0 ? (
        <p className="mt-6 text-muted">{p('empty')}</p>
      ) : (
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {data.photos.map((photo, i) => (
            <PhotoCard
              key={photo.id}
              photo={photo}
              index={i}
              total={data.photos.length}
              main={data.coverImageUrl === photo.url}
              busy={busy}
              onMain={() =>
                run(
                  `main-${photo.id}`,
                  () =>
                    api(`/admin/community-events/${id}/photos/${photo.id}/main`, {
                      method: 'POST',
                    }),
                  p('mainSet'),
                )
              }
              onMove={(by) => move(i, by)}
              onRemove={() => {
                if (!window.confirm(p('removeConfirm'))) return;
                void run(
                  `remove-${photo.id}`,
                  () =>
                    api(`/admin/community-events/${id}/photos/${photo.id}`, { method: 'DELETE' }),
                  p('removed'),
                );
              }}
              onSaved={(x) =>
                setData((d) => d && { ...d, photos: d.photos.map((y) => (y.id === x.id ? x : y)) })
              }
              eventId={id}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function PhotoCard({
  photo,
  index,
  total,
  main,
  busy,
  onMain,
  onMove,
  onRemove,
  onSaved,
  eventId,
}: {
  photo: EventPhotoDto;
  index: number;
  total: number;
  main: boolean;
  busy: string | null;
  onMain: () => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  onSaved: (p: EventPhotoDto) => void;
  eventId: string;
}) {
  const { t } = useI18n();
  const p = (k: string, v?: Record<string, string | number>) => t(`events.admin.photos.${k}`, v);
  const [en, setEn] = useState(photo.captionEn);
  const [ar, setAr] = useState(photo.captionAr);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = en !== photo.captionEn || ar !== photo.captionAr;
  const [homeBusy, setHomeBusy] = useState(false);

  /** Saved at once: only this flag changes (the captions are kept as stored). */
  async function toggleHome(showOnHome: boolean) {
    setHomeBusy(true);
    setError(null);
    try {
      onSaved(
        await api<EventPhotoDto>(`/admin/community-events/${eventId}/photos/${photo.id}`, {
          method: 'PUT',
          json: { showOnHome },
        }),
      );
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setHomeBusy(false);
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      onSaved(
        await api<EventPhotoDto>(`/admin/community-events/${eventId}/photos/${photo.id}`, {
          method: 'PUT',
          json: { captionEn: en, captionAr: ar },
        }),
      );
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  }

  return (
    <li
      className={`flex flex-col overflow-hidden rounded-card border bg-card ${main ? 'border-primary ring-2 ring-primary/30' : 'border-line'}`}
    >
      <div className="relative">
        <Image
          src={photo.url}
          alt={photo.captionEn || p('photoN', { n: index + 1 })}
          width={640}
          height={420}
          unoptimized
          className="aspect-[3/2] w-full object-cover"
        />
        <span className="absolute start-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">
          {index + 1}
        </span>
        {main && (
          <span className="absolute end-2 top-2">
            <Badge tone="primary">★ {p('main')}</Badge>
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        {!main && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full"
            loading={busy === `main-${photo.id}`}
            disabled={busy !== null}
            onClick={onMain}
          >
            ★ {p('makeMain')}
          </Button>
        )}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy !== null || index === 0}
            onClick={() => onMove(-1)}
            aria-label={p('earlier')}
          >
            <span aria-hidden className="inline-block rtl:rotate-180">
              ←
            </span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy !== null || index === total - 1}
            onClick={() => onMove(1)}
            aria-label={p('later')}
          >
            <span aria-hidden className="inline-block rtl:rotate-180">
              →
            </span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ms-auto text-danger"
            loading={busy === `remove-${photo.id}`}
            disabled={busy !== null}
            onClick={onRemove}
          >
            {p('remove')}
          </Button>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg bg-muted-bg px-3 py-2 text-sm font-medium">
          <input
            type="checkbox"
            className="size-5 accent-[var(--brand-primary)]"
            checked={photo.showOnHome}
            disabled={homeBusy}
            onChange={(e) => void toggleHome(e.target.checked)}
          />
          <span>
            🏠 {p('showOnHome')}
            <span className="block text-xs font-normal text-muted">{p('showOnHomeHint')}</span>
          </span>
        </label>
        <TextField
          label={p('captionEn')}
          hideOptional
          value={en}
          maxLength={200}
          dir="ltr"
          onChange={(v) => {
            setEn(v);
            setSaved(false);
          }}
        />
        <TextField
          label={p('captionAr')}
          hideOptional
          value={ar}
          maxLength={200}
          dir="rtl"
          onChange={(v) => {
            setAr(v);
            setSaved(false);
          }}
        />
        <div className="flex items-center gap-3">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!dirty}
            loading={saving}
            onClick={save}
          >
            {p('saveCaption')}
          </Button>
          {saved && !dirty && (
            <span className="text-sm text-success">✓ {t('admin.common.saved')}</span>
          )}
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    </li>
  );
}
