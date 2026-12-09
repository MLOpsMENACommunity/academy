'use client';

import type { CheckInStatusDto, EventAttendanceDto } from '@academy/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Alert } from '@/components/ui/Alert';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { withReturnTo } from '@/lib/use-return-to';
import { useSearchParam } from '@/lib/use-search-param';
import { pick } from '@/lib/sessions';
import { AttendanceForm } from './AttendanceForm';

type Load = { kind: 'loading' } | { kind: 'notFound' } | { kind: 'error' } | { kind: 'ready'; status: CheckInStatusDto };

/**
 * The venue check-in, phone first: signed out → sign in or sign up (back here after);
 * signed in → the short form → "You're checked in". A wrong or closed code says so.
 */
export function CheckInFlow({ slug }: { slug: string }) {
  const { locale, t } = useI18n();
  const { user, loading } = useAuth();
  const code = useSearchParam('code');
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [done, setDone] = useState<EventAttendanceDto | null>(null);
  const [edit, setEdit] = useState(false);

  useEffect(() => {
    if (loading) return;
    let live = true;
    const q = code ? `?code=${encodeURIComponent(code)}` : '';
    api<CheckInStatusDto>(`/community-events/${slug}/check-in${q}`)
      .then((status) => live && setLoad({ kind: 'ready', status }))
      .catch((err) => live && setLoad({ kind: err instanceof ApiError && err.status === 404 ? 'notFound' : 'error' }));
    return () => {
      live = false;
    };
    // Re-read once signed in: the answer then carries the viewer's record.
  }, [slug, code, loading, user?.id]);

  if (loading || load.kind === 'loading') return <PageSpinner />;
  if (load.kind === 'notFound') return <Alert tone="danger">{t('events.checkIn.notFound')}</Alert>;
  if (load.kind === 'error') return <Alert tone="danger">{t('errors.generic')}</Alert>;

  const { status } = load;
  const e = status.event;
  const title = pick(locale, e.titleEn, e.titleAr);
  const eventHref = `/${locale}/events/${slug}`;
  const here = `/${locale}/events/${slug}/check-in${code ? `?code=${encodeURIComponent(code)}` : ''}`;
  const existing = done ?? status.attendance;

  const header = (
    <div className="mb-6">
      <p className="text-sm font-medium text-primary">{t('events.checkIn.title')}</p>
      <h1 className="mt-1 text-2xl leading-tight sm:text-3xl">{title}</h1>
      {(e.venueEn || e.city) && <p className="mt-1 text-muted">{[pick(locale, e.venueEn, e.venueAr), e.city].filter(Boolean).join(' · ')}</p>}
    </div>
  );

  // Checked in (just now, or earlier): the success screen.
  if (existing && !edit) {
    return (
      <div>
        {header}
        <Card className="text-center">
          <p aria-hidden className="mx-auto grid size-14 place-items-center rounded-full bg-success-soft text-2xl text-success">
            ✓
          </p>
          <h2 className="mt-4 text-2xl">{t(done ? 'events.checkIn.successTitle' : 'events.checkIn.alreadyTitle')}</h2>
          <p className="mt-2 text-muted">{t('events.checkIn.successBody', { name: existing.fullName })}</p>
          <div className="mt-6 flex flex-col items-center gap-3">
            <ButtonLink href={eventHref} size="lg" className="w-full sm:w-auto">
              {t('events.checkIn.toEvent')}
            </ButtonLink>
            <button type="button" className="min-h-11 text-[0.9375rem] font-medium text-primary underline underline-offset-4" onClick={() => setEdit(true)}>
              {t('events.checkIn.editDetails')}
            </button>
          </div>
        </Card>
      </div>
    );
  }

  // Editing an existing record needs no code; a new check-in needs an open one.
  if (!existing && status.state !== 'OPEN') {
    const key = status.state === 'NOT_YET' ? 'events.checkIn.notYet' : status.state === 'CLOSED' ? 'events.checkIn.closed' : 'events.checkIn.invalid';
    return (
      <div>
        {header}
        <Alert tone="warning" title={t(key)}>
          {t('events.checkIn.askTeam')}
        </Alert>
        <p className="mt-6">
          <Link href={eventHref} className="font-medium text-primary underline underline-offset-4">
            {t('events.checkIn.toEvent')}
          </Link>
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div>
        {header}
        <Card>
          <h2 className="text-xl">{t('events.checkIn.signInTitle')}</h2>
          <p className="mt-2 text-muted">{t('events.checkIn.signInBody')}</p>
          <div className="mt-5 flex flex-col gap-3">
            <ButtonLink href={withReturnTo(`/${locale}/register`, here)} size="lg" className="w-full">
              {t('events.checkIn.register')}
            </ButtonLink>
            <ButtonLink href={withReturnTo(`/${locale}/login`, here)} size="lg" variant="secondary" className="w-full">
              {t('events.checkIn.login')}
            </ButtonLink>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div>
      {header}
      <Card>
        <h2 className="text-xl">{t(existing ? 'events.checkIn.editTitle' : 'events.checkIn.formTitle')}</h2>
        <p className="mt-1 mb-5 text-sm text-muted">{t('events.checkIn.formBody')}</p>
        <AttendanceForm
          slug={slug}
          tracks={e.tracks}
          code={existing ? undefined : (code ?? undefined)}
          initial={existing}
          defaultName={user.name ?? ''}
          onSaved={(a) => {
            setDone(a);
            setEdit(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onCancel={existing ? () => setEdit(false) : undefined}
        />
      </Card>
    </div>
  );
}
