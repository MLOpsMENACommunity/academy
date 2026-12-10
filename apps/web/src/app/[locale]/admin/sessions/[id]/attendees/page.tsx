'use client';

import { eventAttendanceInputSchema, readTracks, type AdminAttendeeDto } from '@academy/shared';
import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { AdminEvent } from '@/components/admin/EventForm';
import { TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { downloadViaApi } from '@/lib/download';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, viewerTimezone } from '@/lib/format';
import { issuesToErrors } from '@/lib/zod-errors';

/** Who attended a community event: check-ins and people the team added. CSV, add by email, edit, remove. */
export default function EventAttendees() {
  const { locale, t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [event, setEvent] = useState<AdminEvent | null>(null);
  const [rows, setRows] = useState<AdminAttendeeDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [e, r] = await Promise.all([api<AdminEvent>(`/admin/events/${id}`), api<AdminAttendeeDto[]>(`/admin/community-events/${id}/attendees`)]);
    setEvent(e);
    setRows(r);
  }, [id]);

  useEffect(() => {
    load().catch((err) => setError(t(err instanceof ApiError && err.status === 404 ? 'errors.notFound' : 'errors.generic')));
  }, [load, t]);

  async function csv() {
    if (!event) return;
    setBusy(true);
    try {
      await downloadViaApi(`/admin/community-events/${id}/attendees.csv`, `event-attendees-${event.slug}.csv`);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function remove(a: AdminAttendeeDto) {
    if (!window.confirm(t('events.admin.removeConfirm', { name: a.fullName || a.email }))) return;
    try {
      await api(`/admin/community-events/${id}/attendees/${a.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  const tracks = readTracks(event?.tracks);
  const trackName = (k: string) => {
    const x = tracks.find((tr) => tr.key === k);
    return x ? (locale === 'ar' && x.ar) || x.en : k;
  };

  return (
    <div>
      <Link href={event ? `/${locale}/admin/sessions/${id}` : `/${locale}/admin/sessions`} className="inline-flex min-h-11 items-center text-sm text-muted hover:underline">
        <span aria-hidden className="inline-block rtl:rotate-180">←</span> {event ? (locale === 'ar' && event.titleAr) || event.titleEn : t('admin.sessions.title')}
      </Link>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl">{t('events.admin.attendees')}</h1>
        <Button variant="secondary" onClick={csv} loading={busy} disabled={!rows?.length}>
          {t('admin.sessions.csv')}
        </Button>
      </div>
      {rows && <p className="mt-2 text-sm text-muted">{t('events.admin.attendeeCount', { count: rows.length })}</p>}
      {error && (
        <Alert tone="danger" className="mt-4">
          {error}
        </Alert>
      )}

      <AddAttendee eventId={id} onAdded={() => load().catch(() => undefined)} />

      {!rows && !error && <p className="mt-5 text-muted">{t('admin.common.loading')}</p>}
      {rows?.length === 0 && <p className="mt-5 rounded-card border border-dashed border-line-strong/50 p-8 text-center text-muted">{t('events.admin.noAttendees')}</p>}
      {rows && rows.length > 0 && (
        <ul className="mt-5 divide-y divide-line rounded-card border border-line bg-card">
          {rows.map((a) => (
            <li key={a.id} className="p-4 text-sm">
              {editing === a.id ? (
                <EditAttendee
                  eventId={id}
                  a={a}
                  onDone={() => {
                    setEditing(null);
                    load().catch(() => undefined);
                  }}
                />
              ) : (
                <div className="flex flex-wrap items-start gap-4">
                  {a.hasPhoto ? (
                    <Image src={`/api/admin/community-events/${id}/attendees/${a.id}/photo`} alt="" width={48} height={48} unoptimized className="size-12 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span aria-hidden className="size-12 shrink-0 rounded-full bg-muted-bg" />
                  )}
                  <div className="min-w-0 flex-1 basis-60 space-y-0.5">
                    <p className="flex flex-wrap items-center gap-2">
                      {a.teamAccount ? (
                        <span className="font-medium">{a.fullName || a.email}</span>
                      ) : (
                        <Link href={`/${locale}/admin/students/${a.userId}`} className="font-medium text-primary hover:underline">
                          {a.fullName || a.email}
                        </Link>
                      )}
                      {a.teamAccount && <Badge tone="neutral">{t('events.admin.teamAccount')}</Badge>}
                      <Badge tone={a.source === 'ADMIN' ? 'info' : 'success'}>{t(a.source === 'ADMIN' ? 'events.admin.sourceAdmin' : 'events.admin.sourceCheckIn')}</Badge>
                    </p>
                    <p className="truncate text-muted ltr-embed">{a.email}</p>
                    {a.headline && <p className="text-body">{a.headline}</p>}
                    {a.linkedinUrl && (
                      <a href={a.linkedinUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-primary underline" dir="ltr">
                        {a.linkedinUrl}
                      </a>
                    )}
                    {a.tracks.length > 0 && <p className="text-muted">{a.tracks.map(trackName).join(' · ')}</p>}
                    <p className="text-muted">{formatDateTime(a.checkedInAt, locale, viewerTimezone())}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(a.id)}>
                      {t('common.edit')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(a)}>
                      {t('events.admin.remove')}
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AddAttendee({ eventId, onAdded }: { eventId: string; onAdded: () => void }) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await api(`/admin/community-events/${eventId}/attendees`, { method: 'POST', json: { email } });
      setEmail('');
      setDone(true);
      onAdded();
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'ACCOUNT_NOT_FOUND' ? t('events.admin.noAccount') : err instanceof ApiError && err.code === 'ALREADY_ATTENDING' ? t('events.admin.already') : errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mt-5">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3" noValidate>
        <TextField className="min-w-60 flex-1" label={t('events.admin.addByEmail')} hint={t('events.admin.addByEmailHint')} type="email" dir="ltr" value={email} onChange={setEmail} />
        <Button type="submit" loading={busy} disabled={!email.trim()}>
          {t('events.admin.add')}
        </Button>
      </form>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      {done && <p className="mt-2 text-sm text-success">✓ {t('events.admin.added')}</p>}
    </Card>
  );
}

function EditAttendee({ eventId, a, onDone }: { eventId: string; a: AdminAttendeeDto; onDone: () => void }) {
  const { t } = useI18n();
  const [fullName, setFullName] = useState(a.fullName);
  const [headline, setHeadline] = useState(a.headline);
  const [linkedinUrl, setLinkedinUrl] = useState(a.linkedinUrl ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = eventAttendanceInputSchema.safeParse({ fullName, headline, linkedinUrl, tracks: a.tracks });
    if (!parsed.success) return setErrors(issuesToErrors(parsed.error.issues, t));
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/community-events/${eventId}/attendees/${a.id}`, { method: 'PUT', json: { ...parsed.data, removePhoto: undefined } });
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.errors.length) setErrors(err.fieldErrors());
      setError(errorMessage(err, t));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3" noValidate>
      <TextField label={t('events.form.fullName')} required value={fullName} onChange={setFullName} error={errors.fullName} maxLength={120} />
      <TextField label={t('events.form.headline')} required value={headline} onChange={setHeadline} error={errors.headline} maxLength={160} />
      <TextField label={t('events.form.linkedin')} dir="ltr" value={linkedinUrl} onChange={setLinkedinUrl} error={errors.linkedinUrl} />
      {error && <p className="text-sm text-danger sm:col-span-3">{error}</p>}
      <div className="flex gap-2 sm:col-span-3">
        <Button type="submit" size="sm" loading={busy}>
          {t('admin.common.save')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone} disabled={busy}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  );
}
