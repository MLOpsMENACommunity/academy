'use client';

import { consultantApplicationSchema, type ConsultantEligibilityDto, type ConsultantSettingsDto, type ConsultationBookingAdminDto, type ExpertOverviewDto, type GoogleCalendarStatusDto } from '@academy/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { CouponsPanel } from '@/components/admin/CouponsPanel';
import { TextAreaField, TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonClass } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { issuesToErrors } from '@/lib/zod-errors';
import { viewerTimezone } from '@/lib/format';
import { ConsultantSettingsForm } from './ConsultantSettingsForm';
import { egp, StatusBadge, whenLabel } from './shared';
import { pick } from '@/lib/sessions';

type Overview = ExpertOverviewDto;

/**
 * On /speaker and /consultations: a short card for experts (their upcoming calls, or where their
 * request stands), and for speakers not set up yet an invitation to ask. Nothing for anyone else.
 */
export function ExpertPortalCard() {
  const { locale, t } = useI18n();
  const { user } = useAuth();
  const [card, setCard] = useState<{ title: string; body: string; action: string } | null>(null);
  useEffect(() => {
    if (!user) return;
    api<Overview>('/consultations/expert')
      .then((o) => {
        const upcoming = o.bookings.filter((b) => b.status === 'CONFIRMED' && b.startsAt !== null && new Date(b.startsAt).getTime() > Date.now()).length;
        const body =
          o.application.status === 'PENDING'
            ? t('consultations.portal.pendingBody')
            : o.application.status === 'DENIED'
              ? t('consultations.portal.deniedBody')
              : t('consultations.portal.cardBody', { count: upcoming });
        setCard({ title: t('consultations.portal.title'), body, action: t('consultations.portal.open') });
      })
      .catch((err) => {
        if (!(err instanceof ApiError && err.status === 404)) return setCard(null);
        // Not set up: speakers may ask to offer consultations.
        api<ConsultantEligibilityDto>('/consultations/expert/application')
          .then((e) => setCard(e.eligible ? { title: t('consultations.portal.offerTitle'), body: t('consultations.portal.offerBody'), action: t('consultations.portal.offerOpen') } : null))
          .catch(() => setCard(null));
      });
  }, [user, t]);
  if (!card) return null;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <div className="max-w-2xl">
        <h2 className="text-xl">{card.title}</h2>
        <p className="mt-1 text-muted">{card.body}</p>
      </div>
      <Link href={`/${locale}/consultations/expert`} className={buttonClass('secondary', 'md')}>
        {card.action}
      </Link>
    </Card>
  );
}

/** /consultations/expert: the expert's bookings (name and note, never the student's email), Google Calendar and settings. */
export function ExpertPortal() {
  const { locale, t } = useI18n();
  const [data, setData] = useState<Overview | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'notSetUp' | 'canApply' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [tz, setTz] = useState('Africa/Cairo');
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Overview>('/consultations/expert')
      .then((o) => {
        setData(o);
        setState('ready');
      })
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 404) {
          // Not set up: a speaker may ask to offer consultations.
          const e = await api<ConsultantEligibilityDto>('/consultations/expert/application').catch(() => null);
          setState(e?.eligible ? 'canApply' : 'notSetUp');
        } else {
          setError(errorMessage(err, t));
          setState('error');
        }
      });
  }, [t]);
  useEffect(() => {
    setTz(viewerTimezone());
    load();
  }, [load]);

  if (state === 'loading') return <PageSpinner />;
  if (state === 'notSetUp') return <Alert tone="info">{t('consultations.portal.notSetUp')}</Alert>;
  if (state === 'canApply')
    return (
      <div className="flex flex-col gap-6">
        <Link href={`/${locale}/consultations`} className="text-[0.9375rem] text-muted hover:text-fg">
          {t('consultations.portal.back')}
        </Link>
        <ApplyCard onSent={load} />
      </div>
    );
  if (state === 'error' || !data) return <Alert tone="danger">{error}</Alert>;
  const { application } = data;
  const approved = application.status === 'APPROVED';

  const now = Date.now();
  // Booked calls still ahead, then paid ones the student hasn't booked a time for yet.
  const upcoming = [
    ...data.bookings.filter((b) => b.status === 'CONFIRMED' && b.endsAt !== null && new Date(b.endsAt).getTime() > now),
    ...data.bookings.filter((b) => b.status === 'PAID'),
  ];

  async function cancel(id: string) {
    setBusy(true);
    setError(null);
    try {
      const b = await api<ConsultationBookingAdminDto>(`/consultations/expert/bookings/${id}/cancel`, { method: 'POST', json: { reason } });
      setData((d) => d && { ...d, bookings: d.bookings.map((x) => (x.id === id ? b : x)) });
      setCancelling(null);
      setReason('');
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href={`/${locale}/consultations`} className="text-[0.9375rem] text-muted hover:text-fg">
          {t('consultations.portal.back')}
        </Link>
        <h1 className="mt-3 text-3xl">{t('consultations.portal.title')}</h1>
        {approved && <p className="mt-2 max-w-2xl text-muted">{t(data.settings.enabled ? 'consultations.portal.listed' : 'consultations.portal.notListed')}</p>}
      </div>

      {application.status === 'PENDING' && <Alert tone="info">{t('consultations.portal.status.PENDING')}</Alert>}
      {application.status === 'DENIED' && (
        <div className="flex flex-col gap-3">
          <Alert tone="warning">
            <p>{t('consultations.portal.status.DENIED')}</p>
            {application.decisionNote && (
              <p dir="auto" className="mt-1 whitespace-pre-line">
                {application.decisionNote}
              </p>
            )}
          </Alert>
          <ApplyCard onSent={load} again initial={application.message} />
        </div>
      )}
      {approved && <ListingCard settings={data.settings} onChange={(settings) => setData((d) => d && { ...d, settings })} />}

      <section aria-labelledby="bookings" className="flex flex-col gap-3">
        <h2 id="bookings" className="text-xl">
          {t('consultations.portal.upcoming')}
        </h2>
        {error && <Alert tone="danger">{error}</Alert>}
        {upcoming.length === 0 ? (
          <p className="text-muted">{t('consultations.portal.none')}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {upcoming.map((b) => (
              <li key={b.id}>
                <Card className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="flex-1 font-medium text-fg">
                      {b.student.name} · {b.startsAt ? whenLabel(b.startsAt, locale, tz) : t('consultations.portal.noTimeYet')} · {b.offering && `${pick(locale, b.offering.nameEn, b.offering.nameAr)} · `}
                      {t('consultations.minutes', { min: b.durationMin })}
                    </p>
                    <StatusBadge status={b.status} t={t} />
                  </div>
                  <p className="text-[0.875rem] text-muted">
                    {b.reference} · {egp(b.priceEgp, locale)}
                  </p>
                  {b.note && <p className="text-[0.9375rem] whitespace-pre-line text-body">{b.note}</p>}
                  {b.canCancel &&
                    (cancelling === b.id ? (
                      <div className="flex flex-col gap-2">
                        <TextField label={t('consultations.booking.cancelReason')} value={reason} onChange={setReason} maxLength={500} />
                        <div className="flex gap-2">
                          <Button type="button" variant="danger" size="sm" loading={busy} onClick={() => void cancel(b.id)}>
                            {t('consultations.booking.cancelYes')}
                          </Button>
                          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setCancelling(null)}>
                            {t('consultations.booking.keep')}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setCancelling(b.id)}>
                        {t('consultations.booking.cancel')}
                      </Button>
                    ))}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.google.available && <GoogleCard status={data.google} onChange={(google) => setData((d) => d && { ...d, google })} />}

      <section aria-labelledby="settings" className="flex flex-col gap-3">
        <h2 id="settings" className="text-xl">
          {t('consultations.portal.settings')}
        </h2>
        <Card>
          <ConsultantSettingsForm
            initial={data.settings}
            withEnabled={false}
            onSave={async (body) => {
              const next = await api<ConsultantSettingsDto>('/consultations/expert/settings', { method: 'PUT', json: body });
              setData((d) => d && { ...d, settings: next });
              return next;
            }}
          />
        </Card>
      </section>

      {approved && (
        <section aria-labelledby="coupons" className="flex flex-col gap-3">
          <h2 id="coupons" className="text-xl">
            {t('consultations.portal.coupons.title')}
          </h2>
          <CouponsPanel expert />
        </section>
      )}
    </div>
  );
}

/** A speaker asks to offer consultations (again, after a denial); the speakers team answers. */
function ApplyCard({ onSent, again = false, initial = '' }: { onSent: () => void; again?: boolean; initial?: string }) {
  const { t } = useI18n();
  const [message, setMessage] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    const parsed = consultantApplicationSchema.safeParse({ message });
    if (!parsed.success) {
      setError(issuesToErrors(parsed.error.issues, t).message ?? null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api('/consultations/expert/application', { method: 'POST', json: parsed.data });
      onSent();
    } catch (err) {
      setError(errorMessage(err, t));
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      {!again && (
        <div>
          <h1 className="text-2xl">{t('consultations.portal.apply.title')}</h1>
          <p className="mt-2 max-w-2xl text-muted">{t('consultations.portal.apply.intro')}</p>
        </div>
      )}
      <TextAreaField label={t('consultations.portal.apply.message')} hint={t('consultations.portal.apply.messageHint')} value={message} onChange={setMessage} maxLength={1500} rows={5} dir="auto" required />
      {error && <Alert tone="danger">{error}</Alert>}
      <Button type="button" className="self-start" loading={busy} onClick={() => void send()}>
        {t(again ? 'consultations.portal.status.askAgain' : 'consultations.portal.apply.send')}
      </Button>
    </Card>
  );
}

/** An approved expert shows or hides themselves on the consultations page. */
function ListingCard({ settings, onChange }: { settings: ConsultantSettingsDto; onChange: (s: ConsultantSettingsDto) => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      onChange(await api<ConsultantSettingsDto>('/consultations/expert/listing', { method: 'PUT', json: { enabled: !settings.enabled } }));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="listing" className="flex flex-col gap-3">
      <h2 id="listing" className="text-xl">
        {t('consultations.portal.listing.title')}
      </h2>
      <Card className="flex flex-col gap-3">
        <p className="text-body">{t(settings.enabled ? 'consultations.portal.listing.on' : 'consultations.portal.listing.off')}</p>
        {!settings.enabled && <p className="text-[0.875rem] text-muted">{t('consultations.portal.listing.needs')}</p>}
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="button" variant={settings.enabled ? 'secondary' : 'primary'} className="self-start" loading={busy} onClick={() => void toggle()}>
          {t(settings.enabled ? 'consultations.portal.listing.hide' : 'consultations.portal.listing.show')}
        </Button>
      </Card>
    </section>
  );
}

/** Connect Google Calendar: busy times hide slots, and paid calls get an event with a Meet link. */
function GoogleCard({ status, onChange }: { status: GoogleCalendarStatusDto; onChange: (s: GoogleCalendarStatusDto) => void }) {
  const { t } = useI18n();
  // Back from Google: ?google=connected | cancelled | permissions | failed (read once, then dropped from the address).
  const [result, setResult] = useState<string | null>(null);
  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('google');
    if (!r) return;
    setResult(r);
    window.history.replaceState(null, '', window.location.pathname);
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await api<{ url: string }>('/consultations/expert/google/connect', { method: 'POST' });
      window.location.assign(url);
    } catch (err) {
      setError(errorMessage(err, t));
      setBusy(false);
    }
  }
  async function disconnect() {
    setBusy(true);
    setError(null);
    try {
      onChange(await api<GoogleCalendarStatusDto>('/consultations/expert/google', { method: 'DELETE' }));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  const broken = status.connected && status.error;
  return (
    <section aria-labelledby="google" className="flex flex-col gap-3">
      <h2 id="google" className="text-xl">
        {t('consultations.google.title')}
      </h2>
      <Card className="flex flex-col gap-3">
        {result && result !== 'connected' && <Alert tone="warning">{t(`consultations.google.result.${result}`)}</Alert>}
        {result === 'connected' && !broken && <Alert tone="success">{t('consultations.google.result.connected')}</Alert>}
        {broken ? (
          <Alert tone="warning">{t('consultations.google.expired')}</Alert>
        ) : status.connected ? (
          <p className="text-body">{t('consultations.google.connected', { email: status.email ?? '' })}</p>
        ) : (
          <p className="text-body">{t('consultations.google.intro')}</p>
        )}
        <p className="text-[0.875rem] text-muted">{t('consultations.google.privacy')}</p>
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex flex-wrap gap-2">
          {(!status.connected || broken) && (
            <Button type="button" onClick={() => void connect()} loading={busy}>
              {t(broken ? 'consultations.google.reconnect' : 'consultations.google.connect')}
            </Button>
          )}
          {status.connected && (
            <Button type="button" variant="secondary" onClick={() => void disconnect()} disabled={busy}>
              {t('consultations.google.disconnect')}
            </Button>
          )}
        </div>
      </Card>
    </section>
  );
}
