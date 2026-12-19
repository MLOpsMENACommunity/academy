'use client';

import {
  CONSULTATION_REQUEST_STATUSES,
  CONSULTATION_STATUSES,
  CONSULTATION_WALLET_LABELS,
  hasAdminPermission,
  type AdminConsultantRowDto,
  type ConsultantSettingsDto,
  type ConsultationBookingAdminDto,
  type ConsultationRequestDto,
  type ConsultationRequestStatus,
  type ConsultationStatus,
  type ConsultantSettingsBody,
} from '@academy/shared';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { CouponsPanel } from '@/components/admin/CouponsPanel';
import { ConsultantSettingsForm, EMPTY_SETTINGS } from '@/components/consultations/ConsultantSettingsForm';
import { egp, expertName, offeringPrice, StatusBadge, whenLabel } from '@/components/consultations/shared';
import { SelectField, TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { viewerTimezone } from '@/lib/format';
import { pick } from '@/lib/sessions';

type Tab = 'bookings' | 'requests' | 'coupons' | 'experts';

/** Admin → Consultations: bookings and payments (FINANCE), who is listed and how (SPEAKERS). */
export default function AdminConsultationsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const tabs: Tab[] = [
    ...(hasAdminPermission(user, ['FINANCE']) ? (['bookings', 'requests', 'coupons'] as const) : []),
    ...(hasAdminPermission(user, ['SPEAKERS']) ? (['experts'] as const) : []),
  ];
  const [tab, setTab] = useState<Tab | null>(null);
  const shown = tab && tabs.includes(tab) ? tab : tabs[0];
  if (!shown) return null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[1.75rem]">{t('consultations.admin.title')}</h1>
        <p className="mt-1 text-muted">{t('consultations.admin.intro')}</p>
      </div>
      {tabs.length > 1 && (
        <div role="tablist" aria-label={t('consultations.admin.title')} className="flex gap-1 border-b border-line">
          {tabs.map((k) => (
            <button
              key={k}
              role="tab"
              type="button"
              aria-selected={shown === k}
              onClick={() => setTab(k)}
              className={`min-h-10 border-b-2 px-3 text-sm font-semibold ${shown === k ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-fg'}`}
            >
              {t(`consultations.admin.tabs.${k}`)}
            </button>
          ))}
        </div>
      )}
      <div role="tabpanel">
        {shown === 'bookings' ? <Bookings /> : shown === 'requests' ? <Requests /> : shown === 'coupons' ? <CouponsPanel consultations /> : <Experts />}
      </div>
    </div>
  );
}

const REQUEST_TONE: Record<ConsultationRequestStatus, 'warning' | 'info' | 'neutral'> = { NEW: 'warning', CONTACTED: 'info', CLOSED: 'neutral' };

/** Requests for consultations invoiced by hand (e.g. company consultations): contact them, then close. */
function Requests() {
  const { locale, t } = useI18n();
  const [rows, setRows] = useState<ConsultationRequestDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tz, setTz] = useState('Africa/Cairo');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    setTz(viewerTimezone());
    api<ConsultationRequestDto[]>('/admin/consultations/requests')
      .then(setRows)
      .catch((err) => setError(errorMessage(err, t)));
  }, [t]);

  async function setStatus(id: string, status: ConsultationRequestStatus) {
    setBusy(id);
    setError(null);
    try {
      await api(`/admin/consultations/requests/${id}/status`, { method: 'POST', json: { status } });
      setRows((r) => r && r.map((x) => (x.id === id ? { ...x, status } : x)));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[0.9375rem] text-muted">{t('consultations.admin.requestsIntro')}</p>
      {error && <Alert tone="danger">{error}</Alert>}
      {!rows ? (
        <PageSpinner />
      ) : rows.length === 0 ? (
        <p className="text-muted">{t('consultations.admin.noRequests')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Card className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="flex-1 font-medium text-fg">
                    {r.company} · {expertName(r.consultant, locale)} · {pick(locale, r.offeringNameEn, r.offeringNameAr)} · {offeringPrice(r, locale)}
                  </p>
                  <Badge tone={REQUEST_TONE[r.status]}>{t(`consultations.admin.requestStatus.${r.status}`)}</Badge>
                </div>
                <p className="text-[0.9375rem] text-body">
                  {r.requester.name} · <span dir="ltr">{r.requester.email}</span>
                  {r.phone && (
                    <>
                      {' · '}
                      <span dir="ltr">{r.phone}</span>
                    </>
                  )}
                </p>
                <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-body">{r.message}</p>
                <p className="text-[0.875rem] text-muted">{t('consultations.admin.submitted', { time: whenLabel(r.createdAt, locale, tz) })}</p>
                <div className="flex flex-wrap gap-2">
                  {CONSULTATION_REQUEST_STATUSES.filter((st) => st !== r.status).map((st) => (
                    <Button key={st} type="button" variant="secondary" size="sm" loading={busy === r.id} onClick={() => void setStatus(r.id, st)}>
                      {t(`consultations.admin.markRequest.${st}`)}
                    </Button>
                  ))}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Bookings() {
  const { locale, t } = useI18n();
  const [status, setStatus] = useState<ConsultationStatus | ''>('PAYMENT_REVIEW');
  const [rows, setRows] = useState<ConsultationBookingAdminDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tz, setTz] = useState('Africa/Cairo');
  const [acting, setActing] = useState<{ id: string; kind: 'approve' | 'reject' | 'cancel' } | null>(null);
  const [reason, setReason] = useState('');
  const [shots, setShots] = useState<Record<string, { url: string; mime: string | null }>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTz(viewerTimezone());
    let current = true;
    setRows(null);
    setError(null);
    api<ConsultationBookingAdminDto[]>(`/admin/consultations/bookings${status ? `?status=${status}` : ''}`)
      .then((r) => current && setRows(r))
      .catch((err) => current && setError(errorMessage(err, t)));
    return () => {
      current = false;
    };
  }, [status, t]);

  async function act(id: string, kind: 'approve' | 'reject' | 'cancel') {
    setBusy(true);
    setError(null);
    try {
      const b = await api<ConsultationBookingAdminDto>(`/admin/consultations/bookings/${id}/${kind}`, { method: 'POST', ...(kind === 'approve' ? {} : { json: { reason } }) });
      setRows((r) => r && r.map((x) => (x.id === id ? b : x)));
      setActing(null);
      setReason('');
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function viewShot(id: string) {
    try {
      const s = await api<{ url: string; mime: string | null }>(`/admin/consultations/bookings/${id}/screenshot`);
      setShots((m) => ({ ...m, [id]: s }));
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-xs">
        <SelectField
          label={t('consultations.admin.filter')}
          value={status}
          onChange={(v) => setStatus((v ?? '') as ConsultationStatus | '')}
          placeholder={t('consultations.admin.all')}
          options={CONSULTATION_STATUSES.map((s) => ({ value: s, label: t(`consultations.status.${s}`) }))}
        />
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {!rows ? (
        <PageSpinner />
      ) : rows.length === 0 ? (
        <p className="text-muted">{t('consultations.admin.noBookings')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((b) => (
            <li key={b.id}>
              <Card className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="flex-1 font-medium text-fg">
                    {b.reference} · {expertName(b.consultant, locale)}
                    {b.offering && ` · ${pick(locale, b.offering.nameEn, b.offering.nameAr)}`} · {t('consultations.minutes', { min: b.durationMin })} · {egp(b.priceEgp, locale)}
                  </p>
                  <StatusBadge status={b.status} t={t} />
                </div>
                <p className="text-[0.9375rem] text-body">
                  {b.student.name} · <span dir="ltr">{b.student.email}</span>
                </p>
                <p className="text-[0.875rem] text-muted">
                  {CONSULTATION_WALLET_LABELS[b.method][locale]}
                  {b.transactionRef && <span dir="ltr"> · {b.transactionRef}</span>} · {t('consultations.admin.submitted', { time: whenLabel(b.createdAt, locale, tz) })}
                </p>
                {b.startsAt && <p className="text-[0.875rem] text-muted">{t('consultations.admin.callAt', { time: whenLabel(b.startsAt, locale, tz) })}</p>}
                {b.status === 'PAYMENT_REVIEW' && b.requestedStartsAt && (
                  <p className="text-[0.875rem] text-muted">{t('consultations.admin.heldAt', { time: whenLabel(b.requestedStartsAt, locale, tz) })}</p>
                )}
                {b.couponCode && (
                  <p className="text-[0.875rem] text-muted">
                    {t('consultations.admin.promo', { code: b.couponCode, discount: egp(b.discountEgp, locale) })}
                  </p>
                )}
                {b.status === 'PAID' && <p className="text-[0.875rem] text-muted">{t('consultations.admin.waitingForTime')}</p>}
                {b.sameProofAs.length > 0 && <Alert tone="warning">{t('consultations.admin.sameProof', { refs: b.sameProofAs.join(', ') })}</Alert>}
                {b.status === 'CANCELLED' && <Badge tone="warning">{t('consultations.admin.refundDue')}</Badge>}
                {b.rejectionReason && <p className="text-[0.875rem] text-muted">{t('consultations.booking.reason', { reason: b.rejectionReason })}</p>}
                {b.cancelReason && <p className="text-[0.875rem] text-muted">{t('consultations.booking.reason', { reason: b.cancelReason })}</p>}
                {b.note && <p className="text-[0.875rem] whitespace-pre-line text-muted">{b.note}</p>}

                {b.hasScreenshot ? (
                  shots[b.id] ? (
                    shots[b.id]!.mime === 'application/pdf' ? (
                      <a href={shots[b.id]!.url} target="_blank" rel="noreferrer" className="text-primary underline">
                        PDF
                      </a>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, must not go through the image optimiser
                      <img src={shots[b.id]!.url} alt={t('payment.screenshot')} className="max-h-[60vh] w-auto self-start rounded-lg border border-line" />
                    )
                  ) : (
                    <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => void viewShot(b.id)}>
                      {t('consultations.admin.viewProof')}
                    </Button>
                  )
                ) : (
                  <p className="text-[0.8125rem] text-muted">{t('admin.payments.screenshotDeleted')}</p>
                )}

                {acting?.id === b.id ? (
                  <div className="flex flex-col gap-2">
                    {acting.kind === 'approve' ? (
                      <p className="text-[0.9375rem] text-fg">{t('consultations.admin.confirmApprove', { ref: b.reference, price: egp(b.priceEgp, locale) })}</p>
                    ) : (
                      <TextField
                        label={t(acting.kind === 'reject' ? 'consultations.admin.rejectReason' : 'consultations.booking.cancelReason')}
                        required={acting.kind === 'reject'}
                        value={reason}
                        onChange={setReason}
                        maxLength={500}
                      />
                    )}
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant={acting.kind === 'approve' ? 'primary' : 'danger'}
                        size="sm"
                        loading={busy}
                        disabled={acting.kind === 'reject' && reason.trim().length < 3}
                        onClick={() => void act(b.id, acting.kind)}
                      >
                        {t(`consultations.admin.${acting.kind}Yes`)}
                      </Button>
                      <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setActing(null)}>
                        {t('consultations.booking.keep')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {b.status === 'PAYMENT_REVIEW' && (
                      <>
                        <Button type="button" size="sm" onClick={() => setActing({ id: b.id, kind: 'approve' })}>
                          {t('consultations.admin.approve')}
                        </Button>
                        <Button type="button" variant="secondary" size="sm" onClick={() => setActing({ id: b.id, kind: 'reject' })}>
                          {t('consultations.admin.reject')}
                        </Button>
                      </>
                    )}
                    {b.canCancel && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => setActing({ id: b.id, kind: 'cancel' })}>
                        {t('consultations.booking.cancel')}
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Experts() {
  const { t } = useI18n();
  const [rows, setRows] = useState<AdminConsultantRowDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    api<AdminConsultantRowDto[]>('/admin/consultations/experts')
      .then(setRows)
      .catch((err) => setError(errorMessage(err, t)));
  }, [t]);

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!rows) return <PageSpinner />;
  const experts = rows.filter((r) => r.settings);
  const others = rows.filter((r) => !r.settings && r.slug);
  const save = (instructorId: string) => async (body: ConsultantSettingsBody) => {
    const next = await api<ConsultantSettingsDto>(`/admin/consultations/experts/${instructorId}`, { method: 'PUT', json: body });
    setRows((r) => r && r.map((x) => (x.instructorId === instructorId ? { ...x, settings: next } : x)));
    return next;
  };

  return (
    <div className="flex flex-col gap-4">
      {experts.length === 0 && <p className="text-muted">{t('consultations.admin.noExperts')}</p>}
      <ul className="flex flex-col gap-3">
        {experts.map((r) => (
          <li key={r.instructorId}>
            <Card className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <p className="flex-1 font-medium text-fg">{r.name}</p>
                <Badge tone={r.settings!.enabled ? 'success' : 'neutral'}>{t(r.settings!.enabled ? 'consultations.admin.listed' : 'consultations.admin.notListed')}</Badge>
                <span className="text-[0.875rem] text-muted">{t('consultations.admin.upcoming', { count: r.upcoming })}</span>
                <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(editing === r.instructorId ? null : r.instructorId)}>
                  {t(editing === r.instructorId ? 'consultations.admin.close' : 'consultations.admin.edit')}
                </Button>
              </div>
              {!r.hasAccount && <Alert tone="warning">{t('consultations.admin.noAccount')}</Alert>}
              <p className="text-[0.875rem] text-muted">
                {r.google?.connected
                  ? r.google.error
                    ? t('consultations.admin.googleExpired')
                    : t('consultations.admin.googleOn', { email: r.google.email ?? '' })
                  : t('consultations.admin.googleOff')}
              </p>
              {editing === r.instructorId && <ConsultantSettingsForm initial={r.settings!} withEnabled onSave={save(r.instructorId)} />}
            </Card>
          </li>
        ))}
      </ul>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg">{t('consultations.admin.addTitle')}</h2>
        <SelectField
          label={t('consultations.admin.addPick')}
          hint={t('consultations.admin.addHint')}
          value={adding}
          onChange={setAdding}
          options={others.map((r) => ({ value: r.instructorId, label: r.hasAccount ? r.name : `${r.name} (${t('consultations.admin.noAccountShort')})` }))}
        />
        {adding && (
          <ConsultantSettingsForm
            key={adding}
            initial={EMPTY_SETTINGS}
            withEnabled
            onSave={async (body) => {
              const next = await save(adding)(body);
              setRows((r) => r && r.map((x) => (x.instructorId === adding ? { ...x, settings: next } : x)));
              setEditing(adding);
              setAdding(null);
              return next;
            }}
          />
        )}
      </Card>
    </div>
  );
}
