'use client';

import {
  linkedInShareUrl,
  PUBLIC_BIO_MAX,
  PUBLIC_HEADLINE_MAX,
  PUBLIC_PHOTO_MAX_BYTES,
  publicProfilePath,
  publicProfileUpdateSchema,
  type MyPublicProfileDto,
} from '@academy/shared';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckboxField, TextAreaField, TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonClass } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { absoluteUrl } from '@/lib/site';
import { issuesToErrors } from '@/lib/zod-errors';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
type Form = Omit<
  MyPublicProfileDto,
  'saved' | 'photo' | 'suggestedHandle' | 'hiddenByAdmin' | 'featureOff'
>;

/** Profile → Public page: the student's own page at /u/{handle}, off until they turn it on. */
export function PublicPageSettings() {
  const { locale, t } = useI18n();
  const [data, setData] = useState<MyPublicProfileDto | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const take = (d: MyPublicProfileDto) => {
    setData(d);
    const {
      saved: _s,
      photo: _p,
      suggestedHandle: _h,
      hiddenByAdmin: _a,
      featureOff: _f,
      ...f
    } = d;
    setForm(f);
  };
  useEffect(() => {
    api<MyPublicProfileDto>('/me/public-profile')
      .then(take)
      .catch((e) => setError(errorMessage(e, t)));
  }, [t]);

  if (error && !data) return <Alert tone="danger">{error}</Alert>;
  if (!data || !form) return <p className="text-muted">{t('common.loading')}</p>;

  const set = (patch: Partial<Form>) => {
    setSaved(false);
    setForm({ ...form, ...patch });
  };
  const link = absoluteUrl(publicProfilePath(locale, data.handle));
  const live = data.saved && data.enabled && !data.hiddenByAdmin && !data.featureOff;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = publicProfileUpdateSchema.safeParse(form);
    if (!parsed.success) return setErrors(issuesToErrors(parsed.error.issues, t));
    setErrors({});
    setBusy(true);
    try {
      take(
        await api<MyPublicProfileDto>('/me/public-profile', { method: 'PUT', json: parsed.data }),
      );
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'HANDLE_TAKEN')
        setErrors({ handle: t('publicPage.handleTaken') });
      else setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    setError(null);
    if (!PHOTO_TYPES.includes(file.type)) return setError(t('publicPage.photoType'));
    if (file.size > PUBLIC_PHOTO_MAX_BYTES) return setError(t('publicPage.photoSize'));
    const body = new FormData();
    body.append('photo', file);
    setPhotoBusy(true);
    try {
      take(await api<MyPublicProfileDto>('/me/public-profile/photo', { method: 'POST', body }));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setPhotoBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function removePhoto() {
    setPhotoBusy(true);
    try {
      take(await api<MyPublicProfileDto>('/me/public-profile/photo', { method: 'DELETE' }));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setPhotoBusy(false);
    }
  }

  const share = async () => {
    try {
      await navigator.clipboard?.writeText(`${t('publicPage.caption')}\n\n${link}`);
      setNote(t('share.captionCopied'));
    } catch {
      setNote(null);
    }
    window.open(linkedInShareUrl(link), '_blank', 'noopener');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-card border border-line bg-card p-5 sm:p-8">
        <h2 className="text-xl">{t('publicPage.title')}</h2>
        <p className="mt-1 text-sm text-muted">{t('publicPage.intro')}</p>

        {data.featureOff && (
          <Alert tone="info" className="mt-4">
            {t('publicPage.featureOff')}
          </Alert>
        )}
        {data.hiddenByAdmin && (
          <Alert tone="warning" className="mt-4">
            {t('publicPage.hiddenByAdmin')}
          </Alert>
        )}

        {live && (
          <div
            className="mt-5 flex flex-wrap items-center gap-3 rounded-lg bg-primary-soft p-4"
            data-testid="public-page-live"
          >
            <span className="min-w-0 flex-1 text-sm text-fg">
              {t('publicPage.liveAt')}{' '}
              <bdi dir="ltr" className="break-all font-medium">
                {link}
              </bdi>
            </span>
            <Link
              href={publicProfilePath(locale, data.handle)}
              target="_blank"
              className={buttonClass('secondary', 'sm')}
            >
              {t('publicPage.view')}
            </Link>
            <button
              type="button"
              onClick={() => void share()}
              className={buttonClass('primary', 'sm')}
            >
              {t('share.linkedin')}
            </button>
            {note && (
              <p role="status" className="w-full text-xs text-success">
                {note}
              </p>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-4">
          {data.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- the owner's own photo, through the API
            <img
              src={`/api/me/public-profile/photo?v=${data.photo}`}
              alt={t('publicPage.photoAlt')}
              className="size-24 rounded-full border border-line object-cover"
            />
          ) : (
            <span
              className="grid size-24 place-items-center rounded-full bg-muted-bg text-3xl"
              aria-hidden
            >
              🙂
            </span>
          )}
          <div className="flex flex-col gap-2">
            <input
              ref={fileInput}
              type="file"
              accept={PHOTO_TYPES.join(',')}
              className="sr-only"
              id="public-photo"
              onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
              disabled={!data.saved || photoBusy}
            />
            <div className="flex flex-wrap gap-2">
              <label
                htmlFor="public-photo"
                className={`${buttonClass('secondary', 'sm')} ${!data.saved || photoBusy ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}
              >
                {data.photo ? t('publicPage.changePhoto') : t('publicPage.addPhoto')}
              </label>
              {data.photo && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void removePhoto()}
                  disabled={photoBusy}
                >
                  {t('publicPage.removePhoto')}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted">
              {data.saved ? t('publicPage.photoHint') : t('publicPage.saveFirst')}
            </p>
          </div>
        </div>

        <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
          <CheckboxField
            label={t('publicPage.enabled')}
            hint={t('publicPage.enabledHint')}
            checked={form.enabled}
            onChange={(enabled) => set({ enabled })}
          />
          <TextField
            label={t('publicPage.handle')}
            hint={t('publicPage.handleHint', {
              url: absoluteUrl(publicProfilePath(locale, form.handle || '…')),
            })}
            dir="ltr"
            required
            value={form.handle}
            error={errors.handle}
            onChange={(handle) => set({ handle: handle.toLowerCase() })}
          />
          <TextField
            label={t('publicPage.headline')}
            hint={t('publicPage.headlineHint')}
            maxLength={PUBLIC_HEADLINE_MAX}
            dir="auto"
            value={form.headline}
            error={errors.headline}
            onChange={(headline) => set({ headline })}
          />
          <TextAreaField
            label={t('publicPage.bio')}
            hint={t('publicPage.bioHint', { max: PUBLIC_BIO_MAX })}
            maxLength={PUBLIC_BIO_MAX}
            rows={5}
            dir="auto"
            value={form.bio}
            error={errors.bio}
            onChange={(bio) => set({ bio })}
          />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-medium text-fg">{t('publicPage.showLegend')}</legend>
            <CheckboxField
              label={t('publicPage.showLinks')}
              hint={t('publicPage.showLinksHint')}
              checked={form.showLinks}
              onChange={(showLinks) => set({ showLinks })}
            />
            <CheckboxField
              label={t('publicPage.showCertificates')}
              checked={form.showCertificates}
              onChange={(showCertificates) => set({ showCertificates })}
            />
            <CheckboxField
              label={t('publicPage.showBadges')}
              checked={form.showBadges}
              onChange={(showBadges) => set({ showBadges })}
            />
            <CheckboxField
              label={t('publicPage.showPoints')}
              checked={form.showPoints}
              onChange={(showPoints) => set({ showPoints })}
            />
          </fieldset>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="flex items-center gap-3">
            <Button type="submit" loading={busy}>
              {t('publicPage.save')}
            </Button>
            <span role="status" className="text-sm text-success">
              {saved ? `✓ ${t('admin.common.saved')}` : ''}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
