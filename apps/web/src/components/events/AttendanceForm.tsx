'use client';

import { EVENT_PHOTO_MAX_BYTES, eventAttendanceInputSchema, type EventAttendanceDto, type EventTrack } from '@academy/shared';
import Image from 'next/image';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { focusFirstInvalid, TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { issuesToErrors } from '@/lib/zod-errors';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * The short attendance form: name, job title or university, LinkedIn, an optional photo and the
 * event's tracks (hidden when it has none). With `code` it is the venue check-in (POST);
 * without, it edits one's own record (PUT, no code needed).
 */
export function AttendanceForm({
  slug,
  tracks,
  code,
  initial,
  defaultName = '',
  onSaved,
  onCancel,
}: {
  slug: string;
  tracks: EventTrack[];
  code?: string;
  initial?: EventAttendanceDto | null;
  defaultName?: string;
  onSaved: (a: EventAttendanceDto) => void;
  onCancel?: () => void;
}) {
  const { locale, t } = useI18n();
  const [fullName, setFullName] = useState(initial?.fullName ?? defaultName);
  const [headline, setHeadline] = useState(initial?.headline ?? '');
  const [linkedinUrl, setLinkedinUrl] = useState(initial?.linkedinUrl ?? '');
  const [picked, setPicked] = useState<string[]>(initial?.tracks ?? []);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function choose(file: File | undefined) {
    setErrors((p) => ({ ...p, photo: '' }));
    if (!file) return setPhoto(null);
    if (!PHOTO_TYPES.includes(file.type)) {
      setErrors((p) => ({ ...p, photo: t('events.form.photoType') }));
      return;
    }
    if (file.size > EVENT_PHOTO_MAX_BYTES) {
      setErrors((p) => ({ ...p, photo: t('events.form.photoSize') }));
      return;
    }
    setPhoto(file);
    setRemovePhoto(false);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = eventAttendanceInputSchema.safeParse({ fullName, headline, linkedinUrl, tracks: picked });
    if (!parsed.success) {
      setErrors(issuesToErrors(parsed.error.issues, t));
      focusFirstInvalid(formRef.current);
      return;
    }
    setErrors({});
    const body = new FormData();
    body.set('fullName', parsed.data.fullName);
    body.set('headline', parsed.data.headline);
    body.set('linkedinUrl', parsed.data.linkedinUrl ?? '');
    body.set('tracks', parsed.data.tracks.join(','));
    if (code) body.set('code', code);
    if (removePhoto) body.set('removePhoto', 'true');
    if (photo) body.set('photo', photo);
    setBusy(true);
    try {
      const saved = await api<EventAttendanceDto>(`/community-events/${slug}/${code ? 'check-in' : 'attendance'}`, { method: code ? 'POST' : 'PUT', body });
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError && err.errors.length) setErrors(err.fieldErrors());
      setError(err instanceof ApiError && err.code?.startsWith('CHECK_IN_') ? t(checkInErrorKey(err.code)) : errorMessage(err, t));
      setBusy(false);
    }
  }

  const hasPhoto = Boolean(photo) || (Boolean(initial?.hasPhoto) && !removePhoto);

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-5">
      {error && <Alert tone="danger">{error}</Alert>}
      <TextField label={t('events.form.fullName')} required autoComplete="name" value={fullName} onChange={setFullName} error={errors.fullName} maxLength={120} />
      <TextField
        label={t('events.form.headline')}
        hint={t('events.form.headlineHint')}
        required
        autoComplete="organization-title"
        value={headline}
        onChange={setHeadline}
        error={errors.headline}
        maxLength={160}
      />
      <TextField
        label={t('events.form.linkedin')}
        hint={t('events.form.linkedinHint')}
        type="url"
        inputMode="url"
        dir="ltr"
        autoComplete="url"
        placeholder="https://www.linkedin.com/in/…"
        value={linkedinUrl}
        onChange={setLinkedinUrl}
        error={errors.linkedinUrl}
      />

      {tracks.length > 0 && (
        <fieldset>
          <legend className="text-sm font-semibold text-fg">{t('events.form.tracks')}</legend>
          <p className="mt-1 text-xs text-muted">{t('events.form.tracksHint')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {tracks.map((tr) => {
              const on = picked.includes(tr.key);
              return (
                <label
                  key={tr.key}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-[0.9375rem] ${on ? 'border-primary bg-primary/10 text-fg' : 'border-line text-body'}`}
                >
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={on}
                    onChange={() => setPicked((p) => (on ? p.filter((k) => k !== tr.key) : [...p, tr.key]))}
                  />
                  {(locale === 'ar' && tr.ar) || tr.en}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div>
        <p className="text-sm font-semibold text-fg">
          {t('events.form.photo')} <span className="font-normal text-muted">({t('common.optional')})</span>
        </p>
        <p className="mt-1 text-xs text-muted">{t('events.form.photoHint')}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          {preview ? (
            <Image src={preview} alt={t('events.form.photoPreview')} width={96} height={96} unoptimized className="size-24 rounded-full object-cover" />
          ) : hasPhoto ? (
            <Image
              src={`/api/community-events/${slug}/attendance/photo?v=${encodeURIComponent(initial?.updatedAt ?? '')}`}
              alt={t('events.form.photoPreview')}
              width={96}
              height={96}
              unoptimized
              className="size-24 rounded-full object-cover"
            />
          ) : null}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id={`photo-${slug}`} onChange={(e) => choose(e.target.files?.[0])} />
          <label htmlFor={`photo-${slug}`} className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line px-4 text-[0.9375rem] font-medium hover:bg-muted-bg">
            {hasPhoto ? t('events.form.photoChange') : t('events.form.photoAdd')}
          </label>
          {hasPhoto && (
            <button
              type="button"
              className="inline-flex min-h-11 items-center text-[0.9375rem] text-danger underline underline-offset-4"
              onClick={() => {
                setPhoto(null);
                if (fileRef.current) fileRef.current.value = '';
                if (initial?.hasPhoto) setRemovePhoto(true);
              }}
            >
              {t('events.form.photoRemove')}
            </button>
          )}
        </div>
        {errors.photo && <p className="mt-2 text-sm text-danger">{errors.photo}</p>}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="submit" size="lg" className="w-full sm:w-auto" loading={busy}>
          {code ? t('events.form.checkIn') : t('events.form.save')}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" size="lg" onClick={onCancel} disabled={busy}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}

export function checkInErrorKey(code: string | undefined): string {
  if (code === 'CHECK_IN_NOT_YET') return 'events.checkIn.notYet';
  if (code === 'CHECK_IN_CLOSED') return 'events.checkIn.closed';
  return 'events.checkIn.invalid';
}
